# Proposed development after 2.5

## Next checks after the GNM Body pass

1. Validate predictions against held-out calibrated front, side and oblique views and known dimensions. Track uncertainty in hip height and thigh depth under loose clothing. Use the native activewear option and the transfer with matching full heads. Measure hand and sleeve clearance through interrupted transitions. Retain the current wardrobe until additional patterns have native bindings.
2. Repeat the loaded Windows GPU matrix after freeing enough VRAM. Track late panel corrections separately from stale batches and repeat with concurrent speech. Measure high-speed hands and seated contact with the optional dense checks enabled.
3. Validate material parameters with measured fabric and soft-tissue traces. Extend independent construction beyond the sewn torso and overlay. Map imported rigs only after verifying their units, topology and joint frames.

The earlier planning notes below record the original development sequence.

## Selene VIII follow-up

Prioritize the [motion and contact handoff](HANDOFF.md) for the next simulation pass. Measure the Windows GPU budget, test smoothly blended poses and dense inter-panel clearance, then validate material parameters before expanding the free-panel system to new garments.

1. Qualify the [anatomical fit](ANATOMY.md) against withheld three-quarter photos and opposite profiles, including short hair, glasses, varying skin tones and lenses. Report errors by region and view. Tune rejection using those cases.
2. Test live voice and eye contact on Windows while measuring frame time and peak VRAM with Glimmer loaded. Move the CPU fit to a cancellable worker. Design an explicit opt-in cache with deletion and versioning.
3. Measure remaining lid contact errors, lip collisions and shadow artifacts. Capture independent ear and nape colors and calibrate the procedural hair shape. Validate against a neutral material and varying lighting.
4. Retarget the fitted head to the editable wardrobe while preserving pins, joint motion and independent identity controls. Evaluate splats only as a removable appearance layer after testing the geometry alone.

## Human avatar branch

1. Qualify the skinned starter on Windows with a real voice. Compare stills across poses, camera angles and body extremes. Repair scalp, sleeve, boot and seated contact artifacts.
2. Restore garment-specific construction controls with validated, skinned templates. Keep mapped legacy slots, pins, new drawings and imported VRMs intact.
3. Evaluate gaze timing during actual turn taking. Extend the five hair chains with contact constraints and profile shadow, strand and morph costs before increasing resolution.
4. Trial a cancellable tool-result follow-up using existing approvals and short-lived evidence. Keep private rooms, direct device controls and STOP independent.


[Current handoff](HANDOFF.md) · [Product goals](GOALS.md) · [Testing](TESTING.md)

These are suggested milestones, with no release dates or implicit authorization. Start with the first unresolved dependency relevant to the user. Keep the last verified package usable while developing the next one.

## 3.0 conversation preview

A development build combines mixed tone, context-specific preferences, opt-in prediction and restrained check-ins. The earlier verification tasks below remain open. Before a stable release, run the voluntary owner pilot. Compare helpful and intrusive responses with automatic use off and on. Measure wrong guesses, missed corrections and frustrating interruptions. Include ambiguous phrasing, mixed signals, other languages and model changes. Do not treat synthetic dates as weeks of real usage.

## Progress on dev/evolving-atelier

This branch starts with installation and recovery checks, then implements the parts of interoperability and creative identity needed for the evolving avatar. It is a preview. Keep the numbered milestones open until their evidence requirements are met.

| Area | Implemented here | Still to verify |
| --- | --- | --- |
| 2.5.1 | Preflight for both owned backends, disposable shared Studio and bad path cases, rollback on launcher failure, simulated redirected Unicode destinations and a generated v4 fixture with simulated account recovery | Clean Windows PC, actual second Windows account and default shared Studio sign-in |
| 2.6 | Compatibility report, channel mapping, conservative atlas handling, skinned rig checks, original polygon panels on both avatar types, calibrated face and body deformation without custom morphs, repeated fit and disposal checks | Three licensed independent adult exports in the full pose matrix, alternate renderer comparison, long-run VRAM with inference |
| 2.7 | Existing memory eligibility reused for style preferences, explicit corrections and suppression covered, optional encoder compatibility and bounded in-memory lookup reuse | Larger held-out accuracy study and comparative indexing benchmarks |
| 2.8 | Opt-in drawing, complete redrafts, keep decisions, per-model fitting, portable pattern JSON, explicit reference and rating sources, more conservative invitations | Owner pilot, voice study and portable avatar export |

## 2.5.1 Installation and recovery

**First task.** Test the published Windows ZIP under a second Windows account with default Studio, no Workshop, no historical R drive and no optional embedding cache. Record the first missing component and the exact remediation. Use only disposable accounts and synthetic records.

