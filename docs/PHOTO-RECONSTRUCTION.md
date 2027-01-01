# Photo reconstruction in Glimmer Alive

## Angled photos and a separate body

Choose **Fit a separate avatar from angled photos**. Use one front and one side standing shot with visible shoulders, knees and ankles. Separate the hands from the waist if possible. Add a face close-up and optionally another angle in Profile. A long skirt, heels, rotated hips or hidden knees reduce confidence. The estimator normalizes height to the 1.72 m animation rig. It cannot infer real-world dimensions or recover hidden anatomy from a silhouette.

The browser corrects pose and estimates sections of the body inside the clothing. Set upper and lower allowances separately. **Add GLB reference** accepts an upright static triangle mesh, up to 96 MiB, with visible legs. Mesh measurements are optional. There is no GLB texture or animation import on this path. The code rejects external resources and compressed or unsupported geometry. Use Remove GLB to return to the photo evidence.

**GNM Body v4** is on by default for this path. Uncheck to compare the direct fit. The GNM prior estimates missing depth and correlated changes in shape, especially where the legs overlap. The existing avatar mesh receives the estimated proportions and cross sections. Strong observations keep more influence and manual adjustments are applied last. Select **Replace animation** to update the preview. The separate figure wears activewear. Its measurements, face images, reference mesh and adjustments stay out of saved profiles. Keep any exported head source and fit files private. A matching full head can be re-used across body adjustments without a second head solve.

**Native mesh** is available after [full GNM setup](FULL-GNM.md). With GNM Body enabled, loading the matching full head selects the native surface if available. Confirm **Native GNM Body** and **Full GNM v4** in the status. Compare using **Use the native GNM mesh and articulated hands** and **Replace animation**. Switching off the native option keeps the same estimated proportions on the compatible mesh. A missing or damaged pack leaves the regular fit available. The optional mesh supports fitted activewear. Return to wardrobe for other garments.

The original level-photo, studio, saved wardrobe and imported VRM paths remain available. Full GNM Head still uses its own optional installation. GNM Body conditional fitting runs locally without a second install or an inference server.

Selene VIII development branch • [Full GNM fitting](FULL-GNM.md) • [Anatomical head implementation and source review](ANATOMY.md)

## What to expect

