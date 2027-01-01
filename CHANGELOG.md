# Release history

## Selene VIII • native GNM activewear

- Added optional native GNM Body geometry to angled photo fits with the existing matching full head. Setup builds a local population pack. A missing pack retains the compatible proportion transfer.
- Added independent finger motion, forearm twist, shoulder elevation, seated palm alignment and four-weight cloth tracking. Short sleeves now have their own fitted simulation from hem to shoulder.
- Saved Selene, existing profiles, wardrobe patterns and ordinary Chat keep their prior paths.

## Selene VIII • body fitting and captured motion

- Added a separate activewear avatar from standing photos, optional static GLB measurements, GNM Body v4 shape estimation, clothing allowances and reversible proportion adjustments. Existing full head files remain usable with their matching crops.
- Revised the connected studio mesh, hands, hair, skin, eyes, tissue and knit surface. Added an optional fuller shape, smooth pose changes and a captured walk with foot contact. See [asset terms](Companion-2.5/AVATAR-SOURCES.md).
- Added a sewn top and optional overlay, swept contact measurements, WebGPU cloth worker and a matched comparison tool. The Windows download keeps the existing app folder, launcher, Chat dependency boundary and profile format.

## Selene VIII • continuous contact and independent drape

The studio now checks for collisions during cloth substeps, including folds in the pleats and contact with moving fingers. An optional neckline drapes over the fitted layer and chest bow. The neckline is session-only. Existing patterns and user profiles keep their format. The local tissue solver now recomputes nonlinear stress on every iteration. The [rendering guide](docs/SELENE-RENDERING.md) explains the geometry covered, test results and remaining limitations.

## Selene VIII • neural cloth and volumetric tissue

The Atelier studio example runs the NeDO garment optimizer on compatible WebGPU adapters alongside the existing constraints. Two reduced tetrahedral solids replace the spring response. Torso contact and tension feed back into the motion. New controls select the compute budget and measure active playback. The [technical guide](docs/SELENE-RENDERING.md) records the checkpoint, tested cases, hardware limits and known differences from the research demo.

## Selene Atelier • cloth and portrait matching

Added a browser cloth solver, simulated fitted panels, moving skirt pleats and satin tails. Studio size now changes the silhouette across multiple axes. Width, vertical position, fullness and spacing can be adjusted independently. Compatible full-length silhouettes can suggest a starting fit. The studio samples portrait color and contrast for body shading and procedural freckles.

## Selene Atelier • adjustable studio body

Added a persistent size slider, a motion switch and a reset in the studio example. Body movement responds to acceleration, posture and garment support. Fitted materials and chest ribbons follow the same size and motion changes.

## Selene VIII • studio proportions

Increased forward bust projection by about 32 mm on the shared studio figure. The fitted layers use the underlying rib cage for pattern placement. Existing patterns, personal captures and imported rigs require no migration.

## Selene VIII • body and Atelier

A shared studio mesh joins shoulders, hands, wrists and legs. Reach uses a corrective shape. Sportswear and fitted patterns share one rig. Added local cut inference, configurable construction, fit reporting, rated examples, manual and opt-in Chat design, and geometry and browser coverage.

## Selene VIII • Lace studio

The animated studio example now accepts cropped outfit views for a fitted lace teddy and stockings. Includes a three-view teal preset, local pattern editing and exchange, pose-specific hip drape, reversible preview, collision checks and a browser regression case. Existing wardrobes and profiles require no conversion.

## Selene VIII • full local reconstruction

- Baked the studio head with Google GNM v4, GLR Large, GMR, two cameras and the full same-person optimizer. Added an optional isolated Python workflow for new photo pairs.
- Verified fit imports against both close-ups. Retained the quick fit and kept the previous scene on failed imports.
- Reworked lashes, corneal shading, inner-mouth clearance, helix visibility, scalp density, fiber flow, the nape and the collar transition.

## Selene VII • anatomical photo reconstruction

- Fitted a shared head shape across the portrait, front face crop and optional left profile. Replaced the ring head on supported scans. Kept the simpler two-view fallback, wardrobe editor and Chat.
- Added anatomical lid and mouth deformation, separate refracting eyes, a scalp surface and a stitched neck. Included head licenses in the build and fitted GLB.
- Show the portrait residual in pixels. Retain a working animation during a failed replacement within one photo set. Clearing the set releases it.
- See [technical notes and open issues](docs/ANATOMY.md). This development build keeps the Companion 3.1 application version.

