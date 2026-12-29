# Start here in a new development chat

**Baseline:** [RyuNinja00/Glimmer-Alive](https://github.com/RyuNinja00/Glimmer-Alive) · `main` · Companion 2.5 for Windows · December 29, 2026

## Copy into the next chat

> Continue Glimmer Alive from the current default branch. Read AGENTS.md, docs/HANDOFF.md, docs/GOALS.md, docs/ROADMAP.md and docs/TESTING.md. Verify the actual commit and local changes. Treat Companion 2.5 as the standalone baseline. Preserve the RC2 profile contract, local inference, private-room isolation, avatar control permissions and device STOP paths. Prioritize the first unfinished roadmap item that matches my request. Reproduce the issue using a synthetic profile, implement a focused change and show tests, limitations and rollback. Never use my real profile or operate a physical device for development tests.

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

## Known observations and unknowns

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

Start with [2.5.1 qualification](ROADMAP.md#251-installation-and-recovery). A clean Windows setup and a real export matrix will reveal more than new cosmetic features on the reference rig. The roadmap is proposed work, not approval to release, alter an active profile or use hardware.

## End-of-session record

Leave the commit and branch, scope and touched files, runtime and browser versions, synthetic test names and results, pre/post timings, schema impact, rollback commands, remaining failures and the next reproducible task. Keep session URLs, user identifiers, imported data, credentials and real conversations out of the record.
