# Data map and privacy controls

**Studio body** stores size, width, vertical position, fullness, spacing and the movement switch under studioShape in the local wardrobe. Reset body restores their defaults. These controls are separate from garment JSON, ratings, design prompts and profile memory. Transferring a silhouette to the studio clears the selected photos. The estimate stays in the current preview until you save it or change a body control. The skin shader uses temporary statistics from the studio portrait. It does not write a skin map or copy identifying marks from photographs.

**Selene Atelier** reads garment references in the browser. Local JSON exports contain dimensions, color and optional construction choices. The Like and Dislike controls explicitly save up to 12 rated designs in the protected wardrobe alongside the optional automatic styling switch. Clear ratings to remove them. Remove exported JSON separately. Model design requests include the brief, choices, color and summary of preferences, including the construction of a similar liked design if available. The existing notes option controls additional preferences. The automatic studio opt-in also enables a short description of the worn design in appearance context. Photo pixels, local filenames and mesh arrays stay out of the prompt.

**Full GNM** adds two explicit exports. A .selene-source contains the decoded close-ups at preview resolution. A .gnmfit contains facial geometry, fitted coefficients, projections and image digests. Keep both private. Neither is sent to the chat model or saved to the profile. Clear photos releases the active set and cannot delete external files. Delete exported copies and backups separately. The [setup command](FULL-GNM.md) downloads dependencies, Google code and models. Fitting runs locally.

