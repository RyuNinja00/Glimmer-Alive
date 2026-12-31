# Photo reconstruction in Glimmer Alive

Selene VI development branch • Implementation and GitHub source review

## What to expect

The same set of photos supports three different modes. Try the [capture guide](../Companion-2.5/AVATAR.md#fit-from-photos) first.

| Result | What you get | What you can keep |
| --- | --- | --- |
| **Animate reconstruction** | A 52-joint model of the measured surface with moving eyes, expression targets and finger chains. The photographed outfit moves with it. | Active for this session, including the enabled Chat dock. Switch to wardrobe to edit clothing. |
| **View 3D reconstruction** | A static model of the visible clothed exterior, with color sampled from the reference views. Rotate, switch between face and full length, or use Clay to judge depth without color. | Export GLB saves the visible likeness, including clothing and face colors. The scale is normalized to a nominal 1.72 m. |
| **Preview on Selene** | An animated fit with wardrobe support. There are 21 controls, a smooth displacement field from 96 facial locations and lateral and depth corrections at 27 levels. Portrait color is projected onto the moving skin in memory. | Save look and Export fit keep the numeric settings. Reapply a portrait to restore photo color. |

These are approximations. A face can look very close straight on because its photograph supplies the color. Inspect a rotated clay view to judge the actual geometry. For the photo mesh the torso, arms and legs are five overlapping closed components. Fingertips and toes are grouped. The head includes hair as an outer surface. Armpits, creases, the nape, garment hems and hands can show joining or projection errors. The GLB export has no bones or expression targets. Do not use it for measurements, manufacturing or identification.

## Switching photo sets

The studio clears its sample on the first upload unless you choose to keep the other example views. Use **Clear photos** to start another personal set. Replacing one tile invalidates the active reconstruction. Analyze again to recompute the whole mesh from the visible tiles.

A usable close profile needs a supported nose tip, visible forehead and lip contour, and continuous face rows. A reversed or distorted outline can fail that check. The studio reports this and estimates depth from the other views. A supported profile still cannot prove that the views match. Inspect both sides after fitting.

The head solver uses separate scales above and below the nose, a bounded horizontal scale and a separate volume for gathered hair. It keeps narrow features such as the nose local to the center of the face. The live rig, static color viewer and GLB share that surface when a usable portrait and front face are available. A simpler two-view scan limits the combined front-to-back extent of head sections. Eyelids, flyaway hairs and other animated details remain specific to the live model.

## Data flow

1. The worker verifies the pinned local vision payload and returns pose, foreground masks and face landmarks. The browser decodes and resizes the photos before the worker receives them. The profile uses the foreground mask. Keep the nose pointing to screen left for this close view.
2. The body solver registers independent image heights at the crown, nose, shoulders, pelvis, knees, ankles and floor. Median mask runs containing the appropriate anchor supply widths. A forward forearm merging with the torso is bounded against nearby side rows. The optional back contributes to width and supplies color. The missing rear uses the front as a fallback. A real back view matters.
3. The scan uses elliptical sections guided by those observations, a denser sampling over the head, profile constraints on the nose, and a rasterized depth field from facial triangles. Position smoothing is weaker in the central face. Samples from the cameras blend into a linear vertex-color buffer. The exporter packs positions, normals, colors and triangle indices into one binary glTF. The inspector runs on input events and disposes its separate renderer on close.
4. Editable wardrobe fitting follows another path. Portrait coordinates are leveled at the irises and normalized to cheek span. After subtracting a calibrated render of Selene, bounded offsets at 96 sites are interpolated over the starter's rest pose. A second set of offsets is relative to neutral front and side renders. Existing skin weights, expression targets, clothing and joint offsets stay active. The face texture uses triangle-based correspondence with masks around moving eyes, brows and lips. It stays in memory. Chat and style prompts exclude the GLB, texture and shape offsets.
5. The stored format accepts fixed-length integer arrays with entries from −100 to 100. Existing plain slider files remain readable. A pin disables replacement of the associated group of dense offsets. Conventional unlocked adjustments remain available. A wardrobe preset is distinct from an imported VRM.

## Direct animation

The live renderer starts with the scan itself. The eye centers define the scale of the portrait registration. The head uses interpolated landmark depth, a measured outline when available and a smooth transition from the chin to the throat. A profile with a distinct high posterior hair mass activates a swept knot. The fiber generator samples pigmentation and produces up to 3,210 curves, with small delayed motion in loose lengths.

The skin shader samples the portrait and optional profile with rest-space coordinates. The original lighting stays largely intact. A small directional response, pore variation and warm grazing light approximate skin scatter. Curved ocular patches use the source iris, a moving gaze offset, catchlights and a lid sweep. A pair of tapered lash arrays follows closure. Smile, jaw and brow targets are separate from the rotation of the skull.

Rings around the limbs and torso supply joint positions and blend weights. The hand solver ends the forearm near the measured wrist and binds a constructed palm and five tapered digits per hand. Individual finger lengths and nails are inferred. This rig shares the movement controller with the wardrobe avatar. The still scan and editable fit remain available separately.

## GitHub work reviewed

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
