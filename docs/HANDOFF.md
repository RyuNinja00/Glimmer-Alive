# Start here in a new development chat

## Current work on dev/realistic-human

Compare with `9dc6682`. Use [angled photo fitting](PHOTO-RECONSTRUCTION.md) to create a separate avatar. Compare GNM Body on and off with the same full head. Use only generated inputs for repository tests and preserve the saved studio and wardrobe. The local comparison utility embeds its assets, so keep all generated viewers and captures outside the checkout.

Read [the new rendering results](SELENE-RENDERING.md) and [test matrix](TESTING.md). The native full-head activewear path was measured with Glimmer unloaded and loaded on a physical RTX 4070 Ti. Generating figures and pleated results belong to earlier runs. Use the normal PrivateStudio headroom check for any repeat. The next accuracy test needs calibrated held-out measurements. The separate angled avatar can use a full head and a native GNM body. Run [Setup-GNM.cmd](FULL-GNM.md) from the extracted ZIP to generate the optional population pack. Loading a matching full fit selects the native body when available. Keep the transfer path for comparison and for installations without the pack. The body cache, original weights and personal assets stay outside the download. No profile migration is required.

## Historical handoff at 9dc6682

## Selene VIII on main • motion and contact

Start with [the rendering guide](SELENE-RENDERING.md) and [test commands](TESTING.md#neural-cloth-and-volumetric-tissue). Compare against fbcf94e for the last linear-tissue build. Use the teal studio outfit with **Draped neckline** off first, then turn it on to exercise the free panel. The option resets with a new studio session. No profile migration is needed. Keep a separate evaluation install for rollback. Older branch instructions below are historical.

1. Run the single-figure Atelier on Windows and verify the adapter. Log three warmed 10-second walks for each of CPU, 4, 10 and 30 neural iterations, both with the 4070 Ti idle and with Glimmer 1.5 loaded. Capture frame-time percentiles, stale updates and memory. Profile the CPU collision pass separately before changing the default budget.
2. Replay continuous transitions through walk, reach, lean and sit. A discrete stance change currently resets history. Keep the existing discontinuity reset for teleports. Add a smooth transition driver before claiming collision coverage along a blend.
3. Measure minimum separation, maximum penetration and contact duration on dense posed surfaces. Include inter-panel pairs, hand–hem, the bow under the neckline and the seated lap. Regression fixtures should retain the failing pose, body settings, material, timestamps and triangle IDs.
4. Compare measured fabric extension, fold shape and damping before changing material constants. Check residuals of the reduced nonlinear solve and the influence of a richer basis. Keep personal fits and imported VRMs separate until their surface bindings have tests.

## Cloth and portrait pass

Based on 133432b on dev/realistic-human. See [the controls](../Companion-2.5/AVATAR.md) and [test commands](TESTING.md). No model weights or network setup required. Legacy size and motion settings are accepted. Earlier versions ignore the new shape fields and can discard them on save. Keep a separate installation for rollback.

The moving surface constraints are calibrated for the bundled studio figure. The seated pose uses the fitted lining at the lap fold. Next, profile the solver on native Windows, test transitions with denser collision sampling and compare the photo estimates with consented, measured reference silhouettes. An independent loose dress would require a new pattern, seam topology and obstacle tests.

## Studio size and motion

Based on 8dbb490. See [the setup guide](../Companion-2.5/AVATAR.md) and [motion checks](TESTING.md). The optional studioShape wardrobe entry defaults to the previous 100% projection with secondary motion on. Older builds ignore this entry. To roll back, use the old build in its own directory. Next compare slow and fast frame rendering on native Windows and review any new loose garments at the boundaries of the size range.

## Studio bust fit

The shared example uses a rounded front profile in avatar/foundation.js. Use the same contour to anchor accessories. Run `node tests/couture.mjs --limits` for body, support and clothing checks. Compare the sports top and lined lace at the side and during Reach. Personal photo surfaces and VRM controls are unchanged. For the earlier proportions, use build 91fc74d in a separate folder.

## Selene VIII • shared body and Atelier

Based on 41b80c2 on dev/realistic-human. Start with [the studio guide](../Companion-2.5/AVATAR.md) and [validation](TESTING.md). New optional wardrobe data lives under sewing. No profile migration is needed. To roll back, keep exported patterns and use the previous build in its own directory. Earlier versions render only the original cut. Next validate with the actual Windows Glimmer setup, independently labeled reference crops and intermediate arm angles. Check memory and frame cost before extending the generated body to arbitrary rigs.

## Selene VIII • image-guided lace fitting

Based on fc0027b, on dev/realistic-human only. Follow the [Lace studio guide](../Companion-2.5/AVATAR.md) and [test plan](TESTING.md). The example is a separate live rig. This feature adds a session outfit to that rig. There is no profile migration. Save pattern JSON before leaving the rig. Roll back by using the earlier build from its own folder. Next evaluate independent garments with centered crops, deep hip flexion, hand clearance, unsupported hues and sustained GPU cost on Windows. Preserve photo isolation and the previous appearance when an import fails.

## Selene VIII • dev/realistic-human

This revision follows 7bfca49. Start with [Full GNM setup, limitations and reproducibility](FULL-GNM.md). The example ships a solved identity. The optional Python tools in the extracted package fit new inputs. Keep the quick browser path, the independent wardrobe, session-only animation and explicit private file exchange. Avoid committing personal captures, detectors, model weights or local environments.

Run the [tests](TESTING.md) and compare both profiles, rear three-quarter, high and low views, especially maximal smile with jaw closed. Fitted landmarks cannot measure accuracy on the unseen side. Next test held-out photos, the extra-angle workflow, extreme eye poses and performance on Windows with Glimmer running. The optional solver is CPU-only. Previous handoffs are historical.

## Selene VII • dev/realistic-human

This iteration follows 20862f6. Keep it on the development branch. Read [anatomy, constraints and provenance](ANATOMY.md) first. Run the anatomical, profile, live, reconstruction and browser photo tests. Compare the same studio inputs at 0°, ±45°, ±90° and 180°. Use the neutral material before inspecting textures. Check the capture survives a failed same-set edit, then deliberately release it.

The main gap is independent evidence. Capture matched front, side, neutral portrait, close profile and withheld three-quarter views with permission. Measure landmarks on the withheld views before changing the basis. Check eyelid contact in extreme gaze and jaw motion, scalp edges, the seam above the collar and color under the chin. Keep captures out of Git. Profile the solve on the target machine with Glimmer loaded before adding heavier inference. This branch still has separate animated and editable models. The following entries describe earlier milestones.

## Selene development branch

The profile correction follows 40b82e4. Run `node tests/profile.mjs` before tuning the scan. Inspect both side angles, then replace the example with a fresh set. Confirm a rejected outline produces an estimate and a useful retake hint. Watch the collar, ear and hair seams during orbit. The next useful validation is a range of consented captures with different hairstyles, lenses and camera elevations on the target Windows GPU. The synthetic cases alone cannot establish performance across that range.

Selene VI adds a live capture rig on top of b9b343d. Check **Try the studio example** first. Use **Return to wardrobe** before making fit edits. Test the dock, pause, gaze, voice, return to the wardrobe and a second load. Future work should target surface seams at the wrist and ear, eyelid contact, foot placement, and color consistency at large rotations. Keep original pixels and derived geometry out of prompts and persistent saves.

Photo reconstruction builds on e5da359. Read [the technical comparison](PHOTO-RECONSTRUCTION.md) and distinguish the exported static color mesh from the retargeted animated rig. Start with [fitting instructions](../Companion-2.5/AVATAR.md#fit-from-photos) and [the testing guide](TESTING.md). Qualify detection on consented clothed references on the target GPU. The next calibration priority is separating arms from the waist when they touch. Recheck eye placement and fabric at the ends of each fit range.

Work on `dev/realistic-human`, forked from 40a392e. The 3.1 and earlier entries below describe previous versions. Install downloads/Glimmer-Alive-Selene-Dev-Windows.zip into a new parent. Keep existing profiles separate. Read [starter changes and compatibility](../Companion-2.5/AVATAR.md) and [asset provenance](../Companion-2.5/AVATAR-SOURCES.md). Verify at portrait distance first. The immediate follow-up is a real Windows run while Muse Glimmer shares the 4070 Ti, with a disposable profile and no real device. Measure p90 frame time, free VRAM, voice onset, blinks, lip closure, seating and wardrobe seams. Keep the existing texture cap until measured.

The third Selene pass builds on b10989b. It pairs surface version 2 with figure 3 and keeps the starter slot and profile format. Review [17 source projects and candidate changes](AVATAR-RESEARCH.md) and run the tests in [Testing](TESTING.md). The next visual work is eyelid contact, speech articulation and clipped hair or cloth in extreme fits. Keep the two MIT notices and r169 shader adapters with the renderer.

## Earlier baseline

**Baseline:** [RyuNinja00/Glimmer-Alive](https://github.com/RyuNinja00/Glimmer-Alive) · `main` · Companion 2.5 for Windows · December 29, 2026

## 3.1 preview on dev/evolving-atelier

Based on a23d478. Use downloads/Glimmer-Alive-3.1-Preview-Windows.zip. The original 3.0 ZIP is a rollback fixture. Keep the private launcher and the 2.5 folder names. In Chat, try “Send me a link to something I’d like”, review the keywords and choose Search once. Follow the tools section in TESTING.md with a disposable profile. Next, evaluate relevance for uncommon topics, repeated suggestions and provider outages. A successful HTTPS response does not establish content quality. Keep approval explicit and never log real queries in diagnostics.

## 3.0 preview on dev/evolving-atelier

Built from `bf0700b`. Use `downloads/Glimmer-Alive-3.0-Preview-Windows.zip` for this branch. Keep the tagged Freeform ZIP for rollback. The installed folder and launcher retain 2.5 names for compatibility. The sidebar reports **3.0 · Preview**. The next step is an opt-in real-world pilot with automatic preferences off, then on. Check for unhelpful predictions before adjusting thresholds. Personal transcripts must stay out of source control.

## Current development branch

Work on [dev/evolving-atelier](https://github.com/RyuNinja00/Glimmer-Alive/tree/dev/evolving-atelier) began at `c82b973`. Use `git log -1 --oneline` for the exact checkout. The stable 2.5 package in `downloads/` is unchanged. Freeform builds on the Atelier preview at `d383e9e`. The prior release used `Glimmer-Alive-Freeform-Windows.zip`. The old Atelier download remains available for comparison. Use a new empty parent and a disposable profile. Quit the preview and reopen the original launcher in its original parent to roll back. Do not merge the two profile directories.

- Work started with the 2.5.1 setup and recovery issues. Owned model backends now reject bad GGUF headers. The setup chooser, shared Studio and CPU launch paths have fixture coverage. A generated v4 profile exercises passphrase recovery with two simulated accounts. Native account protection, a temporary private Studio session and a genuine RC2 reader passed in the Windows follow-up. A clean machine and second Windows account remain open.
- The [Avatar guide](../Companion-2.5/AVATAR.md) covers how to enable independent appearance changes, review reference outlines and undo a choice. [Architecture](ARCHITECTURE.md#atelier-preview-on-the-development-branch) maps the new tailoring, portrait and inspiration code. The profile is still v4. Additional per-model settings live in the separate protected closet.
- Freeform adds blank pattern drawing and refitting on Mira and imports. `avatar/panels.js` builds the surface and `avatar/workbench.js` edits and transfers it. Manual fresh requests require new outlines. Automatic drawing requires per-model opt-in. Named garment templates and hairstyle swaps remain specific to Mira.
- `avatar/form.js` brings body and face controls to imported surfaces using the normalized rest pose. Support depends on landmarks, joints, surface density and materials. Inspect the shared texture options, check alignment and try the full pose matrix. Imported clothes remain underneath. Flat drawings can intersect existing layers or the body. There is no physical cloth simulation or VRM write-back.
- [Testing](TESTING.md#freeform-verification-pass) distinguishes this branch's simulations, local BGE timing and the original Windows measurements. A graphics timeout affected the first simulated device run. The non-Windows harness keeps the avatar visible and pauses animation for that case. Each of three simulated late replies must observe actual server cancellation. The production device bridge is unchanged.

### Audit after `e5e70d1`

The [audit results](TESTING.md#windows-audit-after-e5e70d1) include the new draft and save regressions. Use the new Freeform ZIP and keep the previous application directory for rollback. Profile and closet formats are unchanged. Quit before switching builds. Run only one version at a time. The next useful check is an independent Windows account with a disposable profile and a shared Studio session. Verify that unloading or changing the model blocks the next reply.

### Verification follow-up

The build after `7215576` includes **Check this PC.cmd** in the extracted Windows package. Use the [native test instructions](INSTALL.md#test-this-pc-before-installation) on an attached Windows PC. Resolve the first failed or skipped hardware step, then inspect an independently licensed rig. Use `tests/browser/run.py conflicts` for two-tab saves, delayed responses, invitation recognition and unsaved panel edits. The [Windows follow-up](TESTING.md#native-windows-verification) started from `a32214d` on this branch. Edge replaced its launcher on startup. The checker now tracks a dedicated Windows job from before launch through cleanup. A separate Chromium race required waiting for report text. A real planner answer claimed a pinned eye color had changed. The planner now checks common direct color phrases before returning or saving the explanation.

Seven private sessions released the GPU but left locked temporary files. Shutdown now retries removal after job closure and the PC checker verifies that the temporary home is gone. The native run used generated profiles only. There is no migration. For rollback, quit the test build and use the prior launcher in its original parent. To compare source, use a separate checkout of `a32214d`. The next graphics check is a visual seam and clipping review on independently authored, licensed adult exports. Run the local rig matrix first, then inspect both extremes from the front and back in all five poses.

## Copy into the next chat

> Continue Glimmer Alive from dev/evolving-atelier. Read AGENTS.md, docs/HANDOFF.md, docs/GOALS.md, docs/ARCHITECTURE.md, docs/ROADMAP.md and docs/TESTING.md. Verify the actual commit and local changes. Treat Companion 2.5 as the standalone baseline. Preserve the RC2 profile contract, local inference, private-room isolation, avatar control permissions and device STOP paths. Prioritize the first unfinished roadmap item that matches my request. Reproduce the issue using a synthetic profile, implement a focused change and show tests, limitations and rollback. Never use my real profile or operate a physical device for development tests.

## Where this project stands

The application was developed alongside earlier Windows copies and published from the verified 2.5 package. This repository begins with that snapshot. Earlier milestones are described in [history](../CHANGELOG.md), rather than a sequence of reconstructed commits. The separate Glimmer Assistant repository provides optional Workshop tools. Companion must continue to work without it. This codebase also has no runtime dependency on Marinara, Voxta or another companion host.

The public edition keeps the tested 2.5 runtime. Distribution work added a setup checker, a model-path helper, standalone and Workshop test modes, portable browser harnesses, a repeatable Windows package and these documents. The original installed RC2 and 2.5 copies are separate from the repository. A later chat may be on a different PC. Discover the actual installation before assuming it exists.

**Most important product requirement:** maintain a persistent, personally recognizable companion while giving the person control over memory, timing, identity, privacy, style and any external action. The avatar should be able to choose how to look within prepared capabilities, learn aesthetic preferences separately from its own history, and describe what is actually visible.

## First 15 minutes

1. Read the [goals](GOALS.md) and [feature inventory](FEATURES.md). Check `git status --short`, `git log -1 --oneline` and `git branch --show-current` in a real checkout. A source ZIP has no Git metadata. Compare the installed version with `Companion-2.5/session.py`.
2. Run `Verify.cmd` and `Doctor.cmd` from the repository root. Capture only nonsensitive status. Do not launch the parent shortcut for an automated test. It can select an existing personal profile.
3. From [testing](TESTING.md), run the offline suite, then the relevant isolated browser case. Record whether Workshop and BGE were available. Use the live avatar test only on a prepared machine with a free GPU. Keep device transport mocked.
4. Identify the layer responsible using [architecture](ARCHITECTURE.md). Establish a failing case before changing behavior. Keep existing files intact until the replacement has a tested upgrade and recovery path.
5. Update the matching guide, regression test, release manifest and package. Report what ran, which checks were skipped and what remains unverified. Publish changes only within the requested scope.

## Original Windows baseline observations and unknowns

| Observed | Implication for the next developer |
| --- | --- |
| Glimmer 1.5 IQ3_XXS loaded at 24,576 tokens. The RTX 4070 Ti had as little as 285 MiB free during one avatar run. | Preserve a small rendering budget and test memory pressure. Do not infer a 48K or 64K guarantee. |
| A 10,000-turn lookup missed the warm target under concurrent load. Isolated retest passed after reducing redundant processing. | Benchmark idle and overlapping work separately. Retain the original threshold and record variability. |
| Glimmer can choose a valid yet unchanged outfit. Explicit outfit invitations now narrow the eligible choices when possible. | Check the actual displayed result, fixed fields, preview rules, false invitations and what the next chat reply claims. |
| The test character exposed knee gaps and skirt or jacket clipping during pose changes. These examples were corrected. | Repeat fit tests on real exports. Rigid and skinned models can behave differently. |
| Synthetic private-room tests prevented device credential leakage and stale control. A physical device was never driven by these tests. | Keep software evidence separate from hardware verification. Do not infer physical stop timing. |
| Local migration and an RC2 → 2.5 → RC2 profile round trip succeeded with synthetic data. | The portable restore path on another Windows account still needs validation. |
| The browser harness uses generated fixtures. Pilot counters were exercised synthetically. | No user VRoid export or long-term satisfaction result should be claimed. |

## Recommended next work

Finish [2.5.1 qualification](ROADMAP.md#251-installation-and-recovery) on an isolated second Windows account using the new ZIP. Test first-time setup and cached shared Studio authentication there. Record the first missing prerequisite, then repeat the live avatar test with Glimmer 1.5 on a disposable profile. Test a confirmed flat lay, corrected preference, a blank design, transfer to another rig, automatic redrafting with new facial and body proportions, fixed features, reload and undo. Record first-attempt valid drawing rate and latency as well as failed retries. Check three independently licensed adult exports across all poses and watch GPU memory during repeated swaps. The roadmap is proposed work, not approval to release, alter an active profile or use hardware.

## End-of-session record

Leave the commit and branch, scope and touched files, runtime and browser versions, synthetic test names and results, pre/post timings, schema impact, rollback commands, remaining failures and the next reproducible task. Keep session URLs, user identifiers, imported data, credentials and real conversations out of the record.