[Home](../README.md) · [Recovery instructions](OPERATIONS.md#profile-maintenance) · [Report a concern](../SECURITY.md)

The server binds to loopback and expects a private per-launch credential. Keep the full browser URL on the machine. Code running as your Windows account, a browser extension or an inference service you choose to run may have access to local data. Do not publish your console output or use a forwarding proxy to expose the service.

## Reference photos

**Fit from photos** is separate from the fabric sampler. The installed page reads selected images in memory. It fetches a local vision bundle on demand and passes resized bitmaps to a dedicated worker. The worker cannot make external network requests. The app sends no photos, names, image metadata, silhouettes or landmarks to the server or language model. Close the tab or choose **Clear photos** to release the references. The installed app discards selected bitmaps and measurements on model change or leaving Avatar. If you selected **Animate reconstruction**, the derived mesh and texture copies remain visible in the enabled avatar dock for the session. **Return to wardrobe**, **Clear photos**, changing models or reloading frees those assets. Temporary graphics memory is managed by the browser and driver.

**Try the studio example** reads bundled fictional artwork and precomputed measurements locally. Loading it replaces the current input selection. New photos never overwrite that example.

**View 3D reconstruction** uses the images in the browser to color the surface. **Export GLB** intentionally includes recognizable face, hair and garment colors as vertex data. Anyone with the file can view the likeness. The GLB is separate from the protected wardrobe. Clear photos also releases the projected face texture and reconstruction data. Downloads already saved to disk remain there.

Previewing a fit produces a bounded set of named numeric offsets, including optional shape corrections derived from 96 facial locations and 27 body levels. Saved looks, previous saves, favorites and history can retain those settings inside the existing protected wardrobe. The numeric map is excluded from style prompts and Chat appearance. **Export fit** creates a plain JSON file in Downloads. Treat it as personal information. Removing the active fit does not erase previously saved copies.

## Search and recommendation privacy in 3.1

Only Chat can offer an online search. Review every word in the editable query, including terms inferred from your interests. **Search once** contacts Bing and English Wikipedia with that query. Result checks contact candidate sites directly, including some sites that may be filtered out later. These services receive your IP and ordinary network metadata. Cancelling cannot retract a request already sent. Opening a result uses your normal browser settings. **Privacy → Disable web searches and online recommendations** prevents new searches. Previously saved links remain visible.

The local model can propose terms from eligible, active stated or pinned interests when Chat learning and adaptation are on. It can also use simple topic votes in the most recent 80 turns of the same Chat context. A fresh context stops reuse of previous votes. It can still use eligible saved interests. The transcript stores the request, approved query, reply, displayed links and feedback. Treat backups and exports as private. Tool turns are excluded from ordinary learning and conversational recall. Scene and private-room messages cannot run these tools.

## Response feedback in 3.0

The protected profile stores reaction levels, response categories on eligible history rows, choices and dated turn identifiers. The planner uses at most twelve matching events per situation and considers only the last 45 days. Older entries can remain in a saved file until replaced or cleared. These records are included in protected backups. Scene and private-room content do not train these preferences.

Use **Together → How we talk → Reset tone & patterns** to remove the current blend, pending signals and per-turn response labels. Saved styles have individual Reset controls. A fresh Chat, hiding an excerpt and context-invalidating changes clear pending evidence and tone. Original messages and older backups have separate retention controls.

## What persists

Paths below are relative to the chosen installation parent. A named profile uses `Companion-Profile-<label>` in place of `GlimmerCompanion-v2`.

| Data | Where it lives | Backup and removal |
| --- | --- | --- |
| Character, Chat and Scene transcripts, memories, journal, settings, saved room preferences and pilot records | `GlimmerCompanion-v2/state.json`. Windows-protected binary bytes despite the extension | Included in normal profile copies. Use the app’s edit, forget, history, trim and reset controls for their respective scopes. |
| Same-account backups | `backup-*.json` beside state | Windows protected. Manage separately from active data. |
| Portable recovery | `recovery-*.gc4` beside state | Passphrase protected. Store separately from the passphrase. Older copies can retain removed information. |
| Pre-recovery snapshot | `before-recovery-*.bak` | Preserves prior state on console recovery. Protect it like the active profile. |
| Imported avatar copies, current and previous looks, reference colors and confirmed cut, mappings, style settings, favorites, votes and history | `Avatar/` in the active profile | Windows protected separately. Excluded from standard backup and profile reset. Remove imported models and clear preferences in Avatar. Keep source exports for recovery. |
| Remembered Adaptive settings, preferences and learned history | `handy-adaptive.dat` in the active profile, only when enabled | Separate Windows protection. Excluded from profile backups and resets. Use **Erase saved Adaptive data**. Disabling future saving alone leaves the old copy. |
| Workshop input and output | `Workshop/Inbox` and `Workshop/Results` in the profile | Ordinary local files, separate from profile recovery. |
| User exports and originals | Chosen directories, browser downloads or source files | PNGs, scripts, exported settings and source models can be readable files. Remove or secure them separately. |

## What each action changes

- **Fresh start** changes the active context for a mode. It preserves the transcript and saved notes.
- **Forget a note** affects the active record. Original text can still exist in history, evidence, other notes, exports or backups.
- **Direct recall only** restricts unsolicited reuse. It allows deliberate recall. Hiding an excerpt also affects later prompts based on that source.
- **Stop & clear room** clears the on-page private exchange. The room also clears on exit or inactivity. The selected model has processed the text. Companion cannot erase records held by other processes.
- **Pause learning** changes later learning and reflection. Explicit settings and manual edits still work. Check-ins and appearance initiative have separate switches.
- **Profile reset** does not delete earlier backups, separate avatar or device data, other profiles, user exports or Workshop files.

## Avatar and pattern data

The protected closet keeps fitted drawings with saved looks, history, favorites and previous saves. It also keeps the automatic drawing permission, material selections and facial alignment per avatar. The application works on a local copy of the import. It leaves the source file untouched.

**Export JSON** writes an ordinary unencrypted file containing panel surfaces, color choices, pleats and drawing coordinates. Keep that download private if the design is personal. It contains no model, image, preferences or conversation. Clear avatar preferences does not remove downloads. A local style request can include existing panel geometry for revision. A fresh request omits the previous drawing. Chat receives a short appearance description without the corner arrays.

A chosen reference is decoded in the browser. Only the dominant colors, pattern estimate and optional confirmed outline are saved with that model. Remove inspiration clears this source. A chosen color, saved rationale, rating or history entry can persist after the reference or memory that inspired it is removed. Remove the corresponding look, reset the ratings or clear avatar preferences separately. The original file remains wherever you stored it.

When enabled, style planning checks current explicit clothing and color preferences on each request, sending only matching terms to the local model. It skips unreviewed or retired items, expired and restricted notes and paused learning or adaptation. The planner does not read Scene, private messages, raw conversation history, screenshots or camera feeds. A direct Chat invitation can supply the brief for that one design. The transient visible look can inform a private response. It never authorizes an external action.

## Local verification

**Check this PC.cmd** stages a disposable copy and synthetic profiles. Its temporary browser opens a separate profile with sync disabled. The optional inference stage uses the configured local model in a private Studio session. The summary file in setup contains test names, pass and skip counts, runtime and Windows build versions, a manifest identifier, GPU availability and renderer classification when available. It omits transcripts, generated text, drawings, model paths, private links and credentials. It is not uploaded. Delete the summary when no longer needed.

## Network boundaries

Chat and avatar decisions use the local inference backend. Three.js and the starter model are local. Imported VRMs must embed their buffers and images. The optional device connection and controls send authentication and request data over HTTPS to Handy services. Script synchronization also uploads motion points to the script service. The offline preview can run without a device. Studio, browsers, OS services, optional tools and model downloads have their own network behavior.

Secrets entered in free-form text can become part of a prompt or transcript. Put connection details only into their dedicated fields. If a credential is exposed, revoke or rotate it with its issuer. Remove any shared copies and consider older backups as well.
