# Selene VIII rendering and simulation

**Glimmer Alive · Companion 3.1 evaluation build · 1 January 2027**

[Home](../README.md) · [Use the studio](../Companion-2.5/AVATAR.md) · [Install](INSTALL.md) · [Test commands](TESTING.md) · [Project goals](GOALS.md)

## Current pass against 9dc6682

For the installed workflow see [photo fitting](PHOTO-RECONSTRUCTION.md). Use **GNM Body v4** on the separate angled avatar to combine the standing views with optional GLB section measurements. Compare against the direct estimate with the same portrait and clothing allowances. The studio example and the saved wardrobe keep their existing appearance and profile readers.

### How body fitting works

Google's [GNM Body](https://google.github.io/GNM/body/) supplies the shape distribution. The [v4 shape model](https://github.com/google/GNM/blob/aa3c1150a8b0ab75304cd8784a840accb5a47f0c/gnm/shape/README_BODY.md) supports 37,105 vertices, including head and hands. The browser computes the conditional estimate for 100 body modes and 61 correlated skeletal modes. The front and side mask processing, robust conditioning and transfer are specific to Glimmer. There is no extra learned photo-to-body predictor in this path. GNM Head identity coefficients and GNM Body identity coefficients have different meanings.

The offline converter selects fixed edge samples on 27 material rings. In mm, let A map standardized identity changes to 54 widths and depths plus six height and span observations. Let B also include the centre depth and four diagonal supports per ring. Store the template mean and B Aᵀ. The first 60 rows give A Aᵀ. The browser solves (A Aᵀ + R) u = measured − mean by Cholesky factorization and evaluates mean + B Aᵀ u. Three reweighted passes downweight mask outliers. R includes extra variance for occluded sections and the shoulder cut. A cap on the standard-normal vector length limits extrapolation. The solution transfers a bounded fraction of the estimated change using the measured confidence, manual edits last.

The matching full-model forward test checks 195 linear observables at the same material points. In three generated cases the maximum discrepancy was below 0.0002 mm. This checks the algebra. It cannot establish real human dimensions, solve hidden depth or certify that rendered maxima stay at those points. The surface transfer keeps Selene's connected topology, collar, skinning, garment coordinates and animation. The upstream preview lacks learned pose correctives.

### Full head with native body

The optional local pack evaluates the native geometry directly from u. In the fixed relaxed pose, the converter stores a zero-identity block and 60 symmetric response columns for the body surface and all 64 joint centres. Each column follows the corresponding observation through the body and skeletal bases. Three generated identities at radius seven differed from full NumPy evaluation by less than 0.002 mm per coordinate in this build. This is a conversion check before landmark registration, garment fitting or motion. It does not measure the accuracy of inferred proportions.

The native branch keeps 20,867 vertices below the neck and connects the 117-edge rim to the existing 320-point head ring. It maps the strongest four weights per vertex onto the motion rig, including all 30 finger links. Local registration adjusts the stance, joint heights, bilateral GLB sections and shoulder frame. Seated reach uses the measured knuckle plane and the posed thighs. The shoulder corrective relaxes the elevated axilla in posed space and inverts each skin blend once. A taper limits loss of arm thickness below the deltoid. During transitions the rig interpolates between the cached corrections.

Activewear follows the same four weights on the CPU and in WebGL. Five fitted sheets use 48 × 33 torso, two 20 × 12 upper-arm and two 18 × 35 leg samples. A per-vertex arm indicator prevents an interpolated hip-to-leg material coordinate from cutting a false sleeve through the leggings. The stitch lines and compressive folds respond to yarn slip, lift and strain. The activewear shell remains fitted. Arbitrary wardrobe retargeting, measured hand-object contact and trained pose correctives remain open.

The Windows review used WebGL 2 on an RTX 4070 Ti through ANGLE D3D11 with CPU cloth. The 60 Hz offline replay is sampled animation. The single-figure hardware test below enables WebGPU cloth separately.

### Motion, fabric and tissue

The captured walk pools 11 strides from two Bandai Namco Research clips. The fitted support plane and heel-to-toe motion use the actual foot surface. The contact shadow follows the minimum of the transformed sole samples. Continuous pose changes preserve motion history. A hard seek or a long gap can still reset it. The existing direct pose API retains cuts for deterministic inspection.

A separate 52 × 21 top has sewn front and back boundaries, material-specific stretch, bend, drag and friction, 4–14% ease, a grain direction and an optional cropped layer. The default outfit and saved patterns remain available. The cowl limits signed projected area near folds before the moving depth test. A reach had folded the smallest cut through itself at the widest strap. After correction the 75-probe stress test found zero body, trim or cowl self crossings. Dense sweeps are optional. Use the closest clearance, peak deficit, residual and contact span together. A broad-phase rejection or an unresolved interval is different from a sampled clearance. The hand–hem fixture reports a 0.32 mm peak deficit in 322 frames.