1. Test the blank, shared Studio and direct CPU paths. Verify that the helper handles paths with spaces, a missing file, a wrong header and cancellation. Check that a mismatch gives a useful next action.
2. Add automated checks for installation and cleanup when the destination already contains different code or a named profile. Test paths redirected by OneDrive and non-ASCII account names.
3. Restore a synthetic portable recovery copy on another Windows account, including a failed passphrase. Verify that the previous state can be restored. Document which avatar, Workshop and device files remain outside the copy.
4. Preserve a small, legally distributable compatibility fixture or a local fixture generator for long-term RC2 migration tests. Keep the actual RC2 directory outside distribution.

**Done when** someone using only the ZIP and the published prerequisites can start, recover, upgrade and roll back without editing Python, exposing profile data or relying on another project.

## 2.6 VRoid interoperability and graphics reliability

**Problem.** The original starter and textured test fixtures cover the basic pipeline. Real exporters can combine fabric and skin, use different rig axes or expose no compatible body morphs.

- Verify the import report against each exporter. Check format, bones, missing expressions, shape labels, material names, estimated texture cost and active mappings. Avoid including path or creator data in shareable reports.
- Exercise at least three independently authored adult avatars, including VRM 1.0 and a legacy export. Record standing, seated, leaning, walking and raised-arm fit at both shape extremes. Only distribute assets with permission.
- Test explicit mappings and the positional fallback with combined hair, skin and iris textures. Check asymmetric sleeves, trouser legs, a pleated skirt and overlapping panels on a narrow and wide body. Measure clipping before considering removal of original clothing on exports that may omit underlying body geometry.
- Measure repeated swaps, failed imports, hidden tabs, WebGL loss, VRAM under simultaneous generation and 30-minute idle use. Compare the reference 24,576 context with lower-memory shared configurations before expanding context.
- Compare the existing adapter with a locally bundled standards-oriented VRM renderer for MToon materials, springs, gaze and expression conflicts. Record bundle size, license, memory and fallback consequences before selecting a dependency.

**Done when** a failed swap preserves a valid prior look or usable conversation fallback, permission settings survive reload, fixed fields cannot drift, and repeat swaps do not cause continuing memory growth.

## 2.7 Memory accuracy and relationship continuity

- Extend the synthetic evaluation set with aliases, changed favorites, ambiguous statements, missing dates, contradictory pins, abandoned plans, consent changes and unrelated prompts containing similar words.
- Measure correct top-three retrieval, unrelated hits, false assertions, quote fidelity and warm latency separately. Compare with the 2.5 results in [testing](TESTING.md). Include concurrent rendering and indexing.
- Show why an item was omitted or superseded. Keep an explicit distinction between a quotation, a model suggestion, a stated preference and an accepted conclusion.
- Evaluate bounded incremental indexing against full eligible-history scans at 10k, 25k and 50k turns. Include deletion, hide, trim, restore, pause and separate-profile invalidation before adopting any persistent cache.

**Done when** accuracy improves on a held-out set without weakening suppression, leaving stale evidence or regressing recovery. A privacy leak blocks release regardless of aggregate performance.

## 2.8 Initiative, voice and creative identity

- Review the opt-in pilot. Count unwanted callbacks, repetition, missed follow-ups, inappropriate advice and successful project resumptions. Summarize aggregate results without publishing journal content.
- Measure valid drawings, new outlines, user corrections and time to a visible change with a live local model. Improve invitation handling for negation, indirect instructions and quotations. Keep a visible explanation of why an outfit or callback was proposed. Compare self-selected style, partner feedback and novelty across multiple sessions.
- Evaluate more accurate speech timing using existing local audio before considering another synthesis service. Keep dictation editable and preserve immediate audio interruption.
- Evaluate a portable avatar export that includes owner-selected preferences and mapping data. Keep proprietary source assets and sensitive preferences out by default. Add preview, cancel, verification and non-destructive restore.

**Done when** the user can understand, pause and reverse initiative changes, each data source is distinguishable, and a private or suppressed statement never becomes an unsolicited reminder or appearance request.

## 3.0 Readiness decision

Require a usable clean Windows install, a documented migration and recovery matrix, model and GPU compatibility results, a completed voluntary pilot, reproducible release artifacts, and separate evidence for optional physical integrations. Audit third-party notices, avatar permissions, endpoint changes, exported files and diagnostics. Keep optional capabilities marked experimental if genuine verification is unavailable. Do not infer device safety from simulator timing.

## Release gates for every milestone

1. Check scope and retain a known-good package. Keep a migration reversible until the new reader has verified the saved result.
2. Add an isolated regression case and update the affected user guide. Compare standalone operation with optional integrations present and absent.
3. Run the relevant offline and browser suites, then targeted live Glimmer checks. Record model identity and hardware with results.
4. Run packaging checks against fresh, repeat, changed and damaged destinations. Inspect the exact file list and publish only reviewed content.
5. Record the new baseline, skipped checks, observed limits, rollback and next smallest task in the handoff.