## Selene VI • side profile

- Separated the upper bun from the head and registered the forehead, nose, jaw and nape to the current views. Live and exported reconstructions now share the fitted head surface.
- Added checks for unsupported profile contours and a depth estimate for missing or rejected close-ups. The first upload clears the example photos by default. You can opt in to keeping example views.
- Used confident toe and heel landmarks to restore missing shoe length in a side mask.

## Selene VI • animated reconstruction

- Added a session-only 52-joint rig for the measured exterior, with fitted head and neck, articulated hands and facial expressions. The current animation, gaze and speech controls drive the reconstruction.
- Added a two-view skin material, moving eye highlights, eyelid coverage, tapered lashes and procedural hair fibers.
- Included five generated views of the fictional studio character and precomputed measurements for offline playback. New photos use the existing vision pack.
- Kept the static GLB export, editable wardrobe fit and imported avatars separate. Switching back to wardrobe releases the live scene.

## Selene V • multi-view reconstruction

- Added a close left-profile input and a local three-dimensional, photo-colored surface with orbit, zoom, Clay mode and binary glTF export.
- Added dense facial and body corrections to the animated Selene rig. Portrait color is transient. Saved looks and fit exports retain numeric settings.
- Added a synthetic reconstruction test, attribution and the GitHub source review. The existing vision pack remains compatible.

## Selene • photo fit

- Added offline front, side, back and close portrait inputs. Each view contributes only the features it can measure. A local vision worker produces up to 21 continuous adjustments.
- Preview the changes, adjust their strength, switch to a fitted outfit, undo or transfer a numeric fit preset. The installed app respects Fixed controls. Imported characters keep the existing editor.
- Added an optional vision pack, separate from the Windows installer ZIP, and included its notices. The fit requires a current browser with WebAssembly SIMD, workers and WebGL 2. Existing Chat and manual avatar editing work without the vision worker.

## Selene III • figure and movement

- Refit the jaw, shoulders, waist, hips, legs and boots. Existing outfit identifiers and imported character geometry are preserved.
- Added moving shoulder contacts for Waves, cloth sheen, softened cheek color and extra hair at the part.
- Added velocity-aware attention, an alternating gait, smooth upright fit transitions and display-aware scheduling. Sitting switches immediately. Native frame rates still need testing.
- See the [source review](docs/AVATAR-RESEARCH.md) and [test guide](docs/TESTING.md).

## Selene • portrait and motion update

- Refined face and shoulder geometry while keeping ten garment masks, existing shape controls and 25 expression targets. Baked expression normals, local occlusion and lip and nail masks.
- Added Close-up, directional shadows, skin shading and independent eye reflections. Eye colors preserve the whites.
- Added a long-hair overlay and five moving chains. Coordinated breathing, weight shifts, shoulder and hand movement, gaze and blinks.
- Use a fresh installation folder. Hair intersections and seated hand contact remain possible. Verify performance on the target Windows GPU.

## Selene • development preview

- Retired the primitive starter in favor of a skinned adult VRM with detailed skin, facial blendshapes, separate hair and fitted clothing. Reused the original wardrobe slot. Some older catalog options are approximations or inactive. See the avatar guide before saving a converted look.
- Kept authored material factors and added rig-aware framing, nine automatic reactions, gaze, speech-driven vowels and procedural jewelry.
- Distinguished invitations, withdrawal and changes of subject in English tone cues. Chat approvals and device ownership remain unchanged.
- Requires a new installation folder. Native Windows performance and natural voice quality are unverified.


This history describes tested milestones. The GitHub repository starts with the 2.5 distribution. Historical installers and personal data are excluded.

## 3.1 preview · dev/evolving-atelier

- Added Chat requests for search, personal recommendations, arithmetic and optional Workshop operations.
- Added editable single-use search approval, a web opt-out, clickable source cards, recent topic feedback and direct link checks.
- Added isolated live, browser and rollback tests. Retained the 3.0 download, profile format and private launcher.

## 3.0 preview · dev/evolving-atelier

- Blend multiple reactions, recover over time and respond to mixed feelings and misunderstandings.
- Add feedback and optional automatic preferences for six situations. Explicit requests take precedence. Quiet support can postpone an already enabled check-in.
- Preserve v4 profiles, the existing launcher and the previous Freeform package. Include rollback and live conversation test scripts in the source tree.

## Windows audit · dev/evolving-atelier

