# Selene VIII • anatomical photo reconstruction

This experimental branch replaces the photo head when a standing front face and neutral portrait are usable. A side body view is required for the body. The optional close left profile influences the fitted head. The back view supplies body shape and color. The ordinary two-view still scan has a bounded fallback. The wardrobe avatar keeps its existing mesh, pins, editable garments and AI styling. Return to it to change clothing.

[Try the example](../Companion-2.5/AVATAR.md#fit-from-photos) · [Architecture](ARCHITECTURE.md) · [Test guide](TESTING.md)

## Full and quick paths

The [full local solve](FULL-GNM.md) drives the bundled studio example. Users can fit a pair locally and import the result. The following describes the quick browser path and the shared runtime. Steps 2–4 apply only to Quick GNM. The studio bake supersedes the earlier demo preference. Full fits use the solved projections and an ear visibility test in place of the quick silhouette correction.

1. The existing MediaPipe worker finds face points, poses and masks. The example comes with detections for five specific crops of the fictional studio sheet. The first ordinary upload discards these unless the user checks the box to keep the other example views.
2. The CPU fitter uses the 17,821-vertex GNM v4 source topology distributed through PhotoHuman. It decodes 27 identity directions and eight grouped expression targets. All supported views share the neutral shape. Each frontal image has its own temporary smile and mouth parameters. Uploads use a zero-centered prior.
3. For each frontal crop, 68 approximate correspondences relate the existing face detector to barycentric points on the mesh. The close profile contributes a moving, near-midline contour from forehead to chin. Each supported face view has a separate pinhole approximation with rotation, translation, scale and distance. Principal point and lens distortion are not calibrated. The estimated focal length depends on the crop and distance prior. Face poses must be close to the requested angles.
4. Eight damped least-squares updates use robust residuals, bounds, lower weight for the smaller standing face and regularization toward the template. Front residuals use eye-spacing units normalized to 62. A 90th percentile of 9 or more on the portrait or 13 or more on the standing crop rejects the fit. Fewer than 15 profile pairs or a 90th percentile of at least 12 in the profile frame causes a retry without it. Those thresholds are provisional. A geometric conflict check cannot identify a person.
5. The graft cuts the template at a fixed boundary, joins one loop to the compacted torso, blends the throat and collar and preserves the limb groups. Skull depth is bounded using facial evidence. Near the visible ear, a cluster of warm-to-dark profile edges can shift the helix locally. This cue is limited to 31% of a bounded estimate and can be wrong under shadows, light hair or occlusion. Without evidence it contributes zero. No hidden-ear measurement is inferred from this test. The two sides can still share texture.
6. The animated surface retains the 52-joint body and hands. Separate eye globes use a shaped corneal surface and refracted iris lookup, scleral shading, a limbal rim and a fixed pupil. Lash roots and lower wet lines follow morphed lid loops. Smile, speech, brow lift, left and right blink, rounding, frown and tongue controls move the fitted anatomy. Speech uses mouth amplitude. There is no phoneme recognizer. A separate cap, strands and optional knot cover the scalp.
7. Skin uses rest-space photographic projection, limited profile gain matching, local detail and a warm light response. Residual illumination, bilateral texture reuse and projections onto the sides can be visible. This is a surface shader with approximate scattering. No full intrinsic decomposition, calibrated reflectance maps, strand collision or physical hair simulation is included.
8. The scene keeps geometry and maps in memory and updates bones and morphs each frame. A new fit runs when building the scene, on the main thread after detection. There is no persistent animated scan cache. The optional static GLB stores linear vertex colors, the fitted mesh and notices. It omits photos as image files, animation, procedural eye shaders, lash lines and moving fibers. Face colors can still identify a subject.

## Provenance and reproducibility

The runtime uses [PhotoHuman ad94dd9](https://github.com/super3/photohuman/tree/ad94dd9fba9c344b8b0df7b1be42ddc963a459fc) geometry, semantic directions, lid loops, landmark data and combined expression deltas. [Head-NOTICE.txt](../Companion-2.5/Head-NOTICE.txt) covers the modified Google GNM head under Apache 2.0, PhotoHuman under MIT and the Salvador Medina tongue under MIT. The GLB carries the texts for this head. Keep other third-party notices with the distribution.

For maintainers only, use a local checkout of that revision. With Python 3 and NumPy installed, run the following from Glimmer Alive.

```sh
python tools/bake_head.py /path/to/photohuman
git diff --exit-code -- Companion-2.5/avatar/head-data.js Companion-2.5/Head-NOTICE.txt
node tests/anatomy.mjs
```

The converter verifies SHA-256 for human.bin, human.json, eye_data.json, LICENSE and docs/licenses/GNM.txt. It changes the neutral mouth, remaps the origin, retains only the head, groups OpenXR expressions and quantizes data. No user scan, GLR or GMR checkpoint is embedded. The browser solver uses this reduced basis. The optional Python fitter uses the full 253 identity and 383 expression controls and the 729-point predictor. Its camera projections and neutral head are loaded by full-fit.js. The source bundle includes a baked studio-head.js for the fictional character.

## Upstream review and decisions

- [Google GNM](https://github.com/google/GNM/tree/aa3c1150a8b0ab75304cd8784a840accb5a47f0c) provides an Apache-2.0 reference. In gnm/prediction/fitter/scenarios, SINGLE_PERSON_IMAGES shares identity across observations with independent per-frame pose and expression. Camera intrinsics vary per frame and view and extrinsics per view. The same_person_preset uses 2,000 steps without temporal smoothing. Preserve the shared neutral identity if comparing the full prediction pipeline. The compact browser solver has different landmarks, objectives and convergence behavior. [JAX installation guidance](https://docs.jax.dev/en/latest/installation.html) lists Linux CUDA and experimental WSL2 GPU support. If evaluating it, run an optional local batch comparison with Glimmer unloaded first. Check peak memory on the 12 GB card before co-residency. No reliable concurrent VRAM figure is available.
- [PhotoHuman](https://github.com/super3/photohuman) documents capture and licensing in docs/PHOTO.md and docs/CREDITS.md. tools/people/fit.py loads multiple images into Google's fitter using a field-of-view assumption. src/photo/detect.js filters large angles around 66° yaw and 48° pitch. src/photo/fit.js and fit.worker.js separate fitting and temporary expression. This branch keeps true profiles in a separate contour path. texture.js and wings.js informed the blend and side evidence. materials/eyes.js and hair/tied.js informed the layered optics and cap. export/model.js and export/rig.js distinguish colored model data from rig and target export. Only the reduced asset data and notices are imported here.
- [ICT-FaceKit](https://github.com/USC-ICT/ICT-FaceKit) offers MIT reference geometry with explicit eyes, oral structures and lashes. Its topology informed the component checks. Keeping one head topology avoids another correspondence conversion.
- [eos](https://github.com/patrikhuber/eos) demonstrates contour reassignment and fitting across images. The C++ code is Apache-2.0. The bundled Surrey model has separate noncommercial terms. The browser fitter recomputes contour correspondences independently.
- [three.ws](https://github.com/threews/three.ws) demonstrates layered eyes and skin. Apache-2.0 applies with folder exceptions. Existing wardrobe credits remain separate. This reconstruction uses its own small GLSL shaders.
- [MVS-Texturing](https://github.com/nmoehrle/mvs-texturing) provides BSD-3-Clause native code for visibility, face labeling and seam leveling. A useful offline benchmark would compare those seams against the current two projections. No native tool is required for this build.

### Animated splats and reconstruction alternatives

The links below point to the reviewed project sources. Hardware numbers are upstream reports. A stated code license alone does not grant rights to dependent weights, training data or sample subjects. None of these packages or checkpoints ships with the app.

| Project | Source and assets | Hardware and decision |
| --- | --- | --- |
| [LAM](https://github.com/aigc3d/LAM) | Apache-2.0 code and [LAM-20K card](https://huggingface.co/3DAIGC/LAM-20K). Check the separate FLAME assets and dependencies for any chosen pipeline. | CUDA generation, including a Windows option. No verified 12 GB concurrent budget. Candidate for a separate experiment. |
| [realtime-avatar](https://github.com/ath92/realtime-avatar) | MIT code, demo personal capture excluded. Can bind LAM Gaussians to FLAME triangles. | NVIDIA for generation, client rendering. Rebinding to GNM needs a new mapping. |
| [OpenPersonGS](https://github.com/justianbuilds/OpenPersonGS) | Public static workflow under MIT. External models have separate terms. Animated work is described separately. | Smallest listed preset 16 GB, verified example 24 GB. Outside target budget. |
| [SAM 3D Body](https://github.com/facebookresearch/sam-3d-body) | SAM License covers code and gated checkpoints. Weight access requires approval. | CUDA stack, body estimation. Target VRAM unverified. No direct facial animation replacement. |
| [Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) | Tencent community terms include territorial restrictions. Check exact variant and model terms. | Upstream 6 GB shape, 16 GB combined with texture. General mesh output still needs a facial rig. |
| [VHAP](https://github.com/ShenhanQian/VHAP) | CC BY-NC-SA 4.0 with additional FLAME and upstream terms. | CUDA tracking reference. Target VRAM unverified. Excluded from distribution. |
| [Photofacette](https://github.com/Facetguy/Photofacette) | GPLv3 application with separately obtained models and tools. | Reports RTX 5070 12 GB, 32 GB RAM and 35–40 GB disk. General asset generation. |
| [Modly](https://github.com/lightningpixel/modly) | MIT application. Backend licenses and memory demands vary by model. | Local general-purpose generation. No verified 12 GB animated head path. |
| [Avat3r](https://tobias-kirschstein.github.io/avat3r/) | The reviewed project page marked code as forthcoming. No usable distribution terms or weights confirmed there. | Hardware and redistributable runtime remain unverified. |

The first useful splat trial is a small, removable layer bound to the animated head. Keep the solid eyes and mouth. Compare withheld views for floaters, mouth leakage, lid closure, silhouette error and tracking drift. Record frame time and VRAM with Glimmer loaded. Keep a mesh-only fallback even if the trial improves still images.
