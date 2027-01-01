# Testing and release guide

## Body, motion and contact checks

Use Node 22.15+ with Playwright and Chromium. The browser harness uses a generated profile. Do not use personal photos or a running account. Run from the development root. The original tests below still apply.

```sh
node tests/gnm-body.mjs
node tests/native-body.mjs
node tests/posed.mjs
node tests/mesh-fit.mjs
node tests/personal.mjs
node tests/envelope.mjs
node tests/gait.mjs
node tests/transition.mjs
node tests/ground.mjs
node tests/walk-contact.mjs
node tests/shadow.mjs
node tests/junction.mjs
node tests/forearm.mjs
node tests/hands.mjs
node tests/activewear.mjs
node tests/knit.mjs
node tests/normals.mjs
node tests/contact.mjs
node tests/dense.mjs
node tests/contact-zones.mjs
node tests/lap.mjs
node tests/sewn.mjs
node tests/sewn-motion.mjs
node tests/solid-rich.mjs
node tests/packets.mjs
node tools/compare.mjs ../Review --capture --relaxed
```

The last command uses the exact Git objects at 9dc6682. Remove `--relaxed` to hold the shape controls at their defaults. The standalone comparison uses CPU cloth. Inspect the adapter before attributing performance to hardware. The exact eye readback regression uses single-sample WebGL on Windows because repeated identical D3D11 multisampled draws varied at the eyelash edges on both revisions. The installed renderer keeps antialiasing. The profile pixel fixture accepts ImageMagick or a Pillow interpreter selected via PYTHON.

For the optional full GNM Body check, first prepare the isolated [full head environment](FULL-GNM.md). Use that Python 3.12 interpreter for `python -I -B tools/gnm_body.py --download --pack`. It verifies the downloaded weight hash and checks three synthetic identities against the full model. Subsequent runs omit `--download`. Only maintainers regenerating the statistics should add `--bake`. Keep the weight cache and any private audit arrays outside the checkout.

The native test uses the cached pack, or takes its path as the first argument. Without a pack it reports a skip after the format check. Use an explicit path in qualification runs to require the geometry checks. It verifies checksum rejection, full-head seam topology, every finger joint, shoulder stretch and upper-arm width, repeatable poses, seated gaps by ray intersection, all five activewear sheets and saved-figure isolation. Three generated fits on Windows measured 2.20–3.29 mm nearest vertical hand clearance on the seated thigh samples. These gaps do not bound collision during an entire transition.

Set `SELENE_TEST_NATIVE=1` with a prepared GNM cache to exercise the optional mesh switch and return to the transfer in Chromium. The photo test always simulates absent and corrupt packs. Inspect the seated fingers, oblique walking hip seam, raised shoulders and sleeve binding from both sides.

To reproduce the native activewear matrix, run `python -I -B tests/qualify.py . --native --states unloaded loaded --modes 4,10,30 --seconds 6 --runs 3` with the optional pack and the configured Windows Studio environment. The harness checks the adapter, fitted vertex count, full head and nonzero neural work. Only the current tree supports this option. The original benchmark below keeps the pleated outfit for comparisons with 9dc6682.

Run the Windows fixture browser suite with `python -I -B tests/browser/run.py all` in the Companion Python environment. For live GPU measurements use `python -I -B tests/qualify.py ../reference . --states unloaded loaded generating --modes 4,10,30 --seconds 8 --runs 3` on a machine with a separate 9dc6682 reference checkout, NVIDIA tools and the configured local Studio weights. This creates a temporary private Studio session and generates synthetic text. Do not run competing captures, bypass the VRAM check or terminate other applications. Review the revision, adapter, fallback flag, sampled memory and stream counts in the JSON lines. Use [the hardware table](SELENE-RENDERING.md) for interpretation.

## Neural cloth and volumetric tissue

Use a clean development checkout with Node 22.15 or newer, Playwright, Chromium and a Python environment containing NumPy and SciPy. Use the browser harness's GLIMMER_TEST_CHROMIUM variable to select an installed Chromium if needed. PYTHON can select a particular Python executable. The application and the tests use different environments.

```sh
node tests/sweep.mjs
node tests/couture.mjs --stress
node tests/couture.mjs --drape --limits --sizes
node tests/couture.mjs --drape --shell
node tests/couture.mjs --drape --shell --gpu
node tests/couture.mjs --drape --stride --reference
node tests/tissue.mjs
node tests/feedback.mjs
node tests/bust.mjs
node tests/cloth.mjs
node tests/solver.mjs
node tests/couture.mjs --shell --gpu
node tests/couture.mjs --shell --reference --iterations=10
node tests/couture.mjs --shell --reference --iterations=30
node tests/couture.mjs --stride --reference
node tests/couture.mjs --shell
node tests/couture.mjs --limits --sizes
node tests/living.mjs
node tests/full_gnm.mjs
```