- Quiet hours block background model calls before they start. Studio connection, status and streaming share the same model and context checks.
- A failed wardrobe save suspends automatic styling. Confirmed discard clears raw pattern edits. Undo, previous saves and saved looks ask before replacing an unfinished drawing.
- Fresh design requests reject copies with extra points along a straight edge. Fitted geometry retains the original lift controls.

## Native Windows verification · dev/evolving-atelier

- Check this PC now follows Edge across a launcher restart and releases the disposable browser tree on exit. Studio retries cleanup while workers release their files. The checker reports a failure if its temporary Studio home remains.
- New styling explanations replace conflicting direct eye-color claims with the effective setting when known. Existing saves, permissions and the v4 conversation format are unchanged.
- Added live Chat coverage for autonomous styling, a local VRM deformation test and Windows process tests. The compatibility report check waits for the browser's toggle event.

## Freeform verification update · dev/evolving-atelier

- Fixed false style requests in ordinary conversation, an unintended fallback when drawing was locked, and lost pattern edits while a request was pending or a model was changed.
- Restored editor button states after Chat. A stale tab keeps its conflict warning and the app waits for a successful save before confirming a manual save.
- Added **Check this PC.cmd** to the extracted Windows package, a two-tab regression case, a garment stress case and a local report. This changes no conversation schema or device behavior.

## Freeform preview · dev/evolving-atelier

- Added blank polygon drafting for Glimmer and a manual editor with panel layering, per-corner lift, mirrored limbs, independent fabric and colors, transferable JSON and pose checks. A fresh request requires new outlines and retries a truncated drawing once.
- Added rest-mesh body and face edits to VRM 0.x and 1.0 imports, facial alignment, optional regional coloring and bone-axis-aware posing. The protected source model remains unchanged.
- Retained the earlier installer, source model, catalog, privacy controls and standalone launcher. Use a separate destination for the new preview.

## Atelier preview · dev/evolving-atelier

- Added fitted dresses, separates, lounge clothing, underwear and lingerie on Mira. The planner can draft custom contours and repeat patterns, choose detailed proportions and reference a locally analyzed fabric or approved outline.
- Added per-model opt-ins, reversible face and body automation, a model-selected Chat interval and an earlier saved look. Style choices use eligible preferences independently of direct ratings and recurring choices.
- Added compatibility reports, explicit material controls and more prepared import shapes. Fixed early GGUF validation and compatibility with the compiled tokenizer interface.
- Reduced repeated CPU work in long conversations by reusing numeric search results, query embeddings and excerpt offsets with current-source checks.
- Preserved standalone operation, profile schema, previous package, original avatar, renderer dependency and simulated-device boundaries. See [testing](docs/TESTING.md) for limitations.

## 2.5 · December 29, 2026

- Added distinct Glimmer styling history and user feedback, favorite looks, per-field change permissions, appearance prompts, optional initiative and visible outfit context.
- Verified Glimmer descriptions and constrained outfit changes in private Studio. Checked the device simulator with the avatar enabled.
- Added texture reduction and fallback checks for graphics context loss. Reduced repeated history lookup work.
- The GitHub distribution adds a model path selector, a setup diagnostic, checks independent of Workshop, portable browser test scripts, a reviewed release builder and developer documentation. The Companion runtime retains the installed 2.5 code.

## 2.1 through 2.4

| Milestone | Delivery |
| --- | --- |
| 2.4 | Body and face adjustments, named shapes, fit poses, joint coverage, drape and clipping fixes |
| 2.3 | Local fabric designs, motif placement, borders, preview and PNG export |
| 2.2 | Three prepared outfits, hairstyle and accessory variants, colors and outfit previews |
| 2.1 | Local VRM viewer, new starter character, expression and voice hooks, animation and portrait fallback |

## 1.1 through 2.0 RC2

Added session reliability, source controls, longer-term context and journal improvements, user feedback, richer character editing, separate adult conversation, voice and media features, the pilot tracker and optional Handy Adaptive integration. RC2 introduced the embedded live control path alongside the offline preview. Device behavior was tested with a simulator.

## Earlier milestones through 1.0

Built standalone inference, separate Chat and Scene contexts, local storage, editable notes, retrieval and recaps, linked relationship events, reversible adaptation, proposed weekly goals, check-ins, positive callbacks, backups and correction handling. [Full feature history](Companion-2.5/README.md) covers the original workflows.
