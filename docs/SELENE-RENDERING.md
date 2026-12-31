# Selene VIII rendering and simulation

**Glimmer Alive · Companion 3.1 evaluation build · 31 December 2026**

[Home](../README.md) · [Use the studio](../Companion-2.5/AVATAR.md) · [Install](INSTALL.md) · [Test commands](TESTING.md) · [Project goals](GOALS.md)

The studio renders a deforming triangle mesh in Three.js. A local face model supplied the fitted head. A trained network proposes garment motion. A separate finite element model computes soft tissue displacement. The language model can suggest a garment recipe, while the renderer and physics code run independently of conversation.

The baseline for this comparison is [5b0f45f](https://github.com/RyuNinja00/Glimmer-Alive/tree/5b0f45f96a1571b04fca332b42847441f9fa8139) on `dev/realistic-human`. It already has the shared figure, portrait shading, fitted clothing, XPBD, shape controls and support-dependent springs. The previous main head, [a23d478](https://github.com/RyuNinja00/Glimmer-Alive/tree/a23d47883141d1357b6b06c7f85638fd2fcfadf2), predates the Selene line. Advancing main carries that history forward, including the replacement of the old starter and the 3.1 Chat work. Keep the earlier installation and profile for rollback.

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
| Local soft tissue | A reduced linear elastic solid for each side of the chest. The rest of the body uses the authored surface, rig weights and pose corrections. The model is intended for animation and has no clinical calibration. |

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

[XPBD](https://mmacklin.com/xpbd.pdf) supplies the compliance-based constraint formulation. [NatuPy](https://github.com/mino-minomushi/NatuPy) provided a second reference for compact simulation. We chose explicit tetrahedral integration over the existing spring response so each side can shear and tilt under spatially varying loads. [Published shape analysis](https://link.springer.com/article/10.1186/s40691-026-00474-x) informed the separation of shape controls. Studio size changes width, height, drop, lower fullness, spacing and projection. Individual adjustments accommodate different silhouettes. No study measurements were used to assign clinical material properties or infer cup sizes.

We retained the browser renderer to preserve the offline installation and the existing appearance, wardrobe and photo workflows. A native Unreal or CUDA integration would introduce a separate application runtime. The tradeoff is synchronization between JavaScript, WebGPU and WebGL, plus browser-dependent adapter selection.

## Neural cloth implementation

### Network and checkpoint

[tools/pack_nedo.py](../tools/pack_nedo.py) accepts exactly `checkpoints/2026-12-05.pt` from upstream commit `b857e4536ba1306a8d610349a8e7eb1da46634e9`. The original SHA-256 is `2be06733c735120e89ad008b1a79e216290a3026db9b83d5cb6389e06b3c498f`. The [upstream training notes](https://github.com/zhojyu/nedo/blob/b857e4536ba1306a8d610349a8e7eb1da46634e9/README.md) describe 500,000 self-supervised steps, 15 single-layer garments and 56 motion sequences. We used the published inference checkpoint without fine-tuning.

The packer validates the original file, reads its numeric ZIP entries directly, transposes matrix weights and pads for four-channel GPU loads. It never executes the embedded Python object stream. The generated [weight module](../Companion-2.5/avatar/nedo-weights.js) is local. See [license](../Companion-2.5/NeDO-LICENSE.txt) and [attribution](../Companion-2.5/NOTICE.md). To reproduce it in a development checkout, use Python 3.10+ with NumPy and run `python tools/pack_nedo.py path/to/2026-12-05.pt`. A different checkpoint needs a deliberate layout review and fresh parity tests.

[nedo.js](../Companion-2.5/avatar/nedo.js) builds WGSL kernels. Each particle receives nine features from the current gradient, previous gradient and last displacement. The gradient vectors use a free-particle RMS. The update uses the exponential scale. Each normalized input is softly bounded. The network uses a 96-channel encoder, normalized neighbor mixing with self connections, a 384-channel GELU expansion, residual paths, layer normalization, a local direction head and a pooled three-axis scale controller. The optimizer state persists between iterations of a batch. Each batch starts a fresh history. The active patterns share normalization and the controller, while graph edges stay within a sheet.

### One animation frame

1. The CPU updates the moving body, builds world-space guides and predicts cloth positions from velocity, damping, gravity and guide attraction. Five wrapped charts cover the torso and limbs. Two pleated side panels and four satin tails complete the benchmark. Its eleven sheets contain 6,242 simulation particles.
2. [cloth.js](../Companion-2.5/avatar/cloth.js) takes substeps of at most 1/90 s. Four XPBD iterations solve directional stretch, diagonal shear proxies and second-neighbor bending proxies, then reapply guide contact and friction. Sewn particles have zero inverse mass. Nearby non-neighbors within a pleat receive a short-range separation correction.
3. On the last substep, [coupling.js](../Companion-2.5/avatar/coupling.js) can submit the constrained prediction and the unprojected inertial target to WebGPU. Each NeDO iteration computes an energy gradient, updates the hidden features, proposes an increment and projects it into the local contact limits. The directional scale is capped at 1.6 mm per axis per iteration.
4. For unit particle masses, the fitting objective is proportional to the sum of squared inertial errors divided by time step squared, guide errors weighted by the follow coefficient, and squared edge-length errors divided by compliance. The CPU checks each sheet at fractions 1, 1/2, 1/4 and 1/8 of the proposed step. It accepts the first decrease against the submitted starting point. This check does not establish that every future pose has lower energy.
5. The response is a difference from the corresponding CPU solution at submission. On an eligible subsequent frame the CPU mixes in that correction once, clips each component to 3 mm before blending and reprojects contact. At up to 33 ms of simulated age the blend is 0.84. Older corrections have decreasing influence. Results over 90 ms old on arrival or 105 ms at consumption are discarded. Pose changes, held states, resizing, changing clothes and time discontinuities invalidate history. Only one batch may be outstanding.
6. Fitted motion becomes an RGBA8 chart carrying normal lift, two slip components and strain to the outer shell. The dense pleat and ribbon meshes interpolate their particle displacement. The lining carries the textile at tight seams, the axilla and the seated hip fold. This deliberate construction reduces interpenetration but restricts free drape. `tests/shell.mjs` reconstructs the filtered vertex displacement before testing.

This is a hybrid simulation. The full inference graph runs for the selected iteration budget. Selene supplies the objective, delayed integration and contact geometry. The upstream CUDA contact system, including its continuous collision and penetration truncation machinery, has not been ported. XPBD stays active on every frame and remains the sole cloth solver if WebGPU is unavailable or fails.

## Volumetric tissue and force transfer

[tissue.js](../Companion-2.5/avatar/tissue.js) constructs a tapered 5 × 5 × 4 lattice on each side of the chest. Splitting each of 48 cells into six tetrahedra gives 288 elements per side. Both sides share rest matrices and maintain independent displacements and velocities. Changing the shape rebuilds rest geometry. Size affects depth, breadth and height. Width, drop and lower fullness modify the reference shape. Spacing moves the rendered surface.

The displacement basis uses depth from the rib wall, depth times horizontal coordinate and depth times vertical coordinate. Each basis function has three spatial components. This gives nine degrees of freedom per side, fixed at the rib wall. The assembly integrates the linear isotropic strain energy and a lumped mass over the tetrahedra, then projects into the basis. It advances the reduced equation `M q'' + C q' + K q = f` by implicit midpoint with mass- and stiffness-proportional damping. The small matrix factorization is reused while support and substep length match.

The authored upright shape already includes gravity. [bust.js](../Companion-2.5/avatar/bust.js) measures acceleration at the two rib anchors, transforms it into chest coordinates and includes the change of gravity under tilt. Inertial acceleration is bounded at 4 m/s². Internal substeps are at most 1/240 s. Motion history resets after gaps above 140 ms, on stance discontinuity or while held. The basis changes vertex positions and the local deformation derivatives change normals, including on attached trims. A determinant check contracts excessive deformation toward rest until all checked relative element volumes are between 0.84 and 1.16.

The return path has two components. Positive torso strain raises support. Normal projection corrections produce opposing generalized forces on the next tissue step. Contact position determines side and basis weights. The contact estimate assumes 0.2 kg/m² over a 20 × 17 mm sample and caps the acceleration before transfer. The material choices of 965 kg/m³, shear modulus 425 Pa and Poisson ratio 0.415 are adjustable animation parameters. They have not been fitted to measurements. Projection corrections approximate pressure, and the split solver can add damping. The determinant guard cannot prove clearance between the skin and garment.

## Checking an RTX 4070 Ti

The target is a 12 GB RTX 4070 Ti sharing the GPU with the local model. The code requests a high-performance adapter. FP32 avoids a shader-f16 dependency. Matrix kernels compute 8 × 32 output tiles with workgroup reuse. The optimizer reuses storage and bind groups, uploads a graph only when it changes and reads back a single four-float result per particle. The 6,242-particle benchmark allocates **19,357,952 bytes (18.46 MiB)** in explicit solver buffers, including the weights and readback. This excludes WebGL, textures, driver allocations, JavaScript copies and model memory. The browser still chooses the actual adapter.

1. Start the [Windows evaluation build](INSTALL.md) in a separate folder. Use a hardware-accelerated browser on the local machine. Open **Avatar → Fit from photos → Try the studio example → Selene Atelier**. Select the teal outfit, 100%, Natural movement and Walk.
2. Keep the window visible at a fixed size. Warm up until the solver status stabilizes. Use **Measure 10 seconds** three times at CPU, 4, 10 and 30. The selector requests a budget. The status reports the actual path. Check the browser's GPU page if the adapter text is generic.
3. Record the adapter, browser and driver versions, window size, posed frames/s, batches, applied panel updates, stale count and buffer memory. Repeat with the normal Glimmer context loaded and then while generating a response. Compare median runs. A completed batch may have no accepted sheets. A zero panel count means no neural correction reached the displayed physics in that interval.
4. Begin at four iterations. Increase the budget only if enough batches arrive in time and the result looks better in motion. If work routinely expires, lower the budget or select XPBD. High iteration counts increase compute even when the same buffers are reused. The benchmark measures pose submissions. Display presentation and GPU kernel timing require separate profiling.

Native Windows, a physical NVIDIA GPU and co-resident Glimmer inference were unavailable in the development environment. No RTX frame rate, CUDA throughput or total VRAM headroom is claimed.

## Verification and interpretation

Tests used the fictional studio example, controlled clock inputs, temporary account data and software rendering on Linux. [Commands and requirements](TESTING.md#neural-cloth-and-volumetric-tissue) are included. These observations establish numerical behavior. Anatomical accuracy still needs measured references.

### Comparison against the previous build

The following values come from running the same [synthetic rib motion](../tests/bust.mjs) at 60 Hz on both checkouts. They are peak lengths of one local displacement vector after warm-up. There is no moving cloth in this isolated driver, so the change reflects the tissue model and its support settings.

| Motion condition | 5b0f45f | New solver |
| --- | ---: | ---: |
| 50% size, straps | 2.07 mm | 1.14 mm |
| 145% size, straps | 6.47 mm | 5.64 mm |
| 145% size, structured bodice | 2.88 mm | 2.59 mm |

A separate [two-pass test](../tests/feedback.mjs) replays 120 frames of an actual studio walk at 145% in the teal outfit with CPU cloth. It intercepts just the normal contact callback in the test process. Both runs use the same strain and support logic. The tracked forward surface point differed by at most **0.073 mm** between the pressure-on and pressure-off runs. This verifies a small effect in this case. It does not isolate neural inference or reproduce the demo's three directional percentages.

The delivered side-by-side captures use the baseline and new WebGL scenes, the same camera, the same teal design and a 1/60 s time increment for 18 posed frames. The new path enables the four-step GPU solver for the last four frames, waiting for each submission. Two batches contribute before capture. The comparison includes walking at 38° with 145% size, leaning at 83° with 145%, and walking at −24° with 100%. The final column shows the absolute display RGB difference multiplied by 12 and clipped to the display range. It highlights small contour and pattern shifts. Only the geometry tests establish whether an intersection was detected.

### Numerical and clipping evidence

| Test | Measurement and scope |
| --- | --- |
| Network parity | A 15-node fixture checks three output vectors against an untransposed-checkpoint calculation. Maximum absolute error after three iterations was 2.91 × 10⁻⁹ m or less. A second test compares all 131 particles, including pins and partial GPU workgroups, with NumPy/SciPy. The 4, 10 and 30 iteration maxima were 4.18 × 10⁻⁹, 8.04 × 10⁻⁹ and 3.78 × 10⁻⁷ m or less. |
| Tetrahedral stability | 24 combinations of size, width, drop and fullness over 4,320 frames alternating 15, 60, 30 and 120 Hz. All tested mass and stiffness matrices had positive Cholesky pivots. Relative element volumes ranged from 0.897 to 1.145, with no guard activations under the ordinary synthetic loads. Additional overload, single-sided load, pause, repeated-frame, delayed-result and malformed-result checks passed. |
| Frame rate | The largest differences from the 120 Hz soft-support trace at matched times were 0.574, 0.139 and 0.031 mm at 15, 30 and 60 Hz respectively. |
| Fitted layer | Chromium WebGPU on SwiftShader. Three shape settings × five stances, comprising walk, reach, sit, lean and stand. The test submits four-iteration batches and verifies an accepted, energy-decreasing update before sampling each pose. The sweep covered 4,007,151 drawn outer triangles in total with zero detected body crossings or loose accessory crossings against the displaced shell. The CPU fallback swept the same count separately with zero detected crossings. |
| Animated refit | Independent NumPy/SciPy inference on the actual 6,242-node packets. 150 consecutive walk frames and 41 extra probes immediately after shape changes. 108 batches completed and 658 panel updates were applied. No loose attachment crossed the foundation in the 191 probes. |
| Style and size variants | CPU cloth and volumetric tissue, three sizes × five combinations of flare and drop × 29 sampled times. No loose accessory crossing in 435 samples. Separately, 8,640 construction inputs were normalized. This last count covers data validation alone. |

The geometry tests compare triangle edges and faces in spatial bins, both directions, after skinning. They deliberately include more of the outer shell than the textile opacity mask displays. Samples can miss between-frame tunneling, coplanar overlap, near contact, self-intersection in a fold and a fully enclosed patch with no edge crossing. The seated fold is carried by the lining. Even a passing collision test cannot assess garment aesthetics or whether the material is too stiff. The matched renders use controlled GPU waits. They do not establish the frequency of neural corrections during uninterrupted hardware playback.

### Issues found during development

- The first material settings suppressed the existing lean response. We retuned compliance against the support and settling traces and kept the previous tests.
- Repeated pose timestamps could replay the last contact correction. The sheet clears the reaction on a duplicate time. A regression test verifies it.
- The first long network comparison exceeded the two-micrometer test tolerance at 30 iterations. Computing edge and inertial differences before adding small displacement terms reduced cancellation. Error fell from 2.94 to 0.38 micrometers on the same test without relaxing the tolerance.
- Two UI handlers shared a name. The benchmark button invoked the photo fitting action. A dedicated handler and an isolated browser regression now exercise the timer and control recovery.

## Unresolved issues and next steps

1. **Measure native hardware.** Collect single-scene frame times, solver ages, update counts and GPU memory with and without the normal language model workload. Use those traces to decide whether adaptive budgets, a worker, additional packing or mixed precision are justified. The current four-step default is provisional.
2. **Improve contact.** Add swept vertex–face and edge–edge checks for fast transitions and two-sided self-contact. Test sustained movement at the armhole, center neckline, seated lap, narrow folds and layered hems. Expand the dense triangle sweep from snapshots to consecutive frames. Record maximum penetration depth and minimum signed distance alongside crossing counts.
3. **Calibrate materials.** Compare tracked points against consented motion footage at a known frame rate, focal length and scale. Measure phase, damping, support and pressure independently. Test a larger displacement basis and nonlinear elasticity under large strain. Add a better chest-wall shape and fit individual rest geometry before interpreting pressure quantitatively.
4. **Allow more independent drape.** Separate freely hanging front and neckline panels from the current fitted charts. Introduce real sewing boundaries, fabric direction, material tests and adjustable ease. Keep the fitted lining available for high-contact zones until the new collision code passes.
5. **Transfer to personal bodies.** Estimate the uncertainty of scale and shape from multiple views, separate the garment silhouette from underlying anatomy and keep edits reversible. Add user review for hidden regions. Validate collar continuity, skin color under neutral lighting, shoulder and wrist motion and rest-space coordinate transfer separately on each rig family.
6. **Keep the companion reliable.** Preserve clear opt-in controls for Glimmer-created looks and keep design history separate from private sessions. Exercise offline Chat, the studio, personal reconstruction and VRM imports after changes. Maintain verified bundles, source attribution and profile rollback.

See [handoff](HANDOFF.md), [architecture](ARCHITECTURE.md), [privacy](PRIVACY.md) and [dependency notes](DEPENDENCIES.md) for the wider application.