The same set of photos supports three different modes. Try the [capture guide](../Companion-2.5/AVATAR.md#fit-from-photos) first.

| Result | What you get | What you can keep |
| --- | --- | --- |
| **Animate reconstruction** | A 52-joint model of the measured surface with moving eyes, expression targets and finger chains. The photographed outfit moves with it. | Active for this session, including the enabled Chat dock. Switch to wardrobe to edit clothing. |
| **View 3D reconstruction** | A static model of the visible clothed exterior, with color sampled from the reference views. Rotate, switch between face and full length, or use Clay to judge depth without color. | Export GLB saves the visible likeness, including clothing and face colors. The scale is normalized to a nominal 1.72 m. |
| **Preview on Selene** | An animated fit with wardrobe support. There are 21 controls, a smooth displacement field from 96 facial locations and lateral and depth corrections at 27 levels. Portrait color is projected onto the moving skin in memory. | Save look and Export fit keep the numeric settings. Reapply a portrait to restore photo color. |

These are approximations. A face can look very close straight on because its photograph supplies the color. Inspect a rotated clay view to judge the actual geometry. For the photo mesh the torso, arms and legs are five overlapping closed components. Fingertips and toes are grouped. Animated captures use a separate scalp and fibers. The still mesh uses surface color and a solid knot when detected. Armpits, creases, the nape, garment hems and hands can show joining or projection errors. The GLB export has no bones or expression targets. Do not use it for measurements, manufacturing or identification.

## Switching photo sets

The studio clears its sample on the first upload unless you choose to keep the other example views. Use **Clear photos** to start another personal set. Replacing one tile invalidates measurements. The current animation may stay visible while you prepare a replacement. Analyze again to recompute the whole mesh from the visible tiles.

A usable close profile needs a supported nose tip, visible forehead and lip contour, and continuous face rows. A reversed or distorted outline can fail that check. The studio reports this and estimates depth from the other views. A supported profile still cannot prove that the views match. Inspect both sides after fitting.

With a usable front face crop and portrait, `head-fit.js` solves for one identity and independent camera and expression parameters. A supported profile constrains the moving outline. A local color edge may shift the visible ear. The fallback still scan bounds combined head depth without a portrait. The animated and exported anatomical surfaces share a neck connection.

## Data flow

1. The worker verifies the pinned local vision payload and returns pose, foreground masks and face landmarks. The browser decodes and resizes the photos before the worker receives them. The profile uses the foreground mask. Keep the nose pointing to screen left for this close view.
2. The body solver registers independent image heights at the crown, nose, shoulders, pelvis, knees, ankles and floor. Median mask runs containing the appropriate anchor supply widths. A forward forearm merging with the torso is bounded against nearby side rows. The optional back contributes to width and supplies color. The missing rear uses the front as a fallback. A real back view matters.
3. The scan fits body cross sections. With sufficient face data it replaces upper rings with the fitted GNM head, stitches the neck, and blends photographic samples. The inspector uses a disposable renderer. Binary glTF stores positions, normals, colors, indices and attribution.

## Direct animation

The live renderer uses eight facial controls on the fitted rest pose. A separate cap carries swept fibers. A high posterior mass on the profile can add a knot. The solver excludes this mass when bounding skull depth.

The skin shader samples portrait and profile at rest-space coordinates. Gain matching and a warm highlight approximate skin response. Source illumination remains visible. Refracting globes sit behind deformable lids. The tear line and lash roots follow the same lid loops.

Rings around the limbs and torso supply joint positions and blend weights. The hand solver ends the forearm near the measured wrist and binds a constructed palm and five tapered digits per hand. Individual finger lengths and nails are inferred. This rig shares the movement controller with the wardrobe avatar. The still scan and editable fit remain available separately.

## Earlier source review for the body and wardrobe

**Direct reuse.** The existing Three.js runtime and verified MediaPipe tasks remain. The new [face map](../Companion-2.5/avatar/facemap.js) converts the triangle indices from Google's canonical face mesh. [Attribution and file hashes](../Companion-2.5/Vision-NOTICE.md) accompany the package. The other entries informed engineering decisions. No outside model weights were added in this pass.

### Facial shape, detail and projection

| Source inspected | Useful technique and decision |
| --- | --- |
| [MediaPipe face topology](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) and [geometry pipeline](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/libs/geometry_pipeline.cc) | Converted 898 triangles over 468 vertices. Iris points guide roll and registration. The original metric pipeline needs camera assumptions. Browser depth stays relative. |
| [eos texture extraction](https://github.com/patrikhuber/eos/blob/master/include/eos/render/texture_extraction.hpp) | Project camera samples through triangle correspondence. The current implementation gates mobile facial areas. Per-triangle visibility testing is a good next step for oblique portraits. |
| [MindAR face geometry](https://github.com/hiukim/mind-ar-js/blob/master/src/face-target/face-geometry/face-geometry.js) | Indexed geometry with separate position and UV attributes informed the choice to keep indices stable across portraits. |
| [three-projected-material](https://github.com/marcofugaro/three-projected-material/blob/master/src/ProjectedMaterial.js) | Store the projection in reference space so color stays attached during motion. The Glimmer implementation uses the original body vertex positions. |
| [3DDFA V2](https://github.com/cleardusk/3DDFA_V2/blob/master/TDDFA.py) | Separate crop transforms and model-space reconstruction. Keep the front crop transform recoverable for head placement. |
| [DECA](https://github.com/yfeng95/DECA/blob/master/decalib/deca.py) | Separates coarse face, UV appearance, expressions and detailed displacement. Useful target for an optional desktop solver. Its network and assets are outside the current runtime. |
| [MICA](https://github.com/Zielon/MICA/blob/master/micalib/models/mica.py) | Interesting identity-shape estimator. Check the separate model and license requirements before any integration. No identity embedding is computed here. |

### Human shape and complete surfaces

| Source inspected | Useful technique and decision |
| --- | --- |
| [Open3D VoxelGrid](https://github.com/isl-org/Open3D/blob/main/cpp/open3d/geometry/VoxelGrid.cpp) and [carving example](https://github.com/isl-org/Open3D/blob/main/examples/python/geometry/voxel_grid_carving.py) | Cross-check silhouette support from several directions. The browser uses cross sections instead of allocating a dense 3D voxel grid. |
| [Shape from Silhouettes](https://github.com/KKeishiro/Shape-from-Silhouettes) | A useful calibrated-camera baseline. Ordinary phone images lack those matrices and people change pose. |
| [EasyMocap triangulator](https://github.com/zju3dv/EasyMocap/blob/master/easymocap/mytools/triangulator.py) | Reprojection and joint visibility are useful checks. Accurate triangulation needs calibrated views of matching points. |
| [SMPLify-X](https://github.com/vchoutas/smplify-x/blob/master/smplifyx/fitting.py) | Joint confidence, pose priors and shape optimization offer a future route to mixed-pose fitting. The current solver retains Selene's original skeleton. |
| [ECON](https://github.com/YuliangXiu/ECON/blob/master/apps/infer.py) | We examined the treatment of occlusion, loose clothing and landmark versus silhouette losses. Use independent mask checks, preserve editable fits and ask for a clean capture on failure. |
| [PIFu](https://github.com/shunsukesaito/PIFu/blob/master/lib/mesh_util.py) and [PIFuHD](https://github.com/facebookresearch/pifuhd/blob/main/lib/mesh_util.py) | Query an implicit surface and extract triangles. These are interesting desktop experiments for recovering a clothed exterior. They introduce a separate model stack. |
| [SiTH](https://github.com/SiTH-Diffusion/SiTH) and [PSHuman](https://github.com/pengHTYX/PSHuman) | Generative estimates can fill unseen regions. The priority for likeness is measured reference coverage. Ask for the back image and disclose any mirrored colors. |
| [COLMAP fusion](https://github.com/colmap/colmap/blob/main/src/colmap/mvs/fusion.cc) and [Meshroom](https://github.com/alicevision/Meshroom) | Consider a calibrated capture workflow with many overlapping angles and a stationary subject. A few independently posed views offer less evidence. |
| [Three.js glTF exporter](https://github.com/mrdoob/three.js/blob/r169/examples/jsm/exporters/GLTFExporter.js) | Reviewed binary buffer alignment and attribute packaging. The dedicated writer handles one indexed color mesh. No textures, source image metadata, remote URLs or external dependencies travel with the file. |

## Evaluation and next experiments

- Run `node tests/reconstruction.mjs` to generate two orthographic masks of a synthetic solid with known dimensions, change its depth, validate offsets, test the wardrobe and reload the exported geometry. A 64 × 54 test section measured 63.98 × 53.98 in input units. This isolates numerical behavior under controlled projections. It excludes pose estimation, fabric and natural camera error.
- The example in the standalone viewer uses five views of a generated adult. No user photographs were supplied. Validate the result in rotation, compare Clay and Photo, and reopen the GLB in a separate viewer. Keep color exports private.
- A useful next experiment is a consented subject photographed at measured camera height, distance and focal length with held-out three-quarter views. Report projected contour error, interocular-normalized landmark error and torso-depth error across repeated captures. Separate error due to the mask from error due to the reconstruction. Hold out those photos during tuning.
- The animated mesh still has overlapping parts. Improve the joins, fit an articulated jaw interior and calibrate hair and profile views before adding an animation export. The skin treatment approximates light transport, and the portrait carries lighting from the source. Real photos and angles outside the supplied views may reveal distortion.
