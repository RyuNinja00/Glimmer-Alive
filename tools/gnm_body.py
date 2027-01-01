"""Derive cross-section statistics from Google GNM Body v4, or audit a solve.

Use the isolated GNM environment. This operation never reads images or GLBs.
Only the population mean and cross-covariance are bundled with the viewer.
"""
import argparse
import json
import os
from pathlib import Path
import sys

os.environ['OPENBLAS_NUM_THREADS'] = '1'
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import gnm_setup as setup

SHA = '262c7a3ff1a3b28926b3b251324a58c465eace7a8d1950c9da28f41db3556353'
URL = 'https://huggingface.co/google/gnm-v4/resolve/8d61589a34a9d2edbaf29a36bf280421f3aab632/v4_0/gnm_body.npz'
DATA = HERE.parent/'Companion-2.5/avatar/body-data.js'
# Material planes in the native template A-pose. Match hip, knee, and
# ankle levels to proportions.js before comparing the two skeletons.
HEIGHTS = [1370, 1330, 1290, 1250, 1210, 1170, 1130, 1090, 1050, 1010, 970, 930, 895,
           770, 720, 670, 620, 570, 515, 465, 418, 369, 319, 270, 220, 171, 117]
N = 2*len(HEIGHTS)+6


def load(download):
    path = setup.HOME/'models'/'gnm_body.npz'
    if download:
        setup.obtain(path, URL, SHA)
    if not path.is_file() or setup.digest(path) != SHA:
        raise ValueError('Missing or damaged GNM Body weights. Run with --download.')
    sys.path.insert(0, str(setup.HOME/('source-'+setup.REV)))
    from gnm.shape import gnm_numpy, gnm_utils
    g = gnm_numpy.GNM.from_custom_file(str(path))
    regions = gnm_utils.region_to_component_indices_map(gnm_utils.BasisType.IDENTITY, g)
    body, skel = regions['body'], regions['skel']
    mapping = np.zeros((len(body)+len(skel), g.identity_dim))
    mapping[:len(body), body] = np.eye(len(body))
    mapping[len(body):, skel] = g.skeletal_pca_mapping
    assert mapping.shape == (161, 352) and g.num_vertices == 37105
    return g, mapping


def samples(g):
    # Fixed barycentric samples, rather than a new max over vertices at
    # each iteration. This makes every observable exactly affine in identity.
    v = np.asarray(g.template_vertex_positions, dtype=float)*1000
    i, j = np.unique(np.sort(g.edge_list, axis=1), axis=0).T
    seg = np.asarray(g.skinning_segmentation)
    trunk = np.isin(seg, [k for k, name in enumerate(g.joint_names)
                          if not any(t in name for t in ('arm', 'hand', 'elbow'))])
    rings = []
    for y in HEIGHTS:
        mask = ((v[i, 1] < y) != (v[j, 1] < y))
        if y > 800:
            mask &= trunk[i] & trunk[j]
        else:
            mask &= (v[i, 0] > 0) & (v[j, 0] > 0)
        a, b = i[mask], j[mask]
        u = ((y-v[a, 1])/(v[b, 1]-v[a, 1]))[:, None]
        cut = v[a]+(v[b]-v[a])*u
        centre = (cut.min(0)+cut.max(0))/2
        unit = (cut-centre)/np.maximum(np.ptp(cut, axis=0), 1)
        # Support points at 45 degree intervals, starting on +X.
        angles = np.arange(8)*np.pi/4
        ids = np.argmax(unit[:, [0, 2]] @ np.stack([np.cos(angles), np.sin(angles)]), axis=0)
        rings.append((a[ids], b[ids], u[ids]))
    ix, jx, f = map(np.stack, zip(*rings))
    joint = {name: k for k, name in enumerate(g.joint_names)}
    crown, sole = v[:, 1].argmax(), v[:, 1].argmin()

    def measure(verts, joints):
        pts = verts[:, ix]*(1-f)+verts[:, jx]*f
        x, z = pts[..., 0], pts[..., 2]
        width, depth = x[:, :, 0]-x[:, :, 4], z[:, :, 2]-z[:, :, 6]
        dims = np.stack([width, depth], axis=-1).reshape(len(x), -1)
        cx, cz = (x[:, :, 0]+x[:, :, 4])/2, (z[:, :, 2]+z[:, :, 6])/2
        # Signed outward components at each diagonal relative to the
        # section centre. Keep medial and lateral contours independent.
        corners = [((x[:, :, k]-cx)*sx+(z[:, :, k]-cz)*sz)/np.sqrt(2)
                   for k, sx, sz in [(1, 1, 1), (3, -1, 1), (5, -1, -1), (7, 1, -1)]]
        def pair(name):
            l, r = (joints[:, joint[s+'_'+name]] for s in ('left', 'right'))
            return (l+r)*.5, l[:, 0]-r[:, 0]
        arm, span = pair('arm')
        _, pelvis = pair('leg')
        knee, _ = pair('knee')
        foot, _ = pair('foot')
        levels = np.stack([verts[:, crown, 1]-verts[:, sole, 1], arm[:, 1]-foot[:, 1],
                           joints[:, joint['hips'], 1]-foot[:, 1], knee[:, 1]-foot[:, 1],
                           span, pelvis], axis=1)
        details = np.stack([cz-joints[:, joint['hips'], 2, None], *corners], axis=-1)
        return np.concatenate([dims, levels, details.reshape(len(x), -1)], axis=1)*1000
    return measure


