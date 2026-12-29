# Testing and release guide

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
| `test_roadmap.py` | 46 | Recall, adaptation, proposals, privacy and reliability |
| `check.py` | 25 | Core behavior, transport, error cases and optional Workshop integration |
| `test_handy.py` | 14 | Offline device bridge, ownership and failure paths |
| `test_avatar.py` | 12 | VRM structure, protected storage, stale revisions, planner, appearance context and routes |

To isolate one group, run the file directly using the same interpreter and flags. For example, `& $py -I -B -X utf8 .\Companion-2.5\test_avatar.py`. `acceptance.py 13` runs the memory accuracy and 10k timing case. Use `Long check.cmd` and `Learning checks.cmd` for additional synthetic exercises. Inspect `Scene checks.cmd` before running because it loads a real model.

## Browser suite

Developer-only setup needs Node.js, npm and a Playwright browser. The reference Playwright version was 1.66.1. Use a project-local or isolated installation. These installation commands require network access. The browser tests use a temporary profile and local server.

```powershell
npm install --no-save --no-package-lock playwright@1.66.1
npx playwright install chromium
& $py -I -B -X utf8 .\tests\browser\run.py all
```

Select `navigation`, `media`, `avatar`, `imports` or `device` instead of `all` for a single test. The harness substitutes synthetic responses by default, captures screenshots in a temporary working folder and discards it on exit. WebGL 2 is needed for avatar cases. The device adapter is replaced with a simulator and the hardware transport constructor is blocked. A failing test can display ephemeral connection information. Redact output before sharing.

| Case | Important assertions |
| --- | --- |
| navigation | Tabs, narrow layout, drafts, failed operations, retry, pilot and settings |
| media | Local preview, file export, interrupted playback and denied microphone |
| avatar | Model loading, invalid file retention, outfit and shape changes, fit poses, fabric PNG, rating, fixed field, reload, auto-change, undo and reset |
| imports | Generated textured VRM 0.x and 1.0, linked media rejection, material mapping, large-texture reduction, whole model selection, initiative and graphics failure |
| device | Simulated ownership, motion requests, STOP, limits, hidden tab, late response, credential exclusion and appearance isolation |

### Optional live inference

Quit Companion and unload competing GPU workloads first. Run one command at a time. Each loads a temporary private Studio session. The second uses a real model and simulated transport only. Do not enter actual device credentials. Model choices vary, so record the response fields on failure before attributing a regression.

```powershell
& $py -I -B -X utf8 .\tests\browser\run.py avatar --live
& $py -I -B -X utf8 .\tests\browser\run.py device --live
```

## Evidence at publication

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

The first command regenerates the reviewed hashes and Windows ZIP. Packaging tests fresh and repeated installations, sentinel profile preservation, refusal to replace changed code, damaged VRM and device assets, and installed avatar and bridge units. The second rebuilds into a temporary folder and compares archive bytes and the SHA-256 receipt. Fixed timestamps and sorted entries reduce variation. Compression libraries can still affect byte equality. The manifest protects installed files. The separate digest covers the downloadable package.

4. Check the archive contents and download links. Never use a recursive ZIP of an installation. Exclude credentials, user models, personal state, device data, exports, logs and browser artifacts. Update [handoff](HANDOFF.md) and [change history](../CHANGELOG.md). Use a focused commit and preserve existing remote changes.
