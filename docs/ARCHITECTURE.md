# Architecture and maintenance map

## Separate avatars and motion

- `photo-worker.js` supplies pose landmarks, masks and faces locally. `posed.js` creates a neutral joint frame and portrait crops. `envelope.js` handles garment allowances. `glb-fit.js` samples paired leg sections and robust waist and shoulder measurements. The original images and the standing mesh never enter a model prompt or profile.
- `body-fit.js` conditions Google GNM Body population statistics on this frame. `proportions.js` maps the connected surface, section diagonals and joint rest positions together before skinning. `binding.js`, `foundation.js` and `hand.js` retain one indexed surface up to the fitted head boundary. The default body choice affects only angled fits. The full head import still validates the matching crop hashes.
- `tools/gnm_body.py --pack` builds an optional fixed-pose vertex and joint response in the GNM cache. `start.py` exposes only the fixed-size population file at `/avatar/GNM-Body.pack`. `native-body.js` verifies its checksum, evaluates the same conditional fit and attaches the fitted head. The loader runs on native selection or full head import for angled photos. No model runtime enters Chat. The native pack, measured sections and solver vector have session scope in the viewer.
- `motion.js` interpolates the captured gait and controls foot placement. The viewer explicitly requests pose blending. A seek, discontinuity or held frame can reset solver history. `contact.js` handles swept triangles and diagnostics. `garment.js` creates separately cut layers. `knit.js` bridges short concavities in activewear.
- `coupling.js` submits one shared neural batch at a time. `neural-worker.js` isolates GPU completion from the render loop on supported local HTTP pages. XPBD continues across unavailable or delayed GPU results. No changes to profile readers, saved appearance ownership, Workshop or device controls.

## Studio cloth

After posing, avatar/dress.js applies the rest shape and a reduced finite-strain tetrahedral solve, updates the body and trims, then samples the posed surface. The fitted layer returns torso strain and opposing contact forces for the next step. WebGPU can run NeDO on the active garment panels asynchronously. See [the model, source map and tests](SELENE-RENDERING.md).

avatar/cloth.js integrates particles in world space. Four XPBD iterations solve stretch, shear and bending. Fitted panels keep spring guides. Pleats and ribbon tails hang from their sewn edges subject to moving contact envelopes. avatar/sweep.js checks moving planes, hand spheres and swept vertex–face and edge–edge pairs within each pleat and within the neckline. The fitted lining and dense render mesh retain their existing topology. External furniture, arbitrary inter-garment contact and continuous narrow-phase tests of every render triangle remain open.

avatar/cowl.js adds an optional bias-cut panel above the fitted shell. Two pinned sides follow the upper chest. The interior responds to gravity, tension, drag and a moving depth surface reconstructed from displaced fabric and the upper bow. Substeps are at most 1/180 second on this sheet and 1/90 second elsewhere. avatar/lace-panel.js owns the session toggle. It passes a separate flag through living.js and dress.js so wardrobe recipes and the Chat schema remain stable.

Five closed charts sample the torso and limbs. Refitting updates their rest lengths. An RGBA8 map carries lift, two slip components and strain to a separate outer shell with the body's topology. Its fitted lining also carries the pattern at sewn contact regions. The shell uses a shorter draw range at the seated hip fold. Two pleat sheets and four tail sheets in the teal pattern use the same solver and interpolate the results to denser meshes. Bow loops keep their structured shape.

avatar/dermis.js measures trimmed cheek and forehead color in sRGB, converts to linear light, and blends into the collar. It estimates grain and pigment density from dark local residuals. Stationary 3D noise in rest coordinates supplies the spatial distribution. A future full-body pipeline could use exposed skin regions with confidence weighting after white balance and clothing segmentation.

