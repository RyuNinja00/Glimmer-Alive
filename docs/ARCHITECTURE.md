# Architecture and maintenance map

[Handoff](HANDOFF.md) · [Validation](TESTING.md) · [Privacy](PRIVACY.md)

The shipped runtime is under `Companion-2.5/`. Modules below are relative to it. There is no JavaScript build pipeline for the running app. The browser loads local JavaScript, CSS, a bundled renderer and a starter VRM from a Windows Python server.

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
| `avatar/view.js`, `avatar/design.js`, `avatar/make-mira.mjs` | VRM rig, animation, fit preview, geometry, material choices, pattern drawing and original procedural character source. |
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

## Appearance pipeline

- `avatar/studio.js` derives choices from the loaded rig and materials. It excludes fixed fields and excludes preview-only fields during automatic styling. It sends a bounded catalog and preference summary to `style_plan`.
- `atelier.plan` constrains the response to supplied options and a short rationale. It retries invalid structure once. The browser verifies options before applying. The model receives no executable asset path or rendering API.
- `atelier.description` filters appearance fields. The transient `_visual` value is removed in a `finally` block before a main profile save. A private reply can read the current description. Private dialogue cannot feed the style scheduler.
- `/wardrobe` uses an independent lock and revision. Settings live in `Avatar/looks.dat`. Imported bytes use a content-derived ID and protected storage. Validate self-contained files, reject linked resources, test missing shapes and verify a rejected import retains a usable previous look.
- Three.js r169 and adjusted local add-on imports are bundled. The custom VRM adapter uses common humanoid bones, expression bindings and compatible shape keys. It does not implement every VRM extension. The generator is developer tooling. Running it writes the bundled model file, so inspect the output before changing the manifest.

## Private and device boundaries

`closeness.private` requires an adult session and bounded room history. Live execution is a separate route. The browser and server validate the ownership ticket around generation. The gateway limits destinations and methods, tracks outstanding work and can revoke a lease while generation is busy. Manual control must stay independent of AI control. A lost response can mean a command was delivered. Stop failures must remain visible to the user.

Treat the five upstream engine files as a pinned dependency. Keep integration changes in the host and bridge where possible. Distinguish root `synth.js` from `adaptive/synth.js`. Each has a separate role. [Device guide](../Companion-2.5/BEHAVIOR.md) describes supported transports and failure handling.