def compile_stats(g, mapping):
    measure = samples(g)
    mean = measure(g.template_vertex_positions[None], g.template_joint_positions[None])[0]
    basis = measure(g.vertex_identity_basis, g.joint_identity_basis).T @ mapping.T
    cov = basis @ basis[:N].T
    return mean, basis, cov, measure


def render(mean, cov):
    def pack(row):
        return json.dumps(row.round(5).tolist(), separators=(',', ':'))
    return ('// Google GNM Body v4 (Apache-2.0). Modified by tools/gnm_body.py.\n'
            '// Population statistics in mm and mm². See Head-NOTICE.txt.\n'
            'export const mean='+pack(mean)+';\nexport const covariance=[\n'+
            ',\n'.join(pack(row) for row in cov)+'\n];\n')


def audit(g, mapping, mean, basis, cov, measure, dual):
    if dual.shape != (N,) or not np.isfinite(dual).all():
        raise ValueError('Expected one finite set of observation coefficients')
    z = basis[:N].T @ dual
    identity = (z @ mapping).astype(np.float32)
    if np.linalg.norm(z) > 9:
        raise ValueError('Identity outside the supported range')
    vertices = g(identity=identity)
    joints = g.joint_positions_bind_pose(identity)
    sampled = measure(vertices[None], joints[None])[0]
    error = np.abs(sampled-(mean+cov@dual))
    if not np.isfinite(vertices).all() or error.max() > .01:
        raise ValueError('GNM Body forward check failed')
    print(f'{len(vertices)} vertices, {len(sampled)} observables, maximum error {error.max():.6f} mm')
    return identity


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--bake', action='store_true')
    parser.add_argument('--audit', type=Path, help='Local JSON array of solver coefficients')
    args = parser.parse_args()
    g, mapping = load(args.download)
    stats = compile_stats(g, mapping)
    content = render(stats[0], stats[2])
    if args.bake:
        DATA.write_text(content, encoding='utf-8', newline='\n')
    elif DATA.read_text(encoding='utf-8') != content:
        raise ValueError('Rebuild the statistics with --bake')
    rng = np.random.default_rng(12)
    for scale in [0, .0006, .002]:
        audit(g, mapping, *stats, rng.normal(size=N)*scale)
    if args.audit:
        audit(g, mapping, *stats, np.asarray(json.loads(args.audit.read_text()), dtype=float))


if __name__ == '__main__':
    main()
