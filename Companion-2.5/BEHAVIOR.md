# Glimmer Companion 2.5 • Handy Adaptive

Windows release candidate • December 29, 2026

**Tested with real local Glimmer 1.5 and simulated device endpoints.** No physical Handy was connected, moved or tested. A software STOP cannot guarantee a physical stop. Check the hardware directly and keep its physical stop control within reach.

## First use

1. Quit any running Companion session. In the AI Companion folder, double-click **Start-Companion-2.5.cmd**. It starts Glimmer in a private instance of your installed Unsloth Studio. 2.5 and RC2 share the protected 2.0 profile. The original 1.0 installation and profile remain separate.
2. Open **Intimacy**. Confirm that everyone involved is a consenting adult. Choose **Open private room** and **Open Handy Adaptive**. Control starts locked. Ordinary Chat, Scene, check-ins, goals, Workshop and the offline preview cannot dispatch motion.
3. End other controllers’ sessions. Use the device fields for your connection key and, for **Buffered streaming**, your API v3 Application ID. Keep credentials out of chat. Select **Test connection**. This checks connectivity and may read firmware information. It does not issue a movement command.
4. Review your speed cap, stroke floor and ceiling and unique safeword. Open **Limits, calibration, library & settings** for the idle timer, named setups, calibration, trainer library and learned profile import. Companion does not copy settings, keys or limits from another application. The offline preview has its own parameters.
5. Confirm the setup box and choose **Arm manual controls**. Before use, verify the controls and STOP with the device clear of contact, following the manufacturer's setup guidance. Review the guided calibration for your setup. Calibration can move the device. Verify the setup and limits for each session. If motion is unexpected or stopping is unreliable, stop directly and leave control disarmed.
6. Use **STOP HANDY**. After confirming the device is still, check the setup box again and select **Arm Glimmer**. Choose **Conversation**. Say what you want in ordinary language. The native first-motion confirmation is enabled by default. Once armed, new replies and enabled game or feedback follow-ups can change motion without a click for each change.
7. **Hold here** maintains the current behavior. **Slower**, **Shorter**, **Love this** and **Not this** use the original feedback controls. **Controls** returns to the full panel. For a stop, use **STOP HANDY**, the panel STOP, Escape, or send the configured safeword. **Stop & clear room** also clears the private exchange. Verify motion actually ended. Never wait for a generated answer to stop.

## What runs where

The bundled [Handy Adaptive 0.24.1](https://github.com/RyuNinja00/handy-adaptive/commit/df6a2639a8736f5ead270b76ef59f0936d606838) engine runs in a local panel. Its original index.js, synth.js, charstyle.js, style.css and manifest.json are byte-identical to the source snapshot. The host supplies one active Companion character and an optional Local Glimmer profile for character traits. No Marinara or SillyTavern process, browser extension or separate local device server is needed.

| Feature | Behavior in Companion |
| --- | --- |
| Glimmer control | Only complete private replies from the current Glimmer-armed session are interpreted. Adaptive handles high-level cues, optional prose cues, pacing, synthesis, steering and limits. No partial-token playback. Generation and network delays apply. |
| Transport | HDSP direct streaming and HSSP script sync use API v2. HSP uses API v3. Native HAMP patterns use v2 where applicable. In buffered mode, Adaptive translates patterns into streamed acts. |
| Feedback and learning | Original manual controls, games, favorites, predictive behavior, profile learning, library and profile import/export remain in the embedded engine. Manual arming excludes Glimmer replies from the engine. |
| Optional integrations | The external trainer remains a separate tool. Import its library through the live panel. Marinara image generation, a host group-chat roster, arbitrary external AI providers and custom service URLs are outside this standalone host. Browser voice is limited to local voices. Bluetooth sensor support depends on the browser, device and permissions. |
| Existing Companion | Offline motion preview, export and private conversation remain available without arming. App and data launch paths for 1.0 and the earlier 2.0 RC are retained. |

## Stop and recovery

The panel requires explicit arming, a connection check and a fresh session identifier. One controller at a time can own the device bridge in this running instance. This does not lock out other applications or machines. Switching away from the browser tab, leaving the room, closing the panel, quitting normally or exceeding the six-second heartbeat allowance revokes control and requests a stop. The original idle stop remains available. A hard crash, power loss, suspended PC, service failure or broken network can prevent software stop delivery.

The bridge rejects expired control requests and discards late Glimmer replies. If a start was already in flight, the bridge sends a stop and repeats it after outstanding requests settle. An ambiguous movement failure also disarms. If **STOP unconfirmed** appears, use physical controls immediately. Acknowledge only after checking the device directly. Reconnect and repeat the manual check before rearming. No automatic reconnect or resumption is provided.

## Privacy and data

- The model runs locally. Connection tests and live control contact Handy over HTTPS. The adapter forwards device authentication and control data to the configured official endpoints. HSSP additionally uploads motion points to the script service. Chat, profile and device credentials are excluded from the uploaded motion file.
- The application omits the connection key and Application ID from model input and saved settings. Both are session inputs. Entering secrets in ordinary text or exported files defeats that separation.
- **Keep settings & learning** is optional. The Windows account protects the separate handy-adaptive.dat file in the current profile folder. The file can include sensitive preferences, named setups, the safeword, library and learned history. Unchecking pauses saving for this visit. **Erase saved Adaptive data** removes the saved file. Close the room to clear the current panel. Normal Companion backup, restore and reset operations exclude this file. Files you export yourself are unencrypted.
- The private room keeps six recent exchanges for conversational context. Local inference and browser processes handle text in memory. Avoid sharing the console link or profile folder.

## Verification record from the 2.0 RC2 integration

| Check | Result |
| --- | --- |
| Real Glimmer in private Unsloth Studio | Muse-Glimmer-1.5-30B-Uncensored-IQ3_XXS with a 24,576-token window. A natural-language invitation produced a 60-second cue at 0.30 intensity. A follow-up asking to ease off produced a revised 0.25 cue. Simulated HSP setup, points, play and stop were recorded. Sending stop closed the room. |
| Companion browser integration | Simulated direct, buffered, script and pattern playback passed, including manual-only isolation, first-motion confirmation, feedback shortcuts, v3 calibration cancellation, an invalid range, tab hiding, Escape, a delayed reply, safewords during generation, settings reload without credentials and forced STOP failure with rearm lockout. The synthetic main profile was byte-identical afterward. |
| Companion regression and stress | 108 existing tests passed with no skips. 14 new offline bridge tests passed. The 2.0 acceptance run completed, including synthetic storage through 50,000 turns, concurrent clients, privacy checks, recovery and scheduling. The offline preview, export, retry and narrow-screen checks passed. |
| Original Adaptive suites | 3 preservation tests, 349 simulated device checks, 28 browser checks and 27 predictive checks passed. Markup, synthesis and learning scripts completed. Node 26 ran with experimental Web Storage disabled for isolation between simulated devices. |
| Remaining verification | No vendor service, physical movement, real stroke accuracy, stop latency, physical calibration, Bluetooth sensor or full external trainer and Marinara build suite was tested. A long-term owner pilot remains pending. |

To rerun local regression checks with the installed Studio environment, run **Check.cmd** in the Companion-2.5 folder. The Handy-specific tests use fake transports only. The live model and browser development harnesses are separate from the installer. For a clean install from the ZIP, extract it into its own folder, use **Verify.cmd**, then **Install.cmd**. Quit Companion before switching launchers.
