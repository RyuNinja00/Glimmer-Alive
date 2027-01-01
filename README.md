# Glimmer Alive

**Selene development build · Companion 3.1 for Windows** · Local AI companion for adults · Evaluation release

Glimmer Alive gives a local Muse Glimmer model a consistent character, editable memories, a journal and an animated 3D avatar. A user can correct a remembered detail, ask for its source, revisit a shared project or give the character room to develop a personal style. The model runs on the PC. Companion has its own browser interface, storage and scheduler.

**[Download the Windows package](https://github.com/RyuNinja00/Glimmer-Alive/raw/refs/heads/main/downloads/Glimmer-Alive-Selene-Dev-Windows.zip)** · [SHA-256](https://github.com/RyuNinja00/Glimmer-Alive/blob/main/downloads/Glimmer-Alive-Selene-Dev-Windows.zip.sha256) · [Installation walkthrough](docs/INSTALL.md) · [New chat handoff](docs/HANDOFF.md)

## Fitting another person

Use **Avatar → Fit from photos → Fit a separate avatar from angled photos** for two standing views and a portrait. The new **GNM Body v4** checkbox applies a local body model to proportions and contours. An optional standing GLB adds measurements. [Full GNM setup](docs/FULL-GNM.md) adds the native body with articulated hands and fitted activewear. The head solver is independent. Reuse a matching full head result while adjusting the body. This session keeps the wardrobe, saved Selene and the separate avatar distinct. See [photo fitting](docs/PHOTO-RECONSTRUCTION.md) and [rendering results](docs/SELENE-RENDERING.md).

The studio includes a walk adapted from Bandai Namco Research Inc. under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). See [motion attribution and terms](Companion-2.5/Motion-LICENSES.txt) before redistributing this evaluation build.

## Try Selene

