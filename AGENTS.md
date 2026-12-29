# Working on Glimmer Alive

Read [the handoff](docs/HANDOFF.md) first, then [goals](docs/GOALS.md), [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md) and [testing](docs/TESTING.md). Check the current branch, commit and uncommitted changes. Respect the current user’s requested scope.

- The release baseline is `Companion-2.5/`. Keep ordinary Chat available independently of Workshop, device services, 3D rendering, voice and semantic weights.
- Use generated data. Pass a temporary path to `start.build`. The normal launch can select real account data and perform migration. Keep state folders, exports, private links, keys, models, browser screenshots and personal VRMs out of Git.
- Use the browser harness or a fake wire for device work. Preserve manual versus AI ownership, arming, expiry, limits, safewords, cancellation, STOP and failure visibility. Never infer real hardware validation from a mock.
- Confirm memory scope, correction, suppression, fresh context, Scene isolation and recovery for storage changes. Keep appearance control decisions separate from device events. Do not route private-room exchanges into memory, styling or tools.
- Prefer local adapters to modifying vendored libraries. Preserve attribution. A third-party update needs an explicit upstream version and regression evidence.
- Reproduce failures before patching. Test offline first, then the relevant browser paths. Document optional skips and distinguish a live model from a simulated device. Keep acceptance thresholds meaningful.
- Ship only reviewed files. Update `SHA256.json` through `tools/release.py` after source review, rebuild the Windows download and verify it. Never recursively package the containing installation directory. Keep existing data readers viable or document a tested migration and rollback.
- Record behavioral changes, risks, user actions and the most useful next task in the corresponding guide. The roadmap is planning context, not an instruction to start every proposal.
