"""Offline Selene head fitter. Run with the separate Full GNM environment.

Uses Google GNM v4 and the upstream SINGLE_PERSON_IMAGES optimizer. The
process exits after baking the neutral head, freeing JAX and LiteRT memory.
"""
from pathlib import Path
import argparse
import base64
import dataclasses
import gc
import hashlib
import json
import os
import sys
import time

HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get('SELENE_GNM_HOME', Path.home() / '.selene-gnm-v4'))
os.environ.setdefault('JAX_PLATFORMS', 'cpu')
os.environ.setdefault('XLA_PYTHON_CLIENT_PREALLOCATE', 'false')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '2')
os.environ.setdefault('OMP_NUM_THREADS', '3')
sys.path.insert(0, str(HERE))
from gnm_setup import verify_assets, REV
sys.path.insert(0, str(HOME / ('source-'+REV)))
import numpy as np
from PIL import Image, ImageOps

COUNT = 17821
SIZE = 560
START = time.monotonic()


def log(message):
    print(f'[{time.monotonic()-START:5.1f}s] {message}', flush=True)


def pixel_hash(image):
    return hashlib.sha256(image.convert('RGBA').tobytes()).hexdigest()


def frame(image):
    # Retain the precise pixel-to-square transform for each camera.
    w, h = image.size
    scale = SIZE / max(w, h)
    shape = np.maximum(1, np.rint([w*scale, h*scale])).astype(int)
    offset = (SIZE-shape)//2
    out = Image.new('RGB', (SIZE, SIZE), (203, 200, 201))
    out.paste(image.convert('RGB').resize(tuple(shape), Image.Resampling.BICUBIC), tuple(offset))
    info = dict(width=w, height=h, sha256=pixel_hash(image))
    return np.asarray(out), shape, offset, info


def read_inputs(path):
    if path.stat().st_size > 24_000_000:
        raise ValueError('Select an input exported from Fit from photos.')
    data = json.loads(path.read_bytes())
    if data.get('format') != 'selene-source-1' or len(data['frames']) != 2:
        raise ValueError('A front portrait and left-facing close profile are required.')
    images = []
    for item in data['frames']:
        w, h = item['width'], item['height']
        if not all(type(v) is int and 128 <= v <= 1440 for v in [w, h]):
            raise ValueError('Invalid input dimensions.')
        pixels = base64.b64decode(item['rgba'], validate=True)
        if len(pixels) != 4*w*h:
            raise ValueError('Incomplete image.')
        images.append(Image.frombytes('RGBA', (w, h), pixels))
    return images


def camera_seed(gnm, observations, parameters):
    # Estimate one focal length per frame against the initial GMR shape.
    # Pose/depth ambiguity is regularized towards a portrait field of view.
    import cv2
    import jax.numpy as jnp
    n = observations.batch_shape[1]
    g = parameters.gnm.broadcast_to((1, n, 1))
    vertices = gnm.vertex_positions_bind_pose(np.asarray(g.identity.value),
                                              np.asarray(g.expression.value))
    projected = np.asarray(observations.landmarks.correspondences.apply(jnp.asarray(vertices)))
    cam = parameters.camera
    focal = np.array(cam.focal_length.value, copy=True)
    for i in range(n):
        src = projected[0, i, 0].astype(np.float64)
        dst = np.asarray(observations.landmarks.points)[0, i, 0].astype(np.float64)
        weight = np.asarray(observations.landmarks.weights)[0, i, 0]
        active = np.asarray(observations.landmarks.mask)[0, i, 0] & (weight > 0)
        if active.sum() < 100 or not np.isfinite(src).all() or not np.isfinite(dst).all():
            raise ValueError('Too few reliable landmarks. Check the face crop.')
        keep = active & (weight >= np.percentile(weight[active], 38))
        src, dst = src[keep], dst[keep]
        guess = SIZE*.5 / np.tan(np.deg2rad(11))
        scores = []
        for focal_px in guess*np.exp(np.linspace(-.5, .53, 13)):
            K = np.array([[focal_px, 0, SIZE/2], [0, focal_px, SIZE/2], [0, 0, 1.]])
            ok, r, t = cv2.solvePnP(src, dst, K, None, flags=cv2.SOLVEPNP_SQPNP)
            if not ok:
                continue
            r, t = cv2.solvePnPRefineLM(src, dst, K, None, r, t)
            uv = cv2.projectPoints(src, r, t, K, None)[0].reshape(-1, 2)
            d = np.linalg.norm(uv-dst, axis=1)
            loss = np.mean(np.minimum(d, 9)**2) + 6*np.log(focal_px/guess)**2
            if np.isfinite(loss):
                scores.append((loss, focal_px))
        if not scores:
            raise ValueError('Failed to initialize a camera.')
        focal.reshape(-1, 2)[i] = min(scores)[1]
    log('Initial focal lengths on padded crops ' + str(focal.reshape(-1, 2)[:, 0].round(1)))
    cam = dataclasses.replace(cam, focal_length=cam.focal_length.update(jnp.asarray(focal)))
    return dataclasses.replace(parameters, camera=cam)