[Rendering and simulation guide](docs/SELENE-RENDERING.md) · [Physics tests](docs/TESTING.md#neural-cloth-and-volumetric-tissue)

Try **Fit from photos → Try the studio example → Selene Atelier → Wear Obsession teal**. Play **Walk** and switch **Draped neckline** on and off. This temporary panel has two sewn edges and a freely hanging center. Saved patterns keep their current cut.

The studio example now uses nonlinear tetrahedral tissue with garment feedback, continuous checks on moving cloth and hand contact at the pleats. On compatible hardware the browser also runs the bundled NeDO cloth network. Select **Measure 10 seconds** in Selene Atelier during a walk to check the active solver and timing. A CPU cloth path remains available.

**Selene Atelier** uses one studio figure for sportswear and fitted garments. Open the [fitting guide](Companion-2.5/AVATAR.md) to try the teal benchmark, estimate a new cut from photos, or let Glimmer design from rated examples.

**Selene VIII** includes the full Google GNM v4 reconstruction of the studio head. For your own photos, start with the quick browser fit or follow the [full local fitting guide](docs/FULL-GNM.md) in the extracted ZIP. Look for **Full GNM v4 head** and the portrait error in the status. Compare the jaw, eyelids and ears in a rotated clay view. The fitted character wears the captured outfit. The wardrobe uses its own editable model. Select the bundled Selene, open **Avatar → Fit from photos** and choose **Try the studio example**. The five reference views depict a fictional adult. The included example runs offline without the vision pack. Use **Close-up** to see blinks and expressions. Select **Walk in place** to check full-body motion. Enable the avatar in Chat to use this model there for the current session. **Return to wardrobe** restores the editable character.

**Selene V** adds a rotatable, photo-colored full body mesh with a GLB export, plus an animated fit that preserves her wardrobe. Start with front and side photos, then add a rear view, a straight portrait and a close left profile. [GitHub source review and limitations](docs/PHOTO-RECONSTRUCTION.md). For automatic measurement with the Windows ZIP, place [Selene-Vision.pack](https://github.com/RyuNinja00/Glimmer-Alive/raw/refs/heads/main/Companion-2.5/avatar/Selene-Vision.pack) beside **Install.cmd** before installation. The source tree includes it. Choose **Avatar → Fit from photos** on the bundled Selene. Preview the estimated shape and adjust the sliders. See [photo directions and privacy](Companion-2.5/AVATAR.md#fit-from-photos).

**Selene III** brings her shoulders inward, refits the wardrobe and adds a smoother in-place walk. Try **Full length**, then switch between standing, walking, leaning and reaching. See the [17-project source review](docs/AVATAR-RESEARCH.md) for the implementation, code credits and next experiments.

Use a **fresh installation folder** and a disposable profile for evaluation. Open **Avatar**, rotate the preview and compare **Close-up**, **Portrait** and **Full length**. Leave **Auto** on for gaze shifts and timed expressions. The Waves hairstyle follows the head with a short delay. Choose an expression or use Auto, then try a new hairstyle, garment or custom panel. Selene is a 30-year-old fictional character with a skinned body, textured face, independent eyes, procedural jewelry and an editable wardrobe. The model label has no effect on the name of your companion.

This branch retires Mira. Existing wardrobe records keep their identifiers. Some older cuts and hairstyle names now select the closest available fitted pieces. Former garment-specific construction controls need new patterns. Read [the fit and migration notes](Companion-2.5/AVATAR.md) and [model provenance](Companion-2.5/AVATAR-SOURCES.md). Local tests use a simulated Windows account. Native Windows, live voice and your GPU still need evaluation.

## Try the 3.1 preview

In **Chat**, ask “Send me a link to something I’d like” or choose **Find me a link** and send the draft. Edit the proposed keywords and choose **Search once**. Use **Chat only** to skip the tool or **Cancel** to dismiss the proposal. Try `/search Perseverance rover` for a specific subject and `/recommend` for another suggestion.

With learning and adaptation enabled, Glimmer can use current, explicit interests and recent topic feedback. Try a note like “I enjoy mechanical puzzles.” **More on this topic** and **Less on this topic** guide later suggestions. Press the same button again to undo. With no interests available, Glimmer can suggest a general topic.

Search sends the approved keywords to Bing and English Wikipedia and contacts public result sites to check links. These services see your IP address. Glimmer uses search excerpts and can make mistakes. Review destinations before opening them. To opt out, select **Privacy → Disable web searches and online recommendations**. Ordinary Chat works offline with a local model.

Try “Calculate 18 * 7” for local arithmetic or “What is 15 percent of 220?” to review the expression Glimmer proposes. Optional Workshop requests such as “Summarize WorkshopDemo.csv” require setup and a matching file in the Workshop Inbox.

## Tune response style

Try saying “I’m proud of finishing my project but exhausted.” Open **Together → How we talk** to see the character’s changing tone. In Chat, use **Response fit** under an eligible reply to say what you wanted. Try “I feel lonely. Distract me.” Compare with “I feel lonely. Just sit with me.”

Choose a style for each situation or enable automatic use of repeated preferences. Automatic use starts off. Chat learning stays local and changes neither model weights nor device permissions. This build is for evaluation. [The previous Windows release](https://github.com/RyuNinja00/Glimmer-Alive/releases/tag/v3.0-preview.1) remains available.

## Try Freeform clothing

Select **Avatar → Design from scratch**. Glimmer can draft an outfit from a blank surface, place individual corners, wrap asymmetric panels onto a body or limb and add contrasting layers. Edit the drawing, save the look or transfer its pattern. On imported VRMs, body and face edits can work without named morphs. Available regions and fit depend on the exported rig and mesh.

For autonomous designs, enable **Let Glimmer invent and replace panels on her own** in **Freehand pattern studio**, allow **Free face & body** if desired, enable the avatar in Chat, select **Let Glimmer decide when** and save. Read the [controls and example request](Companion-2.5/AVATAR.md#create-an-outfit-from-a-blank-pattern).

Install into a **new, empty parent folder**. The app and launcher keep their 2.5 names. Keep the [original 2.5 package](https://github.com/RyuNinja00/Glimmer-Alive/tree/main/downloads) intact. This preview passed native Windows checks with local Glimmer, WebGL 2 and generated profiles. The [test record](docs/TESTING.md#native-windows-verification) covers public VRM samples and remaining limits. Check personal exports separately.

## Check this PC

To test the download before installing, extract the complete ZIP into a writable folder. Run **Check this PC.cmd** there. It tests a temporary installation with generated data and a separate browser profile. When private Studio, local weights and GPU headroom are available, it also loads Glimmer and attempts two fresh designs. Read the resulting **Glimmer-PC-*.txt** file for passes, failures and skipped checks. It stays on the PC. See the [Windows test guide](docs/INSTALL.md#test-this-pc-before-installation).

## First launch

1. Install [Unsloth for Windows](https://unsloth.ai/download/windows) in its usual location. Obtain a compatible local Muse Glimmer 1.5 GGUF separately. See [requirements and model choices](docs/DEPENDENCIES.md).
2. Extract the entire Windows package into its own folder. The green **Code → Download ZIP** source archive also works. In that case enter the folder containing `Install.cmd`.
3. Run **Verify.cmd**. Use **Configure model.cmd** to select a local GGUF if needed. Run **Doctor.cmd** to check the installation. Neither verification nor diagnostics starts a model.
4. Run **Install.cmd**, choose a private, writable destination outside the extracted source, and type `INSTALL`. Open **Start-Companion-2.5.cmd** in the destination. Already running Glimmer on port 8888? Use **Companion-2.5 → Start Studio.cmd** instead.
5. Try [the first-session checklist](docs/INSTALL.md#first-session-checklist). Choose **Quit Companion** to stop the local session.

The ZIP includes the app, a Windows installer, bundled avatar renderer, Selene starter model, documentation and tests. It uses the installed Studio environment. It contains no model weights, personal profiles or access keys. Companion runs without Workshop, Marinara, SillyTavern, a paid avatar host or a device. Optional live Handy use communicates with vendor services.

## What works today

| Area | Try this |
| --- | --- |
| Chat and memory | Save a preference, start fresh, ask about it, then inspect or correct the supporting note. |
| Character and relationships | Edit the adult character, tune conversation style, link significant moments and review proposed changes. |
| Journal and initiative | Track plans separately from outcomes. Opt into weekly suggestions, callbacks or in-app check-ins within quiet hours. |
| Avatar | Load Selene or import a VRM. Ask for a new outfit, export a fabric pattern, pin eye color or let Glimmer choose some details. |
| Speech | Listen with a local voice or dictate a draft and review it before sending. |
| Scene and Intimacy | Keep fiction separate from Chat. The private room uses a temporary exchange. Optional device controls start locked. |
| Privacy and recovery | Use separate profiles, review stored data, export a passphrase-protected recovery copy or restore a same-account backup. |

## Choose your guide

| I want to… | Start here |
| --- | --- |
| Install, upgrade or switch back to RC2 | [Install](docs/INSTALL.md) · [Dependencies](docs/DEPENDENCIES.md) |
| Learn the controls | [Feature inventory](docs/FEATURES.md) · [Full user guide](Companion-2.5/README.md) · [Avatar](Companion-2.5/AVATAR.md) |
| Back up, recover or troubleshoot | [Operations](docs/OPERATIONS.md) · [Privacy and data map](docs/PRIVACY.md) |
| Understand optional device behavior | [Handy Adaptive](Companion-2.5/BEHAVIOR.md) · [Security](SECURITY.md) |
| Continue development | [Handoff](docs/HANDOFF.md) · [Architecture](docs/ARCHITECTURE.md) · [Contributor instructions](AGENTS.md) |
| Pick the next task | [Goals](docs/GOALS.md) · [Roadmap](docs/ROADMAP.md) · [History](CHANGELOG.md) |
| Reproduce checks or package a build | [Testing and release](docs/TESTING.md) |

## Release confidence

The earlier 2.5 release was exercised with Glimmer 1.5 in local Unsloth Studio on a 12 GB RTX 4070 Ti. The browser and model shared the GPU with little headroom. The developer runs used synthetic profiles, a bundled character, generated import fixtures and simulated device endpoints. A real user-created VRoid model, physical device behavior and a month of everyday use still need evaluation. See [test results and limitations](docs/TESTING.md).

This is the Companion project. [Glimmer Assistant / Workshop](https://github.com/RyuNinja00/Glimmer-Assistant) is an optional separate project. The upstream device engine is [Handy Adaptive](https://github.com/RyuNinja00/handy-adaptive). See [source notices](Companion-2.5/NOTICE.md) and [attribution](Companion-2.5/ATTRIBUTION.md). This repository does not grant a new blanket license for bundled or external work.