- Tissue checks matrix symmetry and positive pivots, 24 extreme shapes, contact direction, inertial stability, repeated time, stale jobs, invalid output and pause. The separate bust test exercises support, settling and 15–120 Hz sampling.
- Sweep checks constructed pass-throughs with two clear endpoints, collapsed and coplanar cases, inverse-mass response, pinned particles, moving guides, a refitted spatial tree, the finite-strain energy derivative and rest tangent. The independent cloth check moves the interior guide targets of a suspended swatch by 120 mm and checks both free sag and identical final positions. The seeded set has 1,024 moving vertex–face and 1,024 moving edge–edge contacts. Check both missed contacts and the count of conservative exits.
- Stress changes pose every twelve frames and alternates 15, 120, 30 and 60 Hz. It crosses five combinations of body shape and strap spacing with five poses. Check frames 0, 5 and 11 of each segment against the body and the neckline against the bows and its own nonincident triangles. Require finite strain, independent movement and exercised contact. This tests reset handling at a pose cut. It does not interpolate the missing trajectory.
- The optional `--drape` uses all 6,723 particles on the teal benchmark and adds the neckline to the triangle tests. Omitting the flag keeps the original 6,242. In the browser, verify ten → eleven → ten pieces, turn the overlay back on, save a rating and reload. The setting must clear while ratings and shape persist. To investigate a failure, keep size, strap, pose, timestamp and printed triangle identifiers, then repeat with the same solver and clock.
- Solver compares the packed WGSL network with an independent NumPy/SciPy calculation. It tests partial tiles, multiple reduction groups, pins, contact bounds and all three iteration counts. The smaller fixed fixture comes from untransposed source weights. Both GPU tests require an actual WebGPU implementation. On Linux the harness explicitly permits SwiftShader for correctness testing. Timings there cannot predict a hardware result.
- The GPU shell test waits for the network on sampled frames and checks that corrections reach each pose. The two higher budgets use the same shell test with the CPU reference. The stride check uses the CPU reference to inspect loose pieces during continuous motion and live refits. With the overlay enabled it also compares the neckline with the trims and checks for self-intersections. In the shell test, seamMM is the greatest distance of a sewn point to its nearest foundation vertex. Investigate readings approaching the 8 mm failure limit even if there are no crossings. The ordinary shell and 435-case sweeps exercise the fallback. See [scope and counts](SELENE-RENDERING.md#verification-and-interpretation).
- Run the isolated browser cases **sewing** and **photofit** below. Sewing also tests the budget control, 10-second measurement and return to ordinary controls. For real hardware, measure an isolated single scene with the model idle and loaded.

## Cloth, shape and skin

- Run `node tests/cloth.mjs` for anchored cloth, collision planes, elasticity, gravity, frame rates, reset, silhouette inference, field orientation and synthetic portrait sampling.
- Run `node tests/couture.mjs --shell` for a separate fitted panel check. It reconstructs the filtered displacement texture and applies the current skeleton. It tests each drawn outer triangle against the body, even through pattern cutouts, and checks loose accessories against the displaced shell. It covers five stances at neutral and two combined shape extremes. In the seated hinge the lining carries the pattern without a second surface.
- Run the 435-sample sweep below for loose pieces against the body. The two suites cover different combinations. Both are discrete geometric tests. Review the actual rendered neckline, seat and motion separately. Include the browser cases `sewing` and `photofit` with a simulated account.

## Studio motion and clearance

Run `node tests/bust.mjs` for a synthetic acceleration trace at 15, 30, 60 and 120 Hz, relative garment support, stability, gravity and resets. Run `node tests/couture.mjs --limits --sizes` for 435 sampled fits across three sizes, five panel variants and 29 pose times. The suite checks the shared mesh and intersections between its triangles and the skinned accessories. The test is discrete. It cannot rule out contact between samples, coplanar overlap, containment, or fabric self-contact. Run the browser case `sewing` to exercise resizing, reset, preference persistence, outfit replacement and separation from prompts. In the viewer, inspect the upper attachment at both size limits, then switch between walking, reaching and sitting while watching the profile.

## Studio body and Glimmer decisions

Run the collision suite below. It also checks exactly one connected component, consistent edge winding, a single open collar with 320 edges, blended wrist and arm weights, stable geometry after changes, rejection of invalid plans, preference ranking and normalization of all 8,640 input combinations. This is a rule check, not a render of each combination. Use the browser cases `photofit` and `sewing` in isolation. The former covers manual design, adjustment and deletion. The latter exercises saved examples, opt-in after reload, pins, invitation handling and Chat with a simulated model. Both use temporary accounts. For live validation repeat the AVATAR.md example on Windows, examine all five poses and reload after rating a corrected design. Record model, quantization, context, rejected outputs, latency and peak GPU use.

## Selene VIII • lace fitting

Run `node tests/couture.mjs --limits` (preset and four length and flare extremes), `node tests/living.mjs`, `node tests/full_gnm.mjs`, `node tests/reference.mjs` and the browser case `photofit` as below. The collision check samples ten standing times, sixteen phases of one stride, sitting, leaning and reaching. It bins posed flounce and ribbon triangles in 20 mm cells and tests edge crossings in both directions against the fitted figure and hands. The tight regions share a surface by design. This test cannot detect all coplanar contact, containment, in-between frames or fabric self-contact. Inspect shader boundaries, seams, the back opening and underarm edges in the viewer.

The browser case uses a synthetic purple sample, verifies switching between the fitted and original outfit, rejects malformed JSON, reloads the saved pattern and checks Chat isolation. For the optional product comparison, use views 1, 2 and 3 in the front, back and second angle slots respectively. At the original 533 × 800 crops the local result should match the teal preset. Compression or changed crops can alter the estimates. Keep retail images and diagnostic screenshots outside the repository. No native Windows or hardware inference results are implied.

## Selene VIII • full head fit

Run `node tests/full_gnm.mjs` plus the suites below. It checks dimensions, camera residuals, active points, malformed input, 27 expression combinations, the inner-mouth correction, finite moving lashes, scalp data, collar connectivity and disposal. The older ear sensitivity checks explicitly exercise Quick GNM. The browser photo test covers private pair export, exact RGBA digests, mismatched and stale imports, successful replacement, optional vision pack and Chat. The missing-pack request deliberately returns 404.

Follow [the reproduction steps](FULL-GNM.md) for the optional CPU path. On the Linux test host, the 2,000-step large-detector solve took 302 seconds from the original sheet. The browser-exported pair took 311 seconds with other work running. The second result matched every value in the baked head. The two-input run used 715 and 729 active points. Setup verification also checked both detector sizes. These times describe this test host only.

Compare 7bfca49 and this revision with identical orthographic cameras at 0°, ±45°, ±90°, ±135°, 180°, plus raised and lowered oblique views. In clay mode hide the knot, cap, fibers, lashes and wet lines. Inspect full smiles at multiple angles. Check the interior of the lower lip, eyelid closure, back of each ear and neck behind the collar. Native Windows setup, real voice, extra photographs, identity accuracy on held-out views and simultaneous Glimmer inference need separate qualification.

With the optional fitter interpreter run `python -I -B tests/gnm_io.py` to verify vertex mapping, byte counts, camera padding, missing files, nonfinite values and rejected residual inputs. For the Windows target, a pip dry run resolved all pinned packages using CPython 3.12 and win_amd64 wheels. Native execution still needs verification. The final package check corrupts the VRM, portable template, solved studio head, import module and bridge in a disposable directory and requires rejection.

A third full solve used GLR Small, the studio portrait cropped to 400 × 500 and resized to 320 × 400, the unchanged close profile and a 640 × 720 synthetic 45° view from VII as an extra constraint. It finished in 319 seconds with 707, 729 and 726 active points and median residuals of 0.487, 0.663 and 0.959 px. The browser accepted the three-camera result with the exact altered pair. That synthetic view checks the optional input workflow. It is not independent evidence of likeness and was excluded from the shipped studio fit. The original two-camera result is used in the comparisons.

The final Linux run passed 17 JavaScript suites, seven simulated application entry points, seven installer cases and three fitter format tests. The offline interactive comparison passed desktop and narrow viewport tests. The Windows package includes the model map and optional setup scripts. No personal images or model checkpoints are included. The following record covers the previous build.

## Selene VII • anatomical reconstruction

Run these from the repository root using a disposable profile. For the browser test install Playwright and Chromium and place the verified optional pack in the source tree. See [the head implementation](ANATOMY.md) for regeneration and limitations.

```sh
node tests/anatomy.mjs
node tests/profile.mjs
node tests/living.mjs
node tests/reconstruction.mjs
python -I -B tests/isolated.py tests/browser/run.py photofit
python -I -B tools/release.py --check --simulate-account
```

For the optional real-pixel test run `node tests/profile_pixels.mjs` with ImageMagick available as `convert` on Linux or `magick` on Windows. This tool only decodes the bundled studio crops for the test.

The anatomy suite checks finite data, landmark registration, independent focal estimates, crop and scale invariance, inconsistent face rejection, lid closure, dental and tongue motion, optical components, collar edges and GLB attribution. It holds the mask fixed and alters a synthetic patch at the visible ear. The change must move that ear by 1–8 mm at model scale and leave the far side and upper head within 0.001 mm. This is a sensitivity check. It does not validate the predicted ear location.

### Evaluation record • 31 December 2026

- Environment used Linux x86-64, Node 24.24.0, Python 3.12, headless Chromium and SwiftShader. Fifteen JavaScript suites passed, including the tests above and rig, photo_fit, surface, selene_motion, figure_motion, hair, eyes, view_fidelity, freeform, fit_stress and reference. The isolated release, life, roadmap, check, Handy, avatar and style entry points passed. The device path used simulated state.
- The browser case exercises the local worker on renders of the bundled wardrobe rig, portrait-only fitting, pin preservation, explicit pack selection after a deliberate missing-pack response, offline studio activation, malformed image handling, walk, Chat docking, return to the wardrobe and absence of photo payloads in requests. The extended case reanalyzes the studio pixels with a cropped 320 × 400 portrait and removes the profile. Keep rendering workloads separate during timing tests. A loaded run timed out on the preview. The fixture now waits for three animation frames before capturing the test subject and checks the returned status.
- Reanalysis during live playback also hit the 80 s worker deadline on software WebGL. Holding the last frame for detection let the five-image replacement complete under that same deadline. The full local detector returned a 1.2 px portrait median on the reduced input. Reanalyzing four images with the profile removed exercised the depth estimate. User pause state remains separate.
- The pixel comparison kept the original mask and changed the actual profile crop to luminance. Of 14,758 indexed anatomical vertices before animation, 802 moved by over 0.001 mm in nominal model units, with 527 in the ear group and zero across the far side. The largest change was 6.37 mm. Removing the profile completely moved 14,650. The visible ear estimate reached its cap. This demonstrates local sensitivity to color and strong contour dependence, with considerable uncertainty about the true ear position. This test counts a different topology from Selene VI.
- The revised package uses XZ for the wardrobe VRM within a standard ZIP. The release smoke test verifies byte equality after installation, corrupt, truncated, trailing and conflicting packed data, changed head data and preservation of existing profiles.
- On the bundled five-view sheet the portrait median and 90th percentile were 1.57 and 3.72 px at 424 × 518. For the 512 × 512 standing face crop they were 0.90 and 2.35 px. These summarize 33 fitted nose, eye and outer-mouth anchors per view. They are in-sample residuals. Focal estimates, absolute depth, anatomy and likeness need independent validation. The profile residual uses its own normalized units.
- Compared the live scene to 20862f6 using the same source, orthographic camera, scale, lights and background at 0°, ±45°, ±90° and 180°. For neutral geometry use the same matte material on both scenes and hide scalp, knot, fibers, tear lines and lashes. For the normal surface retain each build's own shaders. Inspect the face, eyes, full body, closed lids, smile and jaw. The original frontal and lateral crops differ in lighting and framing from the WebGL camera. The 10 s, 24 fps clip drives the existing presence controller with scripted motion, camera orbit and a synthetic speech envelope. It has no audio track.
- Previous horizontal banding is greatly reduced. Remaining issues include a hard hairline, occasional eye or lash contact errors, smooth ear detail, a color transition at the collar and baked lighting. No independent three-quarter photographs or real identity validation were available. Native Windows, DPAPI, live Glimmer, recorded speech and co-resident RTX 4070 Ti performance remain untested.

## Selene VI motion

Run `node tests/living.mjs` from the project root. It checks the bundled masks, rig weights, triangle indices, named components, eyelids, finger travel, mouth controls, finite joint transforms, pose reset and disposal. Its canvas stub does not validate visual fidelity. The browser `photofit` case uses the actual renderer. It checks the built-in example, missing pack, pose changes, return to the editable model, Chat handoff and absence of photo payloads in writes.

Run `node tests/profile.mjs` for head depth, mirrored and missing views, extreme aspect ratios, changed hair and facial scale, isolated mask noise, margin and resolution invariance, both side cameras, repeat fits, shoe length and exported geometry. The browser photo test checks that uploading to a demo discards its other views. Also exercise **Clear photos** between personal sets, inspect the profile status, and try replacing just the profile. A rejected profile must be excluded from texture sampling.

For visual checks, observe the neutral front, a smile, a blink, the hem at the neck, hands and both three-quarter views. Watch for light leaking at the hairline or doubled features near the ears. Confirm a speaking turn drives the jaw with actual audio on the target PC. A Linux simulated account, software WebGL and generated references do not establish Windows GPU performance or real-person accuracy.

## Selene V reconstruction

Run `node tests/reconstruction.mjs` with the other photo tests. It checks a known synthetic section, independent depth changes, pose rejection, 468-point topology, relief, malformed settings, protected fields, imported rigs, garment fitting and a binary glTF round trip. Use front, side, back and a matching pair of close portraits in the browser. Compare the result with a left profile, without it and with a wrong-facing reference. Rotate in Clay mode. Clear the photos, check that the projection disappears, and confirm that a saved look restores the shape without face pixels. Inspect the GLB in a separate viewer. [Scope, source review and limitations](PHOTO-RECONSTRUCTION.md).

## Selene photo fitting

Run `node tests/photo_fit.mjs` and `python -I -B tests/browser/run.py photofit` on Windows. On Linux use the simulated account wrapper below and a compatible Chromium. The browser case captures the local starter wearing a fitted outfit, analyzes it through the real worker, checks a pinned waist and verifies save, reload and prompt isolation. It also simulates an installation without the optional module, selects the pack manually and runs a portrait-only fit. Synthetic references do not establish accuracy on human photographs.

Manually check the same person's clothed front, profile, rear and close portrait in even lighting. Repeat with a rotated, cropped and unreadable view. Check cancellation, review, strength, Fixed settings, exported fits and a switch to an imported VRM. No personal photos belong in tests.

## Selene branch

For the third Selene pass use the following checks from the source checkout.

| Command | What it checks |
| --- | --- |
| `node tests/surface.mjs` | Reads GLB accessors independently. Checks masks, skin weights, triangle area, reconstructed normals on all facial shapes, full closure and winks. |
| `node tests/selene_motion.mjs` | Exercises 1,800 standing poses plus blink timing at 30, 60 and 120 Hz. Checks stance, gaze, camera turns, speech onset during a blink, mouth blending, manual overrides and pause. |
| `node tests/figure_motion.mjs` | Tests stance, fabric response, pose blending, gaze reversal, hair contacts and 1,080 walking samples. Simulates callbacks at 60, 90, 120, 144 and 165 Hz and checks fallback and recovery. |
| `node tests/hair.mjs` | Exercises spring reset, refit, switching, dye and resource disposal at three simulation rates. |
| `node tests/eyes.mjs` | Reads WebGL pixels in isolated Chromium. Checks five tints, unchanged whites, restored pigment, gaze, blink and import isolation. Requires Playwright. |

The Linux tests use software WebGL. They establish neither native Windows frame rates nor memory headroom with an active language model. The timing tests exercise the solver independently of display rate.

Run `node tests/view_fidelity.mjs`, `node tests/freeform.mjs`, `node tests/fit_stress.mjs` and `node tests/reference.mjs` in addition to the offline suites below. Check avatar, imports, evolution, freeform, conflicts and tools in the browser harness. The headless geometry suite stubs bitmap decoding. Chromium exercises actual textures. The evolution test now checks reuse and disposal of 25 skinned primitives through 36 refits and ten coverage masks. Synthetic vowel pairs test routing and easing. They cannot establish the quality of natural speech. Earlier acceptance results for different models and rigs below are historical.

On Windows verify the default portrait, turn through both profiles, check the five poses and switch each garment. Reopen a copy of an older look and verify policies, custom panels and persistence. Exercise both voice backends and an interrupted answer with a disposable account.


[Handoff](HANDOFF.md) · [Architecture](ARCHITECTURE.md) · [Known limits](ROADMAP.md)

Run PowerShell from the extracted repository root. The Windows installer ZIP includes the application tests. The full developer suite under `tests/` and release script under `tools/` are in the [source repository](https://github.com/RyuNinja00/Glimmer-Alive). Use synthetic data and a clean browser. Do not start the main installed launcher for tests.

## Offline and acceptance checks

```powershell
$py = "$env:USERPROFILE\.unsloth\studio\unsloth_studio\Scripts\python.exe"
& $py -I -B -X utf8 .\install.py --verify
& $py -I -B -X utf8 .\setup_check.py --doctor
& '.\Companion-2.5\Check.cmd'
```

Check each result before continuing. The command file pauses on completion and stops at the first failure. The default skips the optional Workshop test. If a trusted checkout and CAD environment are configured, run the expanded suite. The acceptance script expects a local BGE snapshot and the reference Windows runtime.

```powershell
& '.\Companion-2.5\Check.cmd' --workshop
& $py -I -B -X utf8 .\Companion-2.5\acceptance.py
```

| File | Cases | Purpose |
| --- | ---: | --- |
| `test_release.py` | 17 | Release, export, migration, recovery and failure handling |
| `test_life.py` | 20 | Memory and relationship continuity |
| `test_roadmap.py` | 48 | Recall, adaptation, proposals, privacy and reliability |
| `check.py` | 27 | Core behavior, transport, error cases and optional Workshop integration |
| `test_handy.py` | 14 | Offline device bridge, ownership and failure paths |
| `test_avatar.py` | 13 | VRM structure, protected storage, stale revisions, planner, appearance context and routes |
| `test_tools.py` | 19 | Intent, reviews, network boundaries, feedback, privacy, persistence and failures |
| `test_psychology.py` | 24 | Mixed tone, preference changes, timing, reset, privacy, feedback and two years of changing choices |
| `test_style.py` | 15 | Personal style, note eligibility, freehand geometry, fresh outlines, retry, closet size, evolving and legacy responses |

To isolate one group, run the file directly using the same interpreter and flags. For example, `& $py -I -B -X utf8 .\Companion-2.5\test_avatar.py`. `acceptance.py 13` runs the memory accuracy and 10k timing case. Use `Long check.cmd` for the synthetic two-year replay. Inspect `Learning checks.cmd` and `Scene checks.cmd` before running because they load a real model.

## Browser suite

Developer-only setup needs Node.js, npm and a Playwright browser. The reference Playwright version was 1.66.1. Use a project-local or isolated installation. These installation commands require network access. The browser tests use a temporary profile and local server.

```powershell
npm install --no-save --no-package-lock playwright@1.66.1
npx playwright install chromium
& $py -I -B -X utf8 .\tests\browser\run.py all
```

Select `navigation`, `media`, `avatar`, `imports`, `device`, `evolution`, `freeform`, `conflicts`, `psychology` or `tools` instead of `all` for a single test. The harness substitutes synthetic responses by default, captures screenshots in a temporary working folder and discards it on exit. WebGL 2 is needed for avatar cases. The device adapter is replaced with a simulator and the hardware transport constructor is blocked. A failing test can display ephemeral connection information. Redact output before sharing.

| Case | Important assertions |
| --- | --- |
| navigation | Tabs, narrow layout, drafts, failed operations, retry, pilot and settings |
| media | Local preview, file export, interrupted playback and denied microphone |
| avatar | Model loading, invalid file retention, outfit and shape changes, fit poses, fabric PNG, rating, fixed field, reload, auto-change, undo and reset |
| imports | Generated textured VRM 0.x and 1.0, linked media rejection, material mapping, large-texture reduction, whole model selection, initiative and graphics failure |
| device | Simulated ownership, motion requests, STOP, limits, hidden tab, late response, credential exclusion and appearance isolation |
| evolution | Inspiration, editable patterns, body and face, keep and change decisions, saved looks and geometry disposal |
| freeform | Blank designs, rejection, hand editing, pattern transfer, skinned import, pins, fitted appearance, alignment, an invitation, automatic redraw, reload and mobile width |
| tools | Mobile Chat, editable approval, cancellation, calculator, source cards, topic vote, reload, web opt-out and Scene isolation |
| psychology | Mobile response feedback, unsent draft preservation, style override, Scene isolation, reload, reset and opt-out |
| conflicts | Real Chat submission, unrelated project requests, guarded drawing, draft protection during generation, model swaps and Undo, discard of raw pattern text, failed save and retry, stale saves in two tabs |

### Optional live inference

Quit Companion and unload competing GPU workloads first. Run one command at a time. Each loads a temporary private Studio session. The device case uses a real model and simulated transport only. Do not enter actual device credentials. Model choices vary, so record the response fields on failure before attributing a regression.

```powershell
& $py -I -B -X utf8 .\tests\browser\run.py avatar --live
& $py -I -B -X utf8 .\tests\browser\run.py device --live
& $py -I -B -X utf8 .\tests\browser\run.py freeform --live
```

The live Freeform case requests two original designs, one on Selene and one on a generated skinned VRM. It requires body and sleeve panels, exercises JSON transfer, checks a pinned eye color and requests changes to the nose and waist. It reports duration and panel count, then checks reload. A model that cannot meet the request fails this test. Use native Windows with Studio and a free GPU for this step. The synthetic browser suite runs independently.

## 3.1 preview on Windows

Run each command from the checkout with Studio Python. The rollback case uses synthetic profiles and the original 3.0 ZIP. The last two checks each start private Studio and make real public searches with test topics. Run them consecutively on an idle GPU. A scripted browser pass alone provides no evidence of inference or connectivity.

```powershell
& $py -I -B -X utf8 tests/tools_rollback.py
& $py -I -B -X utf8 tests/tools_live.py
& $py -I -B -X utf8 tests/browser/run.py tools --live
```

The standalone suite passed 189 checks with Workshop skipped. The expanded suite passed all 190. Six installer cases and seven PC checker cases passed. The 50,000-turn storage test and 8,760-turn replay passed. Retrieval returned 100 named matches, 92 paraphrased matches and four unrelated hits per 100. Cold and warm p95 at 10,000 records were 485 and 248 ms. All ten scripted browser cases passed. The private model selected mechanical puzzles, searched for the Perseverance rover, calculated 33 and summarized a generated CSV. If a provider blocks traffic or no direct links pass, inspect the visible failure and retry a shorter public topic. Do not count a synthetic provider as a live pass.

## 3.0 preview on Windows

Run `& $py -I -B -X utf8 tests/rollback.py` from the repository to exercise the tagged Freeform reader, the preview, another Freeform save and a final strict preview reload. The temporary profile contains only generated data. Run `& $py -I -B -X utf8 tests/psychology_live.py` separately on an idle GPU. It uses a private Studio session, an in-memory preference history and ten live Chat replies. It checks routing and visible words. Read the generated answers as well.

- Windows, Unsloth Studio Python, RTX 4070 Ti, Muse-Glimmer 1.5 30B IQ3_XXS and 24,576 tokens. All ten live cases passed in the final run. Earlier responses included generic listening, unasked advice and made-up visual detail. The revised instructions requested a concrete detail from the message and kept imagined distractions separate from past activity. Outputs vary. This is a small English evaluation with synthetic histories.
- Live Freeform produced three panels on Mira and three on the skinned import. After three Chat replies it chose a new look. Pins and reload passed. All nine scripted browser cases, reference and fitting suites and four licensed sample rigs passed. Device endpoints were simulated.
- The standalone run passed 170 checks and skipped optional Workshop. The expanded run passed 171. Six setup and seven PC checker cases passed. The previous reader round trip, 50,000-turn storage run and 8,760-turn replay passed. Retrieval returned 100 named and 92 paraphrased matches out of 100 each, with four unrelated hits out of 100. Cold and warm 10,000-record p95 times were 452 and 217 ms.
- The new response replay shifts preferences every 30 simulated days for 730 days. It tests thresholds and counterexamples. A real owner pilot, second Windows account and clean-machine exercise remain open.

## Windows audit after `e5e70d1`

- Reproduced an idle review during quiet hours, inconsistent Studio status fields, a straight edge subdivision accepted as a new outline, automatic styling after a failed save, old JSON surviving discard and a draft lost on Undo. Added regression coverage for all six.
- Standalone passed 152 cases and skipped the optional Workshop case. The expanded run passed all 153. Six installer tests, seven PC checker tests, the 50,000-turn storage check and the 730-day replay passed. Recall at 10,000 records took 450 ms cold and 222 ms warm at p95 on this run.
- All eight scripted browser cases passed. The conflict case now cancels Undo, verifies the draft, reverts to the fitted pattern and uses the same undo entry. The geometry tests passed 41 designs across five poses. All four licensed sample rigs passed deformation checks again. Device transport remained simulated.
- Separately, `freeform --live` used Muse-Glimmer 1.5 in private Studio. Mira received four panels in 22.1 seconds and the skinned import three in 15.5 seconds. After three Chat replies, Glimmer changed motif and thread. Transfer, pins, body and nose edits and reload passed.

## Native Windows verification

Development started at `a32214d` on `dev/evolving-atelier`. The test PC ran Windows build 26300, Python 3.13.18 from Unsloth Studio, Edge 159.0.4402.78, Node 26.15.1, Playwright 1.66.1 and Chromium 161.0.8219.4. The RTX 4070 Ti had 12,282 MiB and the PC had 32 GB RAM. All application profiles were generated. No physical transport was enabled.

### Live inference

- `tools/check_pc.py --live-if-idle` initially stopped at Edge launcher exit and failed to clean up its temporary files. After tracking the browser tree as a Windows job, the scripted sequence took 4 seconds and the live browser sequence took 39 seconds excluding startup. Both confirmed RTX WebGL 2, Chat, two drawings, rejection, transfer, undo, shaping, five poses, reload and storage isolation. Studio loaded Muse-Glimmer-1.5-30B-Uncensored-IQ3_XXS at 24,576 tokens.
- The first live avatar run kept fixed amber eyes but its explanation claimed violet. In the corrected run the displayed explanation and subsequent Chat reply both reported amber. An invited change switched a day dress to a wrap dress. Free GPU memory measured 693 MiB before opening Avatar, 550 MiB after and 408 MiB in Chat. The earlier run reached 306 MiB. These are snapshots, not a guaranteed minimum.
- In a measured `freeform --live` run both original designs passed on their first attempt. Mira received four panels in 17.9 seconds and the skinned import three in 11.4 seconds. The harness verified transfer, undo, fixed eyes, nose and waist edits and reload. It then opened a fresh browser against the saved import and sent three ordinary Chat messages. The third triggered one autonomous request. Glimmer changed the motif, thread, placement, scale and border and scheduled a six-reply interval. The result survived reload. A repeat with an explicit save acknowledgment check passed both drafts on the first attempt (three and two panels), changed six styling fields and persisted a six-reply interval. Future decisions may legitimately keep the current look.
- The live device case used 13 simulated requests including STOP, with zero external requests, no remaining lease and no wardrobe write. Direct CPU inference also answered at 8,192 tokens. Direct GPU reflection and the 20 dialogue probes completed without truncation. Capability replies can be local and prompt adherence varied. These probes have no automatic quality threshold.
- Two 100-window direct GPU memory probes selected 75/80 and 76/80 positive examples. There were nine abstentions, zero false picks, zero ungrounded selections and zero generation failures. All 40 negative windows stayed clear.

### Regression and graphics

- Standalone runs passed 150 of 151 tests with one optional Workshop skip. The six Workshop operations passed separately. Six setup checks and seven PC checker tests passed on Windows. The added cleanup regression covers delayed worker locks. Seven initial private runs left temporary authentication or CUDA cache files. Shutdown now retries cleanup for up to about five seconds and the PC check fails if the temporary home remains. The original RC2 reader and Freeform alternated twice on a generated DPAPI file. All three synthetic notes and both callback and project flags survived.
- Acceptance returned 100 named and 92 paraphrased hits with four unrelated hits. Cold and warm p95 at 10,000 turns were 453 and 217 ms respectively. At 50,000 turns save p95 was 175 ms and strict reload took 334 ms. The two-year replay passed with 8,760 turns and local CPU BGE.
- All eight scripted browser cases passed together after waiting for the compatibility report to populate. Coverage includes context-loss recovery, two tabs, private isolation, a corrected flat lay and an automatic redraw. Reference, generated rig and stress suites passed. The latter exercised 41 designs, released 124 geometries and materials and released 41 skeletons.
- For optional real-file checks, run `node tests/browser/rigs.cjs <file.vrm> [more.vrm ...]` using authorized local samples. The harness serves only bundled browser modules and the selected bytes through intercepted browser requests. It checks referenced vertices after skinning, both shape extremes, three fitted meshes, five rendered poses per extreme, exact neutral reset and unchanged input files. It creates no profile and uses no model.
- [VRoid AvatarSample A, B and C](https://github.com/madjin/vrm-samples/tree/e16eb187100149a315ad92c3c9968f1d5baa6c7d/vroid/stable) exercised VRM 0.x. [Pixiv's constraint twist sample](https://github.com/pixiv/three-vrm/blob/dev/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm) exercised VRM 1.0. In that order, nose edits moved 282, 375, 360 and 426 referenced vertices by over 0.1 mm. Waist edits moved 1,024, 1,167, 914 and 800. All four passed. No samples are packaged.

### Still open

These files do not establish compatibility with three independent adult creators or rule out clipping. A personal export, long VRAM soak, second real Windows account, clean machine, normal shared-session credential discovery, physical hardware and owner pilot remain unverified. The private Studio tests use disposable credentials. No personal data or main profile is required to repeat the developer suite.

## Freeform verification pass

Use [Check this PC](INSTALL.md#test-this-pc-before-installation) for native verification. It runs in the extracted setup folder. The source tree also includes separate PC checker tests and a longer garment stress test.

```powershell
& $py -I -B -X utf8 .\tests\test_pc.py
node tests/fit_stress.mjs
& $py -I -B -X utf8 .\tests\browser\run.py conflicts
```

The following observations used temporary profiles on Linux with Python 3.12.16, the isolated account adapter and software Chromium. No physical commands were sent.

- With CPU BGE weights the standalone suite passed 149 of 150 cases, skipping the optional Workshop check. Without the weights it passed 148, with the semantic case also skipped. Six setup cases and five checks of PC verification behavior passed. The latter include a missing GGUF, GPU admission, summaries with no child output, test failure reporting and separate browser launch arguments.
- The 10,000-turn case returned 100 named and 92 paraphrased hits with four unrelated hits. The recorded warm p95 was 412 ms against a 500 ms target. The 50,000-turn save p95 was 339 ms and strict reload took 676 ms. The two-year replay covered 8,760 turns. Timing varies with hardware and concurrent work.
- The conflict case originally triggered a wardrobe change for a cake, a circuit board, reported speech and a definition question. It also exposed canvas edits during generation, disabled buttons re-enabled after Chat and a stale-tab warning that could disappear. Additional checks cover a blocked blank drawing, a direct try-on invitation and a cancelled model change. The active tab must never overwrite the other tab’s newer saved look.
- The stress case exercised 41 designs across five poses, up to 108 corners and 205,800 generated panel vertices. All 124 generated geometries and materials and 41 skeletons received cleanup calls. This checks disposal and numeric stability. It cannot detect every visual intersection or measure hardware VRAM.
- The PC browser sequence used a scripted model and software renderer. Native batch launch, Windows account APIs, private Studio and an actual local GPU still require an attached Windows system. The dedicated test server adds two script routes and a bounded result callback for this run only. The normal server has none of these test routes.

## Earlier Freeform preview evidence at 7215576

Use the same isolated environment and commands below. The current branch additionally runs `node tests/freeform.mjs` and includes `freeform` in the browser suite.

- The standalone suite exercised 150 cases with 149 passes and one expected optional Workshop skip. Six setup tests and the image reference tests passed. A deliberately interrupted response exercises recovery with a shorter second drawing. A reordered or recolored copy of the same outlines fails the fresh-design check.
- Seven browser cases passed individually or in groups with synthetic model replies. The device case counted 59 simulated requests and zero external requests. The import case retained ordinary Chat after graphics loss. Evolution recorded 330 generated and 330 disposed geometries across 36 refits. The DOM test at 390 pixels checked horizontal overflow.
- The new browser case drew an extra panel by hand, rejected a crossed pattern and protected a fixed drawing. It exported a pattern from Mira, transferred it to an imported skinned rig, used an independent fabric, calibrated the face, saved, reloaded and exercised a Chat invitation, previous save and undo. On the third eligible ordinary reply a scripted model replaced the design and reshaped the waist and nose together while preserving the pinned eye color. The next interval and new look survived reload.
- `tests/rig.mjs` generates a modern humanoid, a wider variant and a legacy version in memory. Each has a blink binding and no authored body or face controls. `tests/freeform.mjs` measured vertex or color changes for each of 34 channels per rig. It checked original file bytes, exact neutral restoration, expression binding, optional shared texture approximations, concave panels, sleeve motion, seat restoration, geometry replacement and failed fitting. These three fixtures share a generator. They cannot establish compatibility with three independent exporters.
- These checks used a simulated Windows account, CPU embeddings and Chromium software rendering. The new live Freeform test, personal or independently authored VRoid exports, target GPU, native Windows install, DPAPI, physical device and real Studio inference remain unverified. Fit quality and the model's ability to draw valid designs need separate evaluation. Test a close-fitting export before trying an already layered outfit.

## Atelier preview evidence

Use the branch source for development tests. From the repository root, run the setup checks and deterministic image analysis as well as the installed tests.

```powershell
& $py -I -B -X utf8 .\tests\test_install.py
node tests/reference.mjs
node tests/freeform.mjs
```

The six setup tests cover a blank profile, configuration and header checks, mocked shared Studio and direct CPU modes, a failed launcher rename and portable recovery with two disposable account keys. On Windows the simulated CPU launcher also substitutes the process and job APIs. The synthetic v4 profile generator preserves project and callback fixtures. Confirm the second account cannot read the first account's protected state. A bad passphrase must leave the destination unchanged. Check that restoring the previous file reverses a successful recovery.

### Non-Windows reproduction

The preview was exercised with Python 3.12.16, Node 24.24.0, Playwright 1.62.1 and Chromium 143 with SwiftShader. Use an isolated environment with the app's Python dependencies, cryptography, urllib3, local Playwright and a compatible Chromium executable. `tests/isolated.py` installs a disposable account adapter inside a test process. It rejects live mode and Windows runs. This adapter and all browser fixtures stay out of the installer.

```bash
export GLIMMER_TEST_CHROMIUM=/path/to/chromium
export COMPANION_BGE=/path/to/bge-small-en-v1.5/snapshot
python3 -I -B -X utf8 tests/test_install.py
node tests/reference.mjs
node tests/freeform.mjs
for test in test_release test_life test_roadmap check test_handy test_avatar test_style; do
  python3 -I -B -X utf8 tests/isolated.py "Companion-2.5/$test.py" || exit 1
done
python3 -I -B -X utf8 tests/isolated.py Companion-2.5/acceptance.py
python3 -I -B -X utf8 tests/isolated.py Companion-2.5/long_check.py
GLIMMER_TEST_DPR=0.55 python3 -I -B -X utf8 tests/isolated.py tests/browser/run.py all
python3 -I -B -X utf8 tools/release.py --check --simulate-account
```

The rendering scale is for software graphics. The evolution test uses its own 0.75 scale. Test the normal scale on the target GPU. Run timing checks separately from browser work.

### Earlier Atelier results at d383e9e

- All six browser cases passed individually or in sequence with synthetic model responses. The evolving case used a real browser file input, a synthetic two-color stripe sample, a corrected flat lay, a learned preference, a fixed iris, changes to face and legs, a custom repeat, automatic intervals, a keep decision, reload and undo. The source file name and bytes stayed outside the saved closet. Across 36 refits 330 generated geometries were disposed and the mesh count returned to 122. This counts disposal events and does not measure VRAM.
- The initial software-rendered device run failed the delayed-reply assertion and another attempt timed out taking a screenshot. For non-Windows simulation the animation is paused with the avatar enabled. The fake model now waits for cancellation and the test requires all three delayed replies to see it. The repeat passed with 57 simulated requests, zero external requests and no styling event. No physical device was used.
- No native Windows DPAPI, GPU, live Glimmer inference, Workshop or independent adult VRoid exports were available in this run. The Studio adapter tests used doubles. Full Windows and owner qualification are still required. The real local BGE encoder ran on CPU. Tokenizer versions 0.22.2 and 1.0.1 produced 384-dimensional embeddings with a 192-token limit.

- Acceptance groups 11–20 passed with case 13 measured separately. The remaining groups exercised 200 isolated prompts, concurrent clients, replay rejection, 100 corrections, 500 suppression checks, 1,000 timer choices, private-room isolation, interrupted saves and 100 simulated weeks. At 50,000 synthetic turns, save p95 was 514 ms and strict reload was 1,083 ms.
- The standalone suite ran 143 cases with 142 passes and one expected optional Workshop skip. All six setup cases passed. The image tests covered foreground separation, stripes, a flared dress, two pieces, an empty sample and a uniform background. The two-year replay passed 730 dates, 8,760 turns, 24 checkpoints, source suppression, retention and strict reload. The replay used a simulated account and real local BGE weights.

### Retrieval with 10,000 synthetic turns

The same acceptance test used 22 prompt builds with the first build measured separately. The unchanged target is a warm p95 below 500 ms. All four runs returned 100/100 named matches, 92/100 paraphrases and 4/100 unrelated hits. No text generation is included in those timings.

| Condition on the Linux runner | Cold ms | Warm p95 ms |
| --- | ---: | ---: |
| Before tuning, concurrent software rendering | 3,105 | 2,503 |
| Before tuning, isolated | 2,338 | 1,499 |
| After reducing CPU thread contention and redundant scoring, isolated | 898 | 555 |
| Also reusing eligible sentence offsets, isolated | 1,072 | 413 |

The final timing passed in isolation. The original and development code both repeated work in local profiling. Avoid extrapolating these measurements to an owner PC or inferring a pass under simultaneous GPU inference and rendering. Check both loads on the reference machine. The additional tests change an excerpt's eligibility, wording, owner record, visibility and mode between queries. They also check that the previous query vector, sentence offsets and ranking inputs clear with the index.

## Evidence at original 2.5 publication

- The source copy passed 133 tests with one expected Workshop skip in standalone mode. The expanded run passed 134 with zero skips, including six Workshop operations. Optional BGE tests may skip on a machine without weights.
- All five repository browser cases passed with synthetic model responses. The simulated device browser case observed 57 routed requests and no external requests. Context loss left Chat usable. Generated textured imports exercised both VRM formats and downsizing a 4096-pixel image.
- The source acceptance run passed. Named recall matched 100/100, paraphrases 92/100 and unrelated hits 4/100. With 10,000 turns the cold prompt build took 452 ms and warm p95 was 281 ms on the reference PC. The earlier overlapping load reached 863 ms. The unchanged isolated target is under 500 ms. These measure prompt work, not end-to-end token generation.
- The same source run exercised 100 alternating requests, 500 privacy checks, 1,000 timing decisions and 100 simulated weeks. At 50,000 synthetic turns, save p95 was 164 ms and strict reload took 326 ms. Interrupted writes retained the original.
- During original 2.1–2.5 development each milestone ran against Glimmer 1.5 in local Studio. The [avatar guide](../Companion-2.5/AVATAR.md) records results, including the two GPU runs. The final live-model private-room case used simulated hardware with the avatar enabled, observed a simulated stop, and ended with no device lease or main profile change. The browser harnesses were adapted into repository-relative tools for publication.
- The original packaging exercise verified a synthetic RC2 → 2.5 → RC2 reader round trip with callbacks and weekly goals. The old executable is not shipped. A real personal VRoid export, physical calibration, network STOP timing, portable recovery on a second account and a complete real-world owner pilot remain open.

## Package a reviewed change

1. Review the Git diff and check every new runtime path. `SHA256.json` is the installed-file allowlist. Only add deliberate app entries with an empty initial hash. Remove obsolete entries deliberately. For setup or documentation files outside the installed tree, update `EXTRA` in `tools/release.py` as needed. The installer and release helper also restrict allowed destinations.
2. For a version bump synchronize the app folder name, launcher, `session.VERSION`, HTML fallback label, installer constants, setup checker, tests, package name, docs and links. Keep the existing profile name unless a migration plan requires otherwise.
3. Run the following after reviewing changes. Do not refresh hashes to silence an unexplained mismatch.

```powershell
& $py -I -B -X utf8 .\tools\release.py --refresh
& $py -I -B -X utf8 .\tools\release.py --check
& $py -I -B -X utf8 .\install.py --verify
git status --short
git diff --stat
```

The first command regenerates the reviewed hashes and Windows ZIP. Packaging tests fresh and repeated installations, sentinel profile preservation, refusal to replace changed code, damaged VRM and device assets, and installed avatar, style and bridge units. The second rebuilds into a temporary folder and compares archive bytes and the SHA-256 receipt. Fixed timestamps and sorted entries reduce variation. Compression libraries can still affect byte equality. The manifest protects installed files. The separate digest covers the downloadable package.

4. Check the archive contents and download links. Never use a recursive ZIP of an installation. Exclude credentials, user models, personal state, device data, exports, logs and browser artifacts. Update [handoff](HANDOFF.md) and [change history](../CHANGELOG.md). Use a focused commit and preserve existing remote changes.