def fit(images, detector='large'):
    verify_assets(HOME, detector)
    from gnm.prediction import gnm_loader
    from gnm.prediction.fitter import collection, parameters, first_order_fitter, forward
    from gnm.prediction.fitter.losses import face_losses
    from gnm.prediction.fitter.processors import (image_io, box, landmarks, landmark_weights,
                                                  intrinsics, gmr, pnp_initializer)
    from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
    from gnm.prediction.predictors import landmarks as glr_model, gmr as gmr_model
    from gnm.prediction.predictors.detectors import iterative_detector
    from gnm.shape import gnm_numpy, gnm_jax
    model_dir = HOME/'models'
    net = model_dir/'tflite'
    frames = [frame(im) for im in images]
    if len({f[3]['sha256'] for f in frames}) != len(frames):
        raise ValueError('Each view must be different.')
    model = gnm_numpy.GNM.from_custom_file(str(model_dir/'gnm_head.npz'))
    gnm_loader.register_fitter_vertex_groups(model)
    seq = collection_builder.CollectionBuilder.from_scenario(
        scenario.Scenario.SINGLE_PERSON_IMAGES, gnm_np=model,
        image_processor=image_io.ImageProcessor.from_images([f[0] for f in frames]))
    c, p = seq.processors[0].process(collection.Collection(), parameters.FittingParameters())
    log('Detecting 729 landmarks per view with GLR ' + detector)
    lm = glr_model.LandmarkModel.from_custom_dir(str(net/('glr_head_'+detector)))
    c, p = box.IndependentImageBoxProcessor(
        detector=iterative_detector.IterativeDetector(model=lm)).process(c, p)
    c, p = landmarks.DenseLandmarksProcessor(model=lm, refinement_steps=0).process(c, p)
    del lm
    gc.collect()
    for processor in [*seq.processors[1:], landmark_weights.OutOfFrameWeightsProcessor(),
                      intrinsics.IntrinsicsFromImageSizeProcessor(fov_degrees=22.)]:
        c, p = processor.process(c, p)
    log('Initializing shape, expression and pose with GMR')
    seed = gmr_model.GMRModel.from_custom_dir(str(net/'gmr_head'),
                                              signature='inference_with_camera_to_image')
    c, p = gmr.GMRProcessor(model=seed, gnm_np=model, batch_size=1).process(c, p)
    del seed
    gc.collect()
    p = camera_seed(model, c, p)
    c, p = pnp_initializer.GNMPnPInitializer(gnm_np=model).process(c, p)
    jmodel = gnm_jax.GNM.from_gnm(model)
    stages = presets.same_person_preset()
    log('Fitting one identity with independent expressions and cameras. This can take several minutes.')
    optimizer = first_order_fitter.FirstOrderFitter(
        stages=stages, losses=face_losses.build_face_loss(gnm_np=model), verbose=True,
        forward_fn=lambda parameters, collection: forward.landmark_fitting_forward(
            gnm_jnp=jmodel, parameters=parameters, collection=collection))
    c, p = optimizer.process(c, p)
    r = forward.landmark_fitting_forward(p, c, gnm_jnp=jmodel)
    x = np.asarray(p.gnm.identity.value).reshape(-1)
    e = np.asarray(p.gnm.expression.value)
    if x.shape != (253,) or e.shape[-1] != 383 or not np.isfinite(e).all():
        raise ValueError('Unexpected GNM parameters.')
    points = np.asarray(c.landmarks.points)[0, :, 0]
    pred = np.asarray(r.landmarks_2d)[0, :, 0]
    valid = np.asarray(c.landmarks.mask)[0, :, 0] & (np.asarray(c.landmarks.weights)[0, :, 0] > 0)
    projection = np.asarray(r.camera.project(r.gnm_output.vertices))[0, :, 0]
    K = np.asarray(r.camera.intrinsic_matrix)[0, :, 0]
    # Identity alone in the bind pose. Never make a captured blink or smile permanent.
    delta = np.asarray(model(identity=x)) - np.asarray(model())
    # Share only the observed side's pixels across the head. The fitted
    # identity is asymmetric and remains entirely independent of this choice.
    with np.load(model_dir/'gnm_head.npz') as arrays:
        visible = arrays['template_vertex_positions'][:, 0] > 0
        mirror = arrays['mirror_indices'].reshape(-1)
    projection = projection.copy()
    projection[1, ~visible] = projection[1, mirror[~visible]]
    log('Solved the neutral surface')
    return bake(frames, delta, projection, points, pred, valid, K, detector,
                sum(s.num_steps for s in stages), x)