The solver follows the [XPBD formulation](https://mmacklin.com/xpbd.pdf). The shape controls draw on [3D shape analysis](https://link.springer.com/article/10.1186/s40691-026-00474-x). [NeDO](https://ankachan.github.io/Projects/NeDO/) contributes the packed network weights and optimizer architecture. [NatuPy](https://github.com/mino-minomushi/NatuPy) is a research reference only.

## Studio body deformation

The shared rig calls the local tissue solver through avatar/bust.js and avatar/tissue.js after updating bone matrices. Two rib anchors supply inertial acceleration and tilt relative to upright gravity. Size and garment support change the response. Bounded integration steps, pose resets and a motion switch prevent stale velocities when resuming playback. The rest surface already accounts for gravity while standing.

The body and chest trim use the same precomputed front surface weights. Each frame starts with cached bind positions and transforms normals by the cofactor of the deformation gradient. A reach transition refreshes the cache with the corrected shoulders. Material coordinates stay attached to the mesh. Different falloffs for depth and lateral displacement protect the outer crease.

## Studio foundation and fitted clothing

The bundled studio animation builds avatar/foundation.js once on a 3.6 mm lattice. A rolling surface net joins the torso, limbs and fingers. It uses the existing 52-joint rig and zips the open collar to matching vertices on the separate GNM surface. The reach corrective relaxes both shoulder regions in posed coordinates, then stores positions and normals in bind space. Other reconstructions keep the captured surface and hands.

The local image reader in avatar/couture.js estimates bounded measurements and suggests a cut from hue, row extent, occupancy and gaps. avatar/seam.js normalizes named techniques and ranks explicit local ratings. avatar/lace-panel.js versions asynchronous requests and file selections. The studio bridge in avatar/studio.js reuses style_plan and wardrobe revisions, checks permissions before and after inference, and leaves the regular wardrobe, imported models and face controls separate.

avatar/embroidery.js shades fitted layers in rest coordinates. avatar/dress.js binds separate ribbons and pleats and projects hip vertices against the body field. Standing and walking follow the hip rotation. Sitting uses a separate lap and seat shape. The moving guides supply the contact constraints for the cloth solver. The previous fitting stays active until a candidate is built. Changing or removing the outfit retires accessories, material and texture resources without changing the body topology.

[Handoff](HANDOFF.md) · [Validation](TESTING.md) · [Privacy](PRIVACY.md)

The shipped runtime is under `Companion-2.5/`. Modules below are relative to it. There is no JavaScript build pipeline for the running app. The browser loads local JavaScript, CSS, a bundled renderer and a starter VRM from a Windows Python server.

## Multi-view fitting

`fitting.js` offers a static GLB, an editable fit and a live reconstruction. `living.js` takes a fresh scan, builds a second scene and shares the existing WebGL renderer and presence state. `full-fit.js` reads the precomputed studio head or verifies a local fit from `tools/gnm_fit.py`. It matches the pixel digests before activating the new scene. Its source and result files stay on the user’s filesystem. There is no new HTTP endpoint. For the quick path, `head-fit.js` solves for identity and separate cameras with the compact data in `head-data.js`. `anatomy.js` places the head, joins the neck and maps colors. `binding.js` fits and weights the skeleton and hands. `complexion.js` shades skin, eyes, lids and lashes. `fibers.js` follows the measured crown. `view.js` switches scenes at the render boundary. Pose, expression and audio taps continue while live. The studio example reads a fixed PNG/JSON pair. A user's own capture always goes through the local worker.

Each analysis constructs fresh measurements. `rebuild.js` validates foreground spans. The solver can discard a geometrically inconsistent profile and retry. `scan.js` keeps the torso and limbs, compacts away the old upper rings on a supported fit, and includes static eyes and the knot for export. The animated path shares this fitted skin and adds its own optical surfaces and fibers. The two-view path keeps a bounded approximation without a visible portrait. The renderer suspends drawing while the analysis worker runs, preserving the manual pause flag. During same-set replacement the app builds a new scene before releasing the old one. Explicit clearing releases the current scene. See [head details](ANATOMY.md).

The active scene retains copies of its color maps while docked. Leaving the fitting UI frees input bitmaps. Scene disposal frees the rig, geometry, materials and maps. The unmodified wardrobe scene stays available in memory for an immediate switch back.

Read [the reconstruction notes](PHOTO-RECONSTRUCTION.md). The calibrated map in facemap.js supplies topology and the neutral starter. rebuild.js computes face displacements and cross sections. scan.js creates a static surface and writes the binary glTF. inspector.js provides a separate disposable camera and material view. skin.js maps a transient portrait texture to the animated body. Only numeric shape corrections persist in the wardrobe.

The single-use classic worker in avatar/photo-worker.js verifies a bounded gzip payload before creating any code URLs. Its policy permits only blob resources and WebAssembly. It uses local MediaPipe pose, segmentation and face tasks. The dedicated segmenter avoids blank or unsupported float masks seen in the pose graph on software WebGL. The fitter in avatar/fit.js samples only runs containing joint anchors and combines unitless front and rear results with 60% and 40% weight when both are present. Single views use their own values. Side depth has separate axes. Face ratios come from the portrait when available.

The shared UI in avatar/fitting.js lets users adjust or reject the proposal. avatar/form.js maps it onto the captured rig in rest space. Every edit derives from original geometry and follows the existing clothing and joint pipeline. The optional photoFit object is a set of integer controls and optional fixed-length arrays with entries from −100 to 100. It is validated separately from AI choices. Older versions can read the original appearance fields but ignore or discard the offsets. Export the fit before rolling back.

## Chat tools in 3.1

The Chat route in start.py checks intent before ordinary response planning. chat_tools.py restricts each proposal to the requested operation. Local Glimmer emits structured arguments for natural language requests. Explicit commands and simple arithmetic can skip generation. The server validates proposals, bounds arithmetic and restricts Workshop to existing operations. Studio's global tool and MCP settings stay off.

An online proposal is held in process for up to five minutes, bound to revision, original message, Chat mode and a single-use token. Approval revalidates the edited query and web preference. discovery.py checks public addresses and HTTPS responses without redirects. A separate model call receives only topic, titles and excerpts. It can select a candidate by index and write a reason. The application supplies URLs. A successful tool turn carries structured toolResult metadata and is marked outside and nonlearnable. The v4 reader validates stored metadata before display. See the privacy guide for feedback scope and provider exposure.

## Response planning in 3.0

`psychology.py` decays the character’s bounded tone levels, combines present cues and applies temperament. `growth.py` resolves context and style. A clear request outranks a manual choice, which outranks an opt-in pattern. It can abstain or carry a style over one short, adjacent follow-up. `core.messages` fits the guidance to the prompt budget. `core.turn` updates tone and feedback only after eligible completed Chat. No additional inference server is required.

The original five tones and three styles remain readable by Freeform. Added tones live in `mood.undertones`. Additional styles, signals and opt-in live in `dialogue`. The latest response exposes a fixed set of labels and actions in Chat. `life.eligible` can defer an existing check-in. This logic cannot enable outreach, arm a device or schedule an external action.

## Process and data flow

```mermaid
flowchart TD
  L[Windows launcher] --> H[Local Python server]
  UI[Browser tabs] --> H
  H --> C[Conversation and memory]
  H --> V[Avatar planner]
  H --> R[Private room]
  C --> M[Local Glimmer adapter]
  V --> M
  R --> M
  C --> S[Protected profile]
  UI --> A[3D renderer]
  H --> W[Separate avatar store]
  UI --> D[Optional armed panel]
  D --> B[Device bridge]
  B --> E[Vendor endpoints]
```

The panel calls a separate authenticated route on the same server. All model generation shares the local inference path. Device commands and avatar persistence have independent ownership and concurrency rules.

| Code | Responsibility |
| --- | --- |
| `start.py`, `session.py` | Profile selection, migration, locks, loopback HTTP policy, authentication, event responses, cancellation, timers, recovery and diagnostic counters. |
| `private_studio.py`, `model.py` | Private Studio process and credentials, shared Studio verification, direct llama.cpp launch, streaming and process cleanup. |
| `index.html`, `client.js`, `style.css` | Tab state, drafts, command routing, state rendering, sync, settings, memory inspection and browser interaction. |
| `core.py`, `life.py` | State creation and validation, profile adjustment, turn transaction, context composition, direct statements, emotion, reflection and check-ins. |
| `recall.py`, `retrieval.py`, `encoder.py` | Direct questions and corrections, word scoring, CPU semantic indexing and inference. |
| `continuity.py`, `bond.py`, `provenance.py` | Excerpt eligibility, recaps, linking and source impact. |
| `growth.py`, `attunement.py`, `emotion.py` | Record eligibility, preference evidence and fading mood. |
| `initiative.py`, `pilot.py` | Weekly proposals, dismissal, rotation, user feedback and observation counters. |
| `vault.py` | Windows protection, password-based portable recovery, flushed temporary write and replacement. |
| `media.js`, `read_aloud.py`, `speech_cpu.py` | Local playback, microphone draft, Windows speech and optional offline transcription. |
| `atelier.py`, `avatar/studio.js` | Catalog, encrypted asset store, per-field policy, style planning, feedback, history and applying previews. |
| `avatar/view.js`, `avatar/design.js`, `tools/build-selene.cjs` | Loads embedded VRM geometry. The offline build tool generates the packaged starter. The viewer blends expression, voice, head and eye motion. |
| `tools/figure.mjs` | Refit the common body, clothing, joint transforms, inverse binds and boots once before surface refinement. The input has identity rest bases and metre units. Never run this on imports. |
| `tools/portrait-surface.mjs` | At build time, refines selected edges, remaps the ten coverage deltas, resamples skin weights, bakes visibility from 144 directions and reconstructs the 25 facial normal fields. Lossless index packing runs last. |
| `avatar/skin.js`, `avatar/eyes.js` | Extend the local standard shader for the packaged model. Fixed rest coordinates anchor skin texture. Animated corneal lighting uses eye transforms and actual eyelid weights. |
| `avatar/motion.js`, `avatar/hair.js` | After pose reset and before drawing, solve standing balance or walking support, advance gaze, apply the face, blend upright transitions and step the five long-hair chains. Project the loose overlay around the updated shoulders. A single additional mesh supplies layered strands. Remove it and release the atlas on detach. |
| `workshop_link.py` | Fixed six-tool interface to an optional local checkout. |
| `closeness.py`, `synth.js` | Session-only private generation and the original offline motion preview. |
| `control.js`, `handy_bridge.py`, `adaptive/host.*` | Private UI, device session and transport boundary, host for the upstream Adaptive runtime. |

## Lifecycle and request contract

1. `Start-Companion-2.5.cmd` delegates to `Start Private Studio.cmd`. Private Studio substitutes its adapter before entering `start.main()`. Direct mode flags and the shared launcher select the ordinary adapter. Separate and neutral modes choose a distinct data path before the model starts.
2. The process locks the profile, handles migration where applicable, validates existing state and connects to the local model. `start.build(model, path)` is the integration seam for tests. Always give it an explicit temporary path in test code.
3. The UI reads the session secret from the URL fragment and sends `X-Key`. The server checks host, origin and credential for POST, bounds input size and serves only selected static paths. Never print the private link in a test report.
4. `/api` takes an operation plus state revision. The client consumes newline-delimited JSON events. A missing or stale revision, a busy operation, a replayed message ID and an interrupted stream are distinct cases. Handle the final saved state or an error even if reply fragments have already arrived.
5. The central lock serializes ordinary state and inference work. A cancellation request can signal an active request without waiting for generation to finish. A stopped or failed turn should preserve the draft. Sync before repeating an uncertain send.
6. Ordinary mutations increment `rev` and save. Search, previews, private replies and style planning use separate response paths. The normal browser state omits saved private room preferences and limits history to 125 entries per mode. Full history can be paged separately. The disk store remains larger.
7. `ticker` checks every 30 seconds when background mode is enabled, skips a held lock and re-reads state. Idle work prioritizes eligible check-ins, then reflection, then proposals. It does not replay missed timer slots. Quit revokes device control, stops the worker, closes the owned backend and releases the lock.

## Memory and context

`core.turn` considers a local capability answer, grounded recall or a correction before asking the model. `core.messages` applies identity, mode, guidance and the current visible look if it fits. Recent complete turn pairs and selected older evidence share a conservative byte budget. A large model window does not put the entire archive in the prompt.

Search uses an in-memory SQLite FTS index with fallback word overlap, optional CPU similarity and source labels. Older eligible statements are rebuilt from active sources. Changes affecting eligibility must invalidate the appropriate caches. Hiding a source, pausing learning and removing a memory have different semantics. Test all of them against fresh context, direct queries and recap views.

The preview limits OpenBLAS and MKL to one thread for the CPU encoder. The process reuses one query embedding by exact digest. It retains numeric keyword scores and overlap counts for one ordered set of 201–50,000 document digests and its query terms. The excerpt parser keeps offsets and normalized hashes for up to 16,384 source texts. No new raw excerpts are cached. Eligibility, source evidence, identity, epoch, exclusions, suppression and ranking still come from the current records. Current text is sliced only when the original input digest matches. Clearing the in-memory index drops these entries along with the existing embedding backlog. None of these caches are serialized.

## Atelier preview on the development branch

The Windows launchers and application folder retain their 2.5 names. The sidebar identifies this variant. The shared conversation schema remains v4. All new runtime modules use relative, allowlisted URLs on the current server. The GLTF loader, original VRM, vendored renderer and device engine remain unchanged.

| Module | Responsibility |
| --- | --- |
| `avatar/tailor.js` | Switches fitted clothing with coverage masks, refits cuts, builds neck accessories and supports seated skirts. |
| `avatar/portrait.js` | Exposes measurements for the common weighted deformation path in form.js. |
| `avatar/form.js` | Captures rest joints, materials and bind transforms. Applies bounded changes to the underlying imported mesh and compensates for joint motion. |
| `avatar/panels.js` | Checks geometry, samples the rest envelope, triangulates, subdivides, skins and replaces freehand panels. Adjusts the lap in the seated pose. |
| `avatar/workbench.js` | Edits panel corners on a chart, validates drafts, fits pieces and imports or exports pattern data. |
| `avatar/inspiration.js` | Reduces a selected texture or flat lay to a small palette, texture estimate and optional outline. Discards the source bitmap. |
| `avatar/design.js` | Exposes eligible controls, skips ambiguous materials, maps export shapes and draws repeating textile patterns. |
| `avatar/studio.js` | Owns field permissions, garment eligibility, reference review, model-scoped ratings, previous saves, visible fields and the Chat schedule. |
| `atelier.py` | Filters active preference vocabulary, validates sparse choices and drawings and constructs descriptive appearance context. |
| `avatar/view.js` | Restores transforms every frame, applies pose corrections, frames the current head height and avoids repeated rendering while paused. |

### Freeform surfaces

`view.parse` normalizes the facing direction and scale and calls `capture` before posing the arms. For a skinned vertex, the adapter weights the bind transforms, maps the original vertex into stage coordinates, evaluates the anatomical displacement and subtracts the contribution of moving joints. It maps the residual back into the primitive. Rigid parts use their nearest humanoid ancestor. Attribute copies are created on demand. Neutral edits restore original attributes. Animation uses the joint offsets and preserves the existing expression bindings. The face regions use eye and head landmarks with per-model correction offsets. Dedicated materials take precedence over optional regional estimates.

A panel is `[surface, dye, pleats, [[u, v, lift], …]]`. The [avatar guide](../Companion-2.5/AVATAR.md) defines coordinates and budgets. Surface choices derive from available joints. Each polygon wraps a body or a limb. A pair of sleeves or trouser legs shares one mirrored definition. The renderer builds new skinned triangles in the normalized rest frame, samples clearance against the export and binds them to the existing skeleton. A draft must build successfully before it replaces the last fitted meshes. Panel textures, geometry, skeletons and materials are released on replacement or unload. Vertical and angular clearance samples cannot guarantee collision-free motion.

### Styling transaction

1. The browser offers Free fields to automatic planning, adding Preview fields to a manual request. Fixed values can be read in the prior look. An automatic request excludes named intimate cuts unless allowed. Freehand drawing requires its own automatic permission. Arbitrary freehand outlines do not have a category classifier. Full-model swaps still require a separate confirmation. No timer or service is installed.
2. The server rechecks current, active and permitted notes for each opted-in request. It extracts a small vocabulary from explicit taste statements. The model receives no raw note text, image data or private-room context. Ratings, reference samples and style history are separate inputs. A private reply may see only the current descriptive appearance.
3. In the sparse protocol `required` contains narrowed choices excluding their current value. Only offered keys are returned. A four-digit contour specifies bounded extra fullness at four positions. Sixteen lowercase hex digits encode eight rows of eight binary stitches. Both require an offered key and the drawing flag. The `panels` exception accepts bounded numeric arrays with validated surface and color tokens. Fresh drafting omits the previous pattern and named cut choices. It compares perimeter edges against the previous drawing independently of color, winding, layer order and pleats. A revision can retain the existing shape. Both the planner and browser check for invalid outlines. No generated code or asset URL executes. The legacy complete-choice protocol remains available.
4. The browser checks the pending model, baseline, permissions, selected mode, draft, visibility and decision values again. Inapplicable cut fields stay unchanged. A model can keep its look and choose a 3–12 reply interval in the optional evolving mode. The previous saved look is retained separately from transient undo.
5. The new `panels` field is a canonical JSON string on a look. Missing values default to `[]`. Only valid drawings on looks can extend the original 160,000-byte closet budget. The total is capped at 540,000 bytes. The closet retains per-model `creative`, `samples`, `mappings` and `previous` dictionaries alongside `looks`, `history`, `favorites`, `taste` and `rules`. Missing fields receive defaults. A stale save stops further writes until reload. The main reset and portable backup do not include this folder. Keep versions in separate parents when comparing builds.

## Original appearance pipeline

- `avatar/studio.js` derives choices from the loaded rig and materials. It excludes fixed fields and excludes preview-only fields during automatic styling. It sends a bounded catalog and preference summary to `style_plan`.
- `atelier.plan` constrains the response to supplied options and a short rationale. It retries invalid structure once. The browser verifies options before applying. The model receives no executable asset path or rendering API.
- `atelier.description` filters appearance fields. The transient `_visual` value is removed in a `finally` block before a main profile save. A private reply can read the current description. Private dialogue cannot feed the style scheduler.
- `/wardrobe` uses an independent lock and revision. Settings live in `Avatar/looks.dat`. Imported bytes use a content-derived ID and protected storage. Validate self-contained files, reject linked resources, test missing shapes and verify a rejected import retains a usable previous look.
- Three.js r169 and adjusted local add-on imports are bundled. The custom VRM adapter uses common humanoid bones, expression bindings and compatible shape keys. It does not implement every VRM extension. The generator is developer tooling. Running it writes the bundled model file, so inspect the output before changing the manifest.

## Private and device boundaries

`closeness.private` requires an adult session and bounded room history. Live execution is a separate route. The browser and server validate the ownership ticket around generation. The gateway limits destinations and methods, tracks outstanding work and can revoke a lease while generation is busy. Manual control must stay independent of AI control. A lost response can mean a command was delivered. Stop failures must remain visible to the user.

Treat the five upstream engine files as a pinned dependency. Keep integration changes in the host and bridge where possible. Distinguish root `synth.js` from `adaptive/synth.js`. Each has a separate role. [Device guide](../Companion-2.5/BEHAVIOR.md) describes supported transports and failure handling.