Each side of the enriched solid uses 18 degrees of freedom, a curved attachment, slightly asymmetric response, a gravity load and garment reaction. Compare the energy gradient, tangent and time-step convergence in `tests/solid-rich.mjs`. These coefficients and the fabric presets are visual simulations with no calibration to tissue scans or fabric tests.

### Native GNM activewear on Windows, 1 January 2027

The bundled test subject used the full head, native body, captured walk, 3,324 fitted particles and 117,373 rendered triangles in a 720 × 900 viewport. The physical RTX 4070 Ti used driver 621.47 with ANGLE D3D11 and WebGPU NVIDIA Lovelace in Chromium 161.0.8219.4. Both adapter checks passed. Studio warmed Glimmer 1.5 with 48 GPU layers and q8_0 cache. The loaded state held the model idle after warmup. No speech or text was streamed during the walk.

Each row summarizes three six-second runs after three seconds of warmup. Timing columns use the median of run percentiles. Peak MiB is device-wide, sampled every 200 ms. A busy frame skipped a submission while a neural batch was still in flight. XPBD continued. Stale batches count results arriving too late to use. The solver includes queue and completion latency. The kernel interval uses GPU timestamps.

| Glimmer | Iterations | Frame p50 / p95 ms | Solver p50 / p95 ms | Kernel p50 ms | Peak MiB | Busy frames / frames | Stale / batches | Expired panels |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Unloaded | 4 | 14 / 21.4 | 11.9 / 15.5 | 4.65 | 1316 | 376 / 1083 | 0 / 706 | 0 |
| Unloaded | 10 | 14 / 21.1 | 13.1 / 21.5 | 7.93 | 1316 | 378 / 1083 | 0 / 704 | 0 |
| Unloaded | 30 | 13.9 / 20.9 | 13.4 / 15.5 | 7.34 | 1328 | 437 / 1083 | 0 / 645 | 0 |
| Loaded | 4 | 14 / 21.1 | 6.8 / 15.2 | 4.13 | 11264 | 307 / 1082 | 0 / 775 | 0 |
| Loaded | 10 | 14 / 21 | 5.9 / 14.7 | 2.62 | 11435 | 253 / 1083 | 0 / 829 | 0 |
| Loaded | 30 | 13.9 / 21 | 13.9 / 15.6 | 7.34 | 11298 | 436 / 1083 | 0 / 647 | 0 |

These measurements cover native activewear only. The historical pleated outfit below has a different mesh, cloth workload and collision budget. It provides context for the original baseline. A matched speedup for native activewear cannot be inferred from that comparison.

### Historical pleated outfit timing

Physical RTX 4070 Ti, 12,282 MiB, driver 621.47, Chromium 161.0.8219.4, ANGLE D3D11 and WebGPU NVIDIA Lovelace. One 720 × 900 studio walk in the pleated outfit. Each entry uses the median of three run percentiles, peak device-wide MiB sampled every 200 ms, and total stale batches and expired panel corrections. The solver column includes submission and completion. The kernel column is a GPU timestamp interval. A busy frame skips submitting another batch. Panel expirations can affect several panels in a single batch.

| Run | Iterations | Frame p50 / p95 ms | Solver p50 ms | Kernel p50 ms | Peak MiB | Stale / submitted | Expired panels |
|---|---:|---:|---:|---:|---:|---:|---:|
| 9dc6682 unloaded | 4 | 127.6 / 136.6 | 257.7 | — | 5436 | 57 / 57 | — |
| 9dc6682 unloaded | 10 | 126.3 / 139.3 | 254.0 | — | 5329 | 61 / 61 | — |
| 9dc6682 unloaded | 30 | 125.1 / 129.7 | 253.4 | — | 5341 | 58 / 58 | — |
| Development unloaded | 4 | 34.8 / 61.6 | 10.2 | 3.8 | 5530 | 1 / 562 | 22 |
| Development unloaded | 10 | 34.0 / 35.5 | 9.5 | 4.1 | 5525 | 2 / 592 | 0 |
| Development unloaded | 30 | 34.0 / 35.0 | 42.6 | 17.2 | 5447 | 0 / 365 | 0 |
| Earlier development, loaded | 4 | 35.9 / 37.8 | 48.9 | 16.8 | 11241 | 0 / 413 | 0 |
| Earlier development, loaded | 10 | 35.8 / 39.2 | 48.5 | 17.6 | 11241 | 0 / 412 | 22 |
| Earlier development, loaded | 30 | 36.4 / 38.7 | 49.6 | 29.6 | 11411 | 1 / 408 | 11 |
| Earlier development, generating | 4 | 52.0 / 67.5 | 17.8 | 1.6 | 11377 | 0 / 543 | 11 |
| Earlier development, generating | 10 | 55.1 / 69.4 | 18.2 | 4.0 | 11424 | 0 / 532 | 0 |
| Earlier development, generating | 30 | 42.0 / 62.8 | 54.3 | 12.8 | 11444 | 0 / 376 | 418 |

The paired unloaded windows ran eight seconds each during development, before the final sole shadow and neckline fixes. The older loaded and generating passes were separate ten-second windows with Glimmer 1.5 through Unsloth Studio. Substantial background memory use prevented a matching repeat under the 10,600 MiB startup requirement. Never infer a final loaded frame budget from these separate runs. These hardware scores describe a single figure. The offline comparison renders four scenes.