def pack(values, order):
    raw = np.empty_like(values, dtype='<i2')
    raw[order] = np.rint(np.clip(values, -32767, 32767))
    return base64.b64encode(raw.tobytes()).decode('ascii')


def bake(frames, delta, projection, points, pred, valid, K, detector, steps, identity):
    order = np.fromfile(HERE/'gnm.order', '<u2')
    if not np.array_equal(np.sort(order), np.arange(COUNT)):
        raise ValueError('Invalid template mapping.')
    if (not all(np.isfinite(a).all() for a in [delta, projection, points, pred, K, identity])
            or np.max(np.abs(delta)) > .070 or np.mean(identity**2) > 6.25):
        raise ValueError('Unstable fit. Use clear, matching photos.')
    result = dict(format='selene-gnm4-1', detector=detector, steps=steps, vertices=COUNT,
                  identity=np.round(identity.astype(float), 7).tolist(), expressionDim=383,
                  landmarks=729, delta=pack(delta*100000, order), views=[])
    for i, (_, shape, offset, info) in enumerate(frames):
        use = valid[i]
        d = np.linalg.norm(pred[i]-points[i], axis=-1)[use]
        if len(d) < 100 or np.percentile(d, 90) > SIZE*.052 or np.median(d) > SIZE*.023:
            raise ValueError(f'Inconsistent camera {i+1}. Retake the photograph.')
        px = max(info['width'], info['height'])/SIZE
        info.update(medianPx=round(float(np.median(d)*px), 3),
                    p90Px=round(float(np.percentile(d, 90)*px), 3), used=len(d),
                    focalPx=round(float(K[i, 0, 0]*px), 2))
        if i < 2:
            info['uv'] = pack(((projection[i]-offset)/shape-.5)*32768, order)
        result['views'].append(info)
        log(f"View {i+1}   {len(d)} active   median {info['medianPx']} px   p90 {info['p90Px']} px")
    return result


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', nargs='?', type=Path)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--studio', type=Path, help='Rebuild the bundled example from its original PNG sheet.')
    ap.add_argument('--extra', type=Path, action='append', default=[],
                    help='Optional close three-quarter photograph, up to two.')
    ap.add_argument('--small', action='store_true', help='Use GLR Small instead of Large.')
    ap.add_argument('--output', type=Path)
    args = ap.parse_args()
    if args.check:
        from gnm.prediction.fitter import first_order_fitter
        from gnm.prediction.predictors import gmr, landmarks
        from gnm.shape import gnm_numpy, gnm_jax
        from ai_edge_litert import interpreter
        import jax
        log('GNM dependencies ready on ' + jax.default_backend())
        return
    if len(args.extra) > 2:
        ap.error('Use at most two additional angles.')
    if args.studio:
        if not args.output or args.source:
            ap.error('Specify --studio SHEET --output FILE.')
        sheet = Image.open(args.studio).convert('RGB')
        if sheet.size != (1536, 1024):
            raise ValueError('Choose the original studio sheet.')
        images = [sheet.crop(r) for r in [(1112, 0, 1536, 518), (1112, 519, 1536, 1024)]]
    else:
        if not args.source:
            raw = input('Drag the .selene-source file here and press Enter.\n').strip().strip('"')
            if not raw:
                return
            args.source = Path(raw)
        images = read_inputs(args.source)
    for f in args.extra:
        im = Image.open(f)
        if im.width*im.height > 52000000 or min(im.size) < 128:
            raise ValueError('Check the size of the additional view.')
        images.append(ImageOps.exif_transpose(im).convert('RGB'))
    out = args.output or args.source.with_suffix('.gnmfit')
    if out.exists():
        raise FileExistsError('Output already exists. Move it or choose --output to keep the previous fit.')
    result = fit(images, detector='small' if args.small else 'large')
    text = json.dumps(result, separators=(',', ':'), allow_nan=False)
    if args.studio:
        text = '// Baked from the bundled fictional studio sheet. See Head-NOTICE.txt.\nexport const studioHead='+text+';\n'
    with out.open('x', encoding='utf-8', newline='\n') as fp:
        fp.write(text)
    log('Saved '+str(out))


if __name__ == '__main__':
    main()