The current NeDO path uses 32 × 32 output tiles, a bounded rational activation approximation, cached graph data, a single outstanding readback and a module worker when available. The CPU solver keeps advancing if the GPU answer is late. The previous figures and architecture below document the baseline before this pass.

## Previous Selene VIII implementation

The studio renders a deforming triangle mesh in Three.js. A local face model supplied the fitted head. A trained network proposes garment motion. A separate finite element model computes soft tissue displacement. The language model can suggest a garment recipe, while the renderer and physics code run independently of conversation.

The comparison uses [fbcf94e](https://github.com/RyuNinja00/Glimmer-Alive/tree/fbcf94efa5d341728a4dd01b0c25622beff70b55). That version already used NeDO, XPBD, linear tetrahedral tissue and the same rig. The current studio adds finite-strain dynamics, swept contact and a separate cloth panel. The changes apply to the bundled studio example. The starter, imported VRMs and personal photo fits retain their existing paths.

To see the difference, choose **Try the studio example → Selene Atelier → Wear Obsession teal**, start a walk and enable **Draped neckline**. Turn it off to compare the original cut. The overlay lasts for this studio session and leaves saved and exported patterns unchanged.

## What we want to build

Glimmer Alive is a standalone Windows companion for adults. The character should stay recognizable through conversations, poses, outfit changes and changes to body proportions. Users should be able to see and correct what the character remembers, manage its creative freedom, keep private sessions separate and continue using Chat if graphics or a model service fails.

For the avatar, that means maintaining a single articulated surface with a stable identity, convincing joints and consistent lighting. Clothing should follow the same body through motion and live fitting. Glimmer should be able to propose, test, learn from and revise outfits using small, validated descriptions. The longer-term goal is to move from the studio example to individually fitted bodies and user-authored patterns, with clear controls over photos, storage and appearance changes.

## Which model does what

| Component | Implementation and ownership |
| --- | --- |
| Conversation | The user selects a local language model, such as Muse Glimmer 1.5. It handles dialogue and structured design proposals. It has no role in the numerical integration. |
| Standard avatar | The starter and imported VRMs retain their wardrobe, rig and material paths. The new physics activates on the **studio example** in Fit from photos. |
| Identity | The example contains a baked Google GNM v4 solve from a fictional adult studio sheet. GLR proposes 729 landmarks and GMR initializes shape. An optional Python fitting environment estimates joint identity and per-view cameras. The example needs no fitting service at runtime. |
| Personal reconstruction | Local vision measurements drive body contours and the Quick GNM path. A compatible full fit can replace the quick head. The animated scan retains its photographed clothing. Studio patterns do not yet transfer to arbitrary scans or VRMs. |
| Rendering | Three.js r169, WebGL 2 rasterization, orthographic framing, skeletal skinning, morph targets, texture projection and custom GLSL materials. There is no per-frame image generation, neural radiance field or Gaussian splatting stage. |
| Garment motion | NeDO inference in WebGPU compute shaders, plus a world-space constraint solver in JavaScript. The CPU path continues without a WebGPU adapter. |
| Local soft tissue | A reduced nonlinear elastic solid for each side of the chest. The rest of the body uses the authored surface, rig weights and pose corrections. The model is intended for animation and has no clinical calibration. |

## How the visible figure is built

All module paths in this section are relative to [Companion-2.5/avatar](../Companion-2.5/avatar/).

1. **Acquire and register.** `fitting.js` manages the local session. The bundled `selene-studio.png` and `selene-studio.json` provide front, side, back, portrait and profile inputs. For user uploads, `photo-worker.js` uses the optional local vision pack to measure masks, pose and face landmarks. `fit.js` and `rebuild.js` reconcile widths, depths and relative heights. Clothing, occlusion, camera angle and perspective can bias silhouette estimates.
2. **Fit the face.** `head-fit.js`, `anatomy.js`, `full-fit.js` and `studio-head.js` cover the quick path, common mesh, imported result and baked example. The quick fit uses the 17,821-vertex template with 27 identity directions and eight grouped expressions. The full path uses Google's [GNM implementation](https://github.com/google/GNM/tree/aa3c1150a8b0ab75304cd8784a840accb5a47f0c) through [the local fitter](../tools/gnm_fit.py). The browser receives the neutral geometry and camera projections. The heavier optimizer runs during fitting. See [Anatomy](ANATOMY.md) and [Full GNM](FULL-GNM.md) for topology, errors, file validation and recovery.
3. **Build and bind.** `scan.js` builds the reconstructed surface. `foundation.js` joins cross sections, articulated hands, limbs and torso into a shared surface net with a collar boundary. The tested studio foundation has 168,176 vertices in one connected component and a 320-point collar. `binding.js` maps surface vertices onto the 52-joint rig. `living.js` creates the separate live scene, drives the facial targets, applies pose movement from `motion.js` and updates bone matrices before the garment step.
4. **Shade.** `complexion.js` projects portrait/profile features, handles the eye materials and uses rest-space coordinates to limit texture sliding. `fibers.js` builds groom detail. The studio uses a directional key and hemisphere fill. `dermis.js` samples a trimmed distribution of face colors and local contrast, blends into the collar, and generates stationary fine grain and freckles. The distribution on the body is inferred. Exact freckle positions, reflectance and light-independent skin color cannot be recovered from the supplied portrait.
5. **Construct a garment.** `seam.js` supplies construction choices and design rules. `couture.js` extracts bounded measurements and validates recipes. `lace-panel.js` handles controls, fitting, opt-in ratings and the solver status. `dress.js` assembles the lining, outer shell, pleats and trims. `embroidery.js` supplies visible textile detail. The studio uses an opaque lining. A pattern proposal changes construction parameters within this system. New arbitrary sewing topology and unobserved back panels still require design work.
6. **Draw and release.** The WebGL renderer consumes skinned geometry and a displacement texture. `living.js` supplies the orthographic camera and handles teardown. `dress.js` releases solver resources on geometry disposal. `start.py` serves the local module allowlist. The fitter and the application keep separate lifetimes. Treat exported photos, private pairs, fitted cameras and meshes as sensitive local files.

## Research and choices

The [Reddit MetaCloth demonstration](https://www.reddit.com/r/TopologyAI/comments/1ywebfw/soft_body_and_cloth_physics_are_basically_solved/) describes a GPU cloth network, a reduced CPU tissue solve and a force return path. Its author reports motion reductions of 8.7%, 5.4% and 1.9% on three axes. Those are figures for that demonstration. The post does not supply a reproducible combination of rig, material calibration, tissue mesh, contact code and test sequence. We found no complete public MetaCloth project matching the clip.

The [NeDO paper](https://arxiv.org/abs/2612.31513), [authors' project page](https://ankachan.github.io/Projects/NeDO/) and [standalone release](https://github.com/zhojyu/nedo/tree/b857e4536ba1306a8d610349a8e7eb1da46634e9) supply the learned optimizer. The paper uses a network to iteratively minimize an implicit time-step objective. That design allows physical constraints between proposals. The released checkpoint made it possible to ship actual inference without training on user images. The upstream penetration results depend on the surrounding collision algorithm. Selene uses different garment energies and contact handling.

[XPBD](https://mmacklin.com/xpbd.pdf) supplies the compliance-based constraint formulation. [NatuPy](https://github.com/mino-minomushi/NatuPy) provided a second reference for compact simulation. We chose tetrahedral elements with implicit integration so each side can shear and tilt under spatially varying loads. [Published shape analysis](https://link.springer.com/article/10.1186/s40691-026-00474-x) informed the separation of shape controls. Studio size changes width, height, drop, lower fullness, spacing and projection. Individual adjustments accommodate different silhouettes. No study measurements were used to assign clinical material properties or infer cup sizes.

We retained the browser renderer to preserve the offline installation and the existing appearance, wardrobe and photo workflows. A native Unreal or CUDA integration would introduce a separate application runtime. The tradeoff is synchronization between JavaScript, WebGPU and WebGL, plus browser-dependent adapter selection.

## Neural cloth implementation

### Network and checkpoint

[tools/pack_nedo.py](../tools/pack_nedo.py) accepts exactly `checkpoints/2026-12-05.pt` from upstream commit `b857e4536ba1306a8d610349a8e7eb1da46634e9`. The original SHA-256 is `2be06733c735120e89ad008b1a79e216290a3026db9b83d5cb6389e06b3c498f`. The [upstream training notes](https://github.com/zhojyu/nedo/blob/b857e4536ba1306a8d610349a8e7eb1da46634e9/README.md) describe 500,000 self-supervised steps, 15 single-layer garments and 56 motion sequences. We used the published inference checkpoint without fine-tuning.

The packer validates the original file, reads its numeric ZIP entries directly, transposes matrix weights and pads for four-channel GPU loads. It never executes the embedded Python object stream. The generated [weight module](../Companion-2.5/avatar/nedo-weights.js) is local. See [license](../Companion-2.5/NeDO-LICENSE.txt) and [attribution](../Companion-2.5/NOTICE.md). To reproduce it in a development checkout, use Python 3.10+ with NumPy and run `python tools/pack_nedo.py path/to/2026-12-05.pt`. A different checkpoint needs a deliberate layout review and fresh parity tests.

[nedo.js](../Companion-2.5/avatar/nedo.js) builds WGSL kernels. Each particle receives nine features from the current gradient, previous gradient and last displacement. The gradient vectors use a free-particle RMS. The update uses the exponential scale. Each normalized input is softly bounded. The network uses a 96-channel encoder, normalized neighbor mixing with self connections, a 384-channel GELU expansion, residual paths, layer normalization, a local direction head and a pooled three-axis scale controller. The optimizer state persists between iterations of a batch. Each batch starts a fresh history. The active patterns share normalization and the controller, while graph edges stay within a sheet.

### One animation frame

1. The CPU updates the moving body, builds world-space guides and predicts cloth positions from velocity, damping and gravity. Five wrapped charts cover the torso and limbs. These use a guide attraction term. Two free pleats and four satin tails complete the 6,242-particle teal outfit. The optional 481-particle neckline increases this to 6,723 particles in 12 sheets.
2. [cloth.js](../Companion-2.5/avatar/cloth.js) takes substeps of at most 1/90 s, or 1/180 s for the independent neckline. Four XPBD iterations solve directional stretch, shear and bending using distance constraints. Zero inverse mass fixes sewn particles to moving anchors. The fitted panels, pleats and tails use contact planes and friction. The neckline interior uses an external obstacle and self-contact.
3. On the last substep, [coupling.js](../Companion-2.5/avatar/coupling.js) can submit the constrained prediction and the unprojected inertial target to WebGPU. Each NeDO iteration computes an energy gradient, updates the hidden features, proposes an increment and projects it into the local contact limits. The directional scale is capped at 1.6 mm per axis per iteration.
4. For unit particle masses, the fitting objective is proportional to the sum of squared inertial errors divided by time step squared, guide errors weighted by the follow coefficient, and squared edge-length errors divided by compliance. The CPU checks each sheet at fractions 1, 1/2, 1/4 and 1/8 of the proposed step. It accepts the first decrease against the submitted starting point. This check does not establish that every future pose has lower energy.
5. The response is a difference from the corresponding CPU solution at submission. On an eligible subsequent frame the CPU mixes in that correction once, clips each component to 3 mm before blending and reprojects contact. At up to 33 ms of simulated age the blend is 0.84. Older corrections have decreasing influence. Results over 90 ms old on arrival or 105 ms at consumption are discarded. Pose changes, held states, resizing, changing clothes and time discontinuities invalidate history. Only one batch may be outstanding.
6. Fitted motion becomes an RGBA8 chart carrying normal lift, two slip components and strain to the outer shell. The dense pleat and ribbon meshes interpolate their particle displacement. The lining carries the textile at tight seams, the axilla and the seated hip fold. This deliberate construction reduces interpenetration but restricts free drape. `tests/shell.mjs` reconstructs the filtered vertex displacement before testing.

This is a hybrid simulation. The full inference graph runs for the selected iteration budget. Selene supplies the objective, delayed integration and CPU collision handling. XPBD remains active every frame and runs alone when WebGPU is unavailable. The contact code below is local to this renderer. It differs from NeDO's upstream CUDA implementation.

## Independent cloth and collision coverage

| Surface | Physical freedom | Contact representation |
| --- | --- | --- |
| Fitted shell | Normal lift and in-plane slip over a lining | Moving planes, limited travel and friction. The lining covers the seated hip crease. |
| Two pleats | Each sheet has 55 × 17 particles, a sewn waistband and no guide spring | Swept self-contact, hand and finger spheres on the corresponding side, and a moving hip or lap envelope. Edge travel is bounded. |
| Four tails | One pinned edge, gravity, elasticity and no guide spring | Swept local planes with travel limits. Structured bow loops follow the body. |
| Optional neckline | A separate 37 × 13 sheet with 26 sewn side particles and 455 free particles | Swept self-contact and a moving depth surface that includes the outer cloth and chest bow. No interior spring or per-point CPU leash. |

### Contact during a substep

[**sweep.js**](../Companion-2.5/avatar/sweep.js) uses metres and interpolates particle segments linearly within each substep. A hierarchy over the material grid stores swept boxes expanded by half the contact thickness per primitive. It is refitted before each self-contact pass. The narrow phase excludes incident primitives, then checks vertex against face and edge against edge. The margins are 0.95 mm on pleats and 0.8 mm on the neckline.

Conservative advancement uses a relative speed bound and a separating plane. A collapsed triangle becomes its longest segment. A nearly parallel edge pair uses a clamped segment calculation. Candidates are sorted by predicted contact time. The solver distributes endpoint corrections along the witness normal using barycentric weights and inverse mass. At the 128-iteration limit a grazing pair retains a conservative witness, which can stop motion early. A single ordered pass can leave residual contacts when another constraint moves the same point.

For a moving plane, signed clearance is quadratic in substep time. The correction checks the interior minimum of clearance divided by time as well as the endpoint. Pleat contact against a moving hand solves the relative sphere intersection quadratic. Spheres enclose skin samples grouped into 12 mm bins on individual hand and finger bones, with a 5.5 mm allowance. These volumes can overestimate contact and the final travel limit can oppose a hand correction.

### Neckline construction

[**cowl.js**](../Companion-2.5/avatar/cowl.js) cuts a bias panel at the current strap spacing. It measures the rest distances once per cut or resize. Coarser links span four, eight and sixteen particles to propagate tension across the panel. The solver applies gravity, drag, edge constraints and collision response in world space. The GPU proposal has a broad 0.5 m search bound and zero guide stiffness. The CPU tests the corrected proposal against contact geometry. The output is converted back to upper-chest space for skinning, with fresh normals on the actual cloth triangles.

The moving obstacle reconstructs the shell lift from its filtered fold map and skinning weights, then rasterizes the chest into an 84 × 84 depth grid at 4 mm spacing. The front envelope adds 2.8 mm of clearance. It includes the posed bow samples and limits steep slopes by raising nearby cells in a band around the center. The extra correction tapers out at 71 mm from center so both side seams sample the underlying surface. For each particle we split its local path wherever it crosses a cell boundary. Bilinear depth interpolated between two frames is cubic along each such segment. Bernstein coefficients bound interior excursions. The solver caps a sweep correction at 35 mm, then enforces endpoint clearance.

This front surface assumes a single outer depth per cell. It cannot represent undercuts, contact from behind or an arbitrary stack of garments. The fitted lining still provides coverage. Pose cuts, held frames, re-dressing, resizing and time discontinuities rebuild or reset motion history. They have no simulated path between poses. Full-resolution geometry is checked separately in tests, without continuously solving every pair of rendered triangles.

## Volumetric tissue and force transfer

[tissue.js](../Companion-2.5/avatar/tissue.js) constructs a tapered 5 × 5 × 4 lattice on each side of the chest. Splitting each of 48 cells into six tetrahedra gives 288 elements per side. Both sides share rest matrices and maintain independent displacements and velocities. Changing the shape rebuilds rest geometry. Size affects depth, breadth and height. Width, drop and lower fullness modify the reference shape. Spacing moves the rendered surface.

The displacement basis uses depth from the rib wall, depth times horizontal coordinate and depth times vertical coordinate. Each has three spatial components, giving nine coordinates per side and zero motion at the rib wall. Assembly projects lumped mass and the rest stiffness onto this basis. At every solver iteration the code recomputes the full deformation gradient F and volume ratio J = det(F) for each element.

The energy follows the compressible [neo-Hookean example in DOLFINx](https://docs.fenicsproject.org/dolfinx/main/cpp/demos/demo_hyperelasticity.html) with an extra strain-hardening term chosen for animation. For S = tr(FᵀF) − 3 − 2 ln J, the energy per rest volume is μ S (1 + 1.25 S) / 2 + λ (ln J)² / 2. The analytical first Piola stress is μ (1 + 2.5 S) (F − F⁻ᵀ) + λ ln(J) F⁻ᵀ. Projecting its work on each basis gradient gives the internal generalized force. The hardening term leaves the small-strain tangent intact.

Implicit midpoint uses up to six modified Newton iterations per substep with mass- and stiffness-proportional damping. The cached 9 × 9 rest operator preconditions the solve. Instrumentation reports iteration count and accepted volume bounds. A small basis, bounded travel limits and a fixed iteration budget keep the problem tractable in a browser. The material parameters are illustrative.

The authored upright shape already includes gravity. [bust.js](../Companion-2.5/avatar/bust.js) measures acceleration at the two rib anchors, transforms it into chest coordinates and includes the change of gravity under tilt. Inertial acceleration is bounded at 4 m/s². Internal substeps are at most 1/240 s. Motion history resets after gaps above 140 ms, on stance discontinuity or while held. The basis changes vertex positions and the local deformation derivatives change normals, including on attached trims. A determinant check backtracks toward the last accepted state to keep element volume ratios strictly between 0.84 and 1.16. Invalid midpoint states reset the solver. The guard is separate from the component travel limits.

The return path has two components. Positive torso strain raises support. Normal projection corrections produce opposing generalized forces on the next tissue step. Contact position determines side and basis weights. The contact estimate assumes 0.2 kg/m² over a 20 × 17 mm sample and caps the acceleration before transfer. The material choices of 965 kg/m³, shear modulus 425 Pa and Poisson ratio 0.415 are adjustable animation parameters. They have not been fitted to measurements. Projection corrections approximate pressure, and the split solver can add damping. The determinant guard cannot prove clearance between the skin and garment.

## Checking an RTX 4070 Ti

The target is a 12 GB RTX 4070 Ti sharing the GPU with the local model. The code requests a high-performance adapter. FP32 avoids a shader-f16 dependency. Matrix kernels compute 8 × 32 output tiles with workgroup reuse. The optimizer reuses storage and bind groups, uploads a graph only when it changes and reads back a single four-float result per particle. The 6,242-particle benchmark allocates **19,357,952 bytes (18.46 MiB)** in explicit solver buffers, including the weights and readback. With the neckline, the corresponding allocation is **20,863,424 bytes (19.90 MiB)**. This excludes WebGL, textures, driver allocations, JavaScript copies and model memory. The browser still chooses the actual adapter.

1. Start the [Windows evaluation build](INSTALL.md) in a separate folder. Use a hardware-accelerated browser on the local machine. Open **Avatar → Fit from photos → Try the studio example → Selene Atelier**. Select the teal outfit, 100%, Natural movement and Walk.
2. Keep the window visible at a fixed size. Warm up until the solver status stabilizes. Use **Measure 10 seconds** three times at CPU, 4, 10 and 30. The selector requests a budget. The status reports the actual path. Check the browser's GPU page if the adapter text is generic.
3. Record the adapter, browser and driver versions, window size, posed frames/s, batches, applied panel updates, stale count and buffer memory. Repeat with the normal Glimmer context loaded and then while generating a response. Compare median runs. A completed batch may have no accepted sheets. A zero panel count means no neural correction reached the displayed physics in that interval.
4. Begin at four iterations. Increase the budget only if enough batches arrive in time and the result looks better in motion. If work routinely expires, lower the budget or select XPBD. High iteration counts increase compute even when the same buffers are reused. The benchmark measures pose submissions. Display presentation and GPU kernel timing require separate profiling.

Native Windows, a physical NVIDIA GPU and co-resident Glimmer inference were unavailable in the development environment. No RTX frame rate, CUDA throughput or total VRAM headroom is claimed.

## Verification and interpretation

Tests used the fictional studio example, controlled clock inputs, temporary account data and software rendering on Linux. [Commands and requirements](TESTING.md#neural-cloth-and-volumetric-tissue) are included. These observations establish numerical behavior. Anatomical accuracy still needs measured references.

### Comparison against the previous build

The following values come from running the same [synthetic rib motion](../tests/bust.mjs) at 60 Hz on both checkouts. They are peak lengths of one local displacement vector after warm-up. There is no moving cloth in this isolated driver, so the change reflects the tissue model and its support settings.

| Motion condition | fbcf94e | Nonlinear solver |
| --- | ---: | ---: |
| 50% size, straps | 1.14 mm | 1.14 mm |
| 145% size, straps | 5.64 mm | 5.58 mm |
| 145% size, structured bodice | 2.59 mm | 2.59 mm |

A separate [two-pass test](../tests/feedback.mjs) replays 120 frames of an actual studio walk at 145% in the teal outfit with CPU cloth. It intercepts just the normal contact callback in the test process. Both runs use the same strain and support logic. The tracked forward surface point differed by at most **0.073 mm** between the pressure-on and pressure-off runs. This verifies a small effect in this case. It does not isolate neural inference or reproduce the demo's three directional percentages.

The paired renders use the same studio input, camera, lighting, pose, size and time under WebGL. Each scene runs 42 poses at 60 Hz. Both request four-iteration WebGPU batches for the last four frames and await pending batches. Two results contribute before capture. The first two columns retain the same teal cut. The third illustrates the optional overlay in the upper views. At the hem, a boosted RGB difference shows subtle motion between the first two columns. This visualization cannot measure penetration.

### Numerical and clipping evidence

| Test | Measurement and scope |
| --- | --- |
| Network parity | A 15-node fixture checks three output vectors against an untransposed-checkpoint calculation. Maximum absolute error after three iterations was 2.91 × 10⁻⁹ m or less. A second test compares all 131 particles, including pins and partial GPU workgroups, with NumPy/SciPy. The 4, 10 and 30 iteration maxima were 4.18 × 10⁻⁹, 8.04 × 10⁻⁹ and 3.78 × 10⁻⁷ m or less. |
| Tetrahedral stability | 24 combinations of size, width, drop and fullness over 4,320 frames alternating 15, 60, 30 and 120 Hz. All tested mass and stiffness matrices had positive Cholesky pivots. Relative element volumes ranged from 0.90008 to 1.11404, with no guard activations under the ordinary synthetic loads. Additional overload, single-sided load, pause, repeated-frame, delayed-result and malformed-result checks passed. |
| Frame rate | The largest differences from the 120 Hz soft-support trace at matched times were 0.557, 0.137 and 0.031 mm at 15, 30 and 60 Hz respectively. |
| Swept primitives | 1,024 moving vertex–face and 1,024 moving edge–edge pairs with known intersection times. All returned a witness by the constructed contact. Of those, 87 reached the conservative iteration cap. This set checks detection. Exact timing has separate analytical fixtures. Separate cases cover an analytically timed crossing, parallel motion, collapsed faces, initial overlap, moving planes, a moving sphere and pinned response. |
| Attachment independence | Two simulated hanging swatches kept both sewn edges fixed. Moving the interior reference targets of one by 120 mm produced identical particle positions at the end of 40 gravity steps. |
| Rate and fit extremes | Five combinations of strap spacing, cup edge and shape, five poses, 12 frames per pose. The 75 sampled frames had zero crossings of accessories with the foundation, the neckline with trims, or the neckline with itself. Peak particle travel from the neckline reference was 44.43 mm. Peak mean positive edge strain was 2.48%. The solver queried 5,386,636 candidate primitive pairs during the test. |
| Fitted layer | Chromium WebGPU on SwiftShader. Three shape settings × five stances, comprising walk, reach, sit, lean and stand. The test submits four-iteration batches and verifies an accepted, energy-decreasing update before sampling each pose. The draped outfit sweep covers 4,007,151 drawn outer triangles in total. It checks the body against the shell, loose accessories against the displaced shell and the neckline against the bow, ribbons and its own nonincident triangles. The WebGPU sweep detected zero crossings. A separate CPU fallback sweep covered the same triangle count with zero detected crossings. |
| Animated refit | Independent NumPy/SciPy inference on the actual 6,723-node packets. 150 consecutive walk frames and 41 extra probes immediately after shape changes. 108 batches completed and 792 panel updates were applied. The 191 probes found zero loose attachment crossings against the foundation and zero neckline crossings against its own nonincident faces or the bow and tails. |
| Style and size variants | CPU cloth and volumetric tissue, three sizes × five combinations of flare and drop × 29 sampled times. Both the original cut and the draped outfit passed all 435 samples per cut without a loose accessory crossing against the foundation. Separately, 8,640 construction inputs were normalized. This last count covers data validation alone. |

The seam check takes the nearest foundation vertex to each of the 26 sewn points. This overestimates distance to the nearest surface triangle. The maximum across the 15 cases was 3.9813 mm on CPU and 3.9460 mm on software WebGPU. The regression fails at 8 mm. It detects a floating edge even when intersections are zero. It does not measure how accurately a seam follows the colored strap.

The geometry tests compare triangle edges and faces in spatial bins, both directions, after skinning. They deliberately include more of the outer shell than the textile opacity mask displays. Samples can miss between-frame tunneling, coplanar overlap, near contact, self-intersection in a fold and a fully enclosed patch with no edge crossing. The seated fold is carried by the lining. Even a passing collision test cannot assess garment aesthetics or whether the material is too stiff. The matched renders use controlled GPU waits. They do not establish the frequency of neural corrections during uninterrupted hardware playback.

In isolated browser sessions the sewing test exercised the ten-to-eleven piece toggle, saved ratings, restoration, budget selection and timer. The photo-fit test covered the optional vision pack, the full and quick head paths, replacement, clothing recovery and profile isolation. It deliberately returns a 404 for the optional vision pack to test recovery. These sessions use generated data and simulated account services. The offline comparison viewer was also exercised with the CPU fallback.

### Issues found during development

- Freeing the pleats uncovered four crossings at the left little finger during the 50% walk. A swept hand volume restored clearance in the failing pose.
- Narrow straps and variable frame times caused the neckline to bunch, cross itself and catch on the bow. Shorter substeps and coarse fabric links spread tension. The obstacle now includes the moving bow. Limiting slopes across the entire chest initially left the side seams visibly suspended. Restricting that correction to the center restored the attachment in the matched profile and added a seam-distance regression.

The previous neural release also fixed the following issues.

- The first material settings suppressed the existing lean response. We retuned compliance against the support and settling traces and kept the previous tests.
- Repeated pose timestamps could replay the last contact correction. The sheet clears the reaction on a duplicate time. A regression test verifies it.
- The first long network comparison exceeded the two-micrometer test tolerance at 30 iterations. Computing edge and inertial differences before adding small displacement terms reduced cancellation. Error fell from 2.94 to 0.38 micrometers on the same test without relaxing the tolerance.
- Two UI handlers shared a name. The benchmark button invoked the photo fitting action. A dedicated handler and an isolated browser regression now exercise the timer and control recovery.

## Unresolved issues and next steps

1. **Measure native hardware.** Collect single-scene frame times, solver ages, update counts and GPU memory with and without the normal language model workload. Use those traces to decide whether adaptive budgets, a worker, additional packing or mixed precision are justified. The current four-step default is provisional.
2. **Extend contact.** Carry swept contact across sheets and sample the dense render surface between posed frames. Prioritize hand against hem, the shoulder and armhole, layered trims and the seated lap. Log minimum signed separation, penetration depth, time of impact and any remaining constraint violations. Verify accelerated results against brute-force small scenes and keep an exact replay for each failure.
3. **Calibrate materials.** Compare tracked points against consented motion footage at a known frame rate, focal length and scale. Measure phase, damping, support and pressure independently. Test a richer displacement basis against the current finite-strain solution and report residuals at the iteration limit. Add a better chest-wall shape and fit individual rest geometry before interpreting pressure quantitatively.
4. **Extend the pattern system.** Build a free front panel with sewable edges, ease and warp/weft properties. Fit lengths from pattern dimensions, validate the material against hanging strips and compare with a matching flat pattern. Keep the current lining for high-contact regions. Add an explicit versioned save option for the neckline if the user wants permanent overlays.
5. **Transfer to personal bodies.** Estimate the uncertainty of scale and shape from multiple views, separate the garment silhouette from underlying anatomy and keep edits reversible. Add user review for hidden regions. Validate collar continuity, skin color under neutral lighting, shoulder and wrist motion and rest-space coordinate transfer separately on each rig family.
6. **Keep the companion reliable.** Preserve clear opt-in controls for Glimmer-created looks and keep design history separate from private sessions. Exercise offline Chat, the studio, personal reconstruction and VRM imports after changes. Maintain verified bundles, source attribution and profile rollback.

See [handoff](HANDOFF.md), [architecture](ARCHITECTURE.md), [privacy](PRIVACY.md) and [dependency notes](DEPENDENCIES.md) for the wider application.
