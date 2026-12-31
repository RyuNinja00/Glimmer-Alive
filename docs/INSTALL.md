# Install the Selene development build

For the built-in example use **Avatar → Fit from photos → Try the studio example**. For full local fitting of your own images, keep the extracted package, install the optional vision pack as described below and see [Setup-GNM and Full-GNM](FULL-GNM.md). The two commands and their tools run from the extracted folder. Ordinary Chat and the example do not require them.

[Home](../README.md) · [Dependency list](DEPENDENCIES.md) · [Troubleshooting](OPERATIONS.md)

These instructions assume a single Windows user and a local browser on the same PC. Allow time and disk space for the model download and Studio installation. The small application archive contains neither of those.

## If you already have Companion

1. In the existing app, open **Privacy** and make a portable recovery copy. Retain the generated file and passphrase separately. Read [what a recovery copy excludes](PRIVACY.md). Close with **Quit Companion**.
2. Keep the original 2.5 working copy and choose a **new empty parent** for this branch, for example a dedicated folder in your local application data. The installer refuses to overwrite different code. The app folder and launcher retain their 2.5 names. Look for **3.1 · Preview** in the running sidebar. Start with Neutral test for disposable data.
   - On the **same Windows account**, to continue your character, quit both versions first. Copy the protected profile folder into the new parent while its destination is still absent. Keep the original unchanged. Use `GlimmerCompanion-v2` for the main profile or the corresponding `Companion-Profile-<label>` for a separate character. The profile may contain private preferences, backups and device settings. Keep this copy private. Do not merge two profile directories.
   - For a different account use [portable recovery](PRIVACY.md). The main recovery file excludes the Avatar directory, external Workshop files and separate device files. Reimport original avatars on the destination. There is no automatic cross-account transfer of the closet.
   - Roll back by quitting the preview and opening the original launcher in the original parent. Work in the copied profile stays separate. Do not replace your old profile or closet with the preview folder.
3. For RC2, select the existing parent that contains `Companion-2.0-RC2` and `GlimmerCompanion-v2`. Installation adds a sibling `Companion-2.5` folder and launcher. Existing RC2 and 2.5 share conversations and settings. After quitting 2.5, the original RC2 launcher can read the same profile and ignores the separate avatar store.
4. For version 1.0, install beside the old data. When the new primary state is absent, first launch checks earlier profile folders in the parent and the Windows local and roaming application data folders. One adjacent profile can be copied automatically. If asked, pick the correct source or type `NEW`. The original stays separate. Version 1.0 will not see later edits.

For a blank test, use **Neutral test.cmd** after installation. To keep a new identity permanently separate use **Separate profile.cmd** and reuse its label on every launch.

## 1. Prepare Windows and Glimmer

1. Install [Unsloth for Windows](https://unsloth.ai/download/windows) with the default locations. Open it once and finish its setup. Let it install the local GGUF runtime. Verify a model can load before troubleshooting Companion.
2. Use a trusted Muse Glimmer 1.5 GGUF you have permission to use. [Model selection](DEPENDENCIES.md#model-selection) covers the tested filename and alternatives. Keep the file outside the program and Git folders. If you intend to use private Studio, close or unload the model in your ordinary Studio session first.
3. Use a modern Edge or Chrome installation. Enable hardware acceleration for WebGL 2 if you want the avatar. Text chat can run without 3D.
4. A dedicated NVIDIA GPU is needed for the private and direct GPU launchers on this build. For limited graphics memory use a model already working in shared Studio, or try direct CPU with sufficient system memory. No separate avatar editor is required.

## 2. Obtain and verify the package

Download the [Windows ZIP](https://github.com/RyuNinja00/Glimmer-Alive/raw/refs/heads/main/downloads/Glimmer-Alive-Selene-Dev-Windows.zip) and choose **Extract All**. For example, extract to `Downloads\Glimmer-Alive-Setup`. Do not run the launcher from inside a compressed folder.

For the dedicated Windows ZIP, compare this PowerShell result with the [published digest](https://github.com/RyuNinja00/Glimmer-Alive/blob/main/downloads/Glimmer-Alive-Selene-Dev-Windows.zip.sha256). GitHub’s source archive has different contents and a different hash.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath "$HOME\Downloads\Glimmer-Alive-Selene-Dev-Windows.zip"
```

Leave `selene.vrm.xz` and `head-data.js.xz` inside the extracted package as supplied. The ZIP uses lossless XZ compression for the wardrobe model and head data. Both verification and installation use Python’s built-in lzma module and check the original bytes. The repository and installed app keep the ordinary uncompressed files.

In the extracted folder, run **Verify.cmd**. Expect `Verified files: 117` for this build. This checks the application and launcher against `SHA256.json`. It detects changed files. It cannot authenticate a replacement manifest or an untrusted download. On a mismatch, obtain a clean copy from the intended repository.

### Optional photo fitting

The fictional **Try the studio example** scene ships with the dev ZIP and can be animated immediately. Open **Avatar → Fit from photos → Try the studio example**. Allow a few seconds for the first local fit. Confirm **GNM v4 head** and a portrait error appear. Check **Close-up**, walk, then **Return to wardrobe**. The bundled head requires no extra installer, CUDA toolkit, WSL or JAX. Add the optional pack to analyze your own photos.

Place [Selene-Vision.pack](https://github.com/RyuNinja00/Glimmer-Alive/raw/refs/heads/main/Companion-2.5/avatar/Selene-Vision.pack) next to **Install.cmd** before a fresh install to use automatic photo measurement. The installer checks it separately and copies it into the app. The full repository already includes it. If this build is already installed, place the file beside **Start-Companion-2.5.cmd** in the destination folder. You can also select it for one session after clicking **Analyze photos**. The browser checks its contents before use. Manual sliders and importing a fit from the standalone Selene viewer work without the pack.

## 3. Set the model

**Shared Studio users** can skip local file configuration if the desired Glimmer GGUF is already loaded in Studio at `127.0.0.1:8888`.

For other modes, run **Configure model.cmd** from the extracted setup folder. In File Explorer, select the GGUF and choose **Copy as path**. Paste that path at the prompt. Check the displayed filename before typing `SAVE`. The helper checks the GGUF file header and writes only the current Windows user’s `GLIMMER_GGUF` environment variable. Sign out of Windows and back in for other programs to see it. The setting affects every Companion installation that reads this variable. Cancel with Enter to keep the current value.

For a one-session test instead, run these commands after installing, from the destination parent in PowerShell. Substitute your actual file.

```powershell
$env:GLIMMER_GGUF = 'D:\Models\Your-Muse-Glimmer-1.5.gguf'
& '.\Start-Companion-2.5.cmd'
```

The legacy fallback is an R-drive path. You do not need an R drive. Set the variable or use shared Studio. To remove the persistent setting later, open Windows **Edit environment variables for your account**, remove `GLIMMER_GGUF` or restore its previous value, then sign out and back in.

## Test this PC before installation

Use the newly extracted setup folder. Run **Check this PC.cmd** there. The check needs the default Unsloth Studio Python environment, Windows account protection and a local Edge or Chrome installation. The browser check requires WebGL 2. It works without Node.js, npm or a separate test browser download. Leave the command window open.

1. The tool verifies the application manifest, stages a temporary installation, repeats the install over a generated profile and checks account encryption. It runs the standalone test files in that temporary copy. Workshop and optional semantic search can be skipped.
2. A separate, temporary browser profile sends a synthetic Chat message, tests a generated wardrobe, rejects a crossed drawing, transfers a pattern to a generated skinned VRM, checks fixed eyes, reshapes the nose and waist, visits five poses and verifies the saved result after reload. An unknown renderer or software fallback is marked **SKIP** for hardware confirmation.
3. If the offline checks succeed, the tool attempts a temporary private Studio session with the configured GGUF. The same GPU admission checks apply to this run as to the private launcher. A missing backend, busy GPU or missing local GGUF leaves the live step skipped. The test does not borrow the model in an existing shared session. It never closes another session or sends a physical device command. Model loading and generation can take several minutes. To run only the offline part, use the Studio Python executable with `-I -B -X utf8 tools\check_pc.py` from setup.
4. Review **Glimmer-PC-*.txt** in the extracted folder. **FAIL** means a check failed. **SKIP** identifies incomplete hardware or live verification. A passing offline run alone does not establish live compatibility. Unit test groups list their own optional skip counts. If the model fails to follow the drawing or appearance request, the corresponding step fails. Run **Doctor.cmd** for installation problems. Share only the summary file if you want help interpreting results.

The tool leaves an existing installation and its profiles in place. Its synthetic files, temporary service and separate test browser are for this check only. It does not load your own VRM. Confirm its fit separately after installation.

## 4. Check the prerequisites and install

Run **Doctor.cmd** in the extracted setup folder. A mandatory **MISSING** result needs repair. **CHECK** identifies a capability that may be optional for your chosen mode. Shared Studio can work even if Doctor cannot find a private GGUF or there is too little free GPU memory for a second copy. See [dependencies](DEPENDENCIES.md) for the files checked.

Run **Install.cmd**. Press Enter to accept the default `%USERPROFILE%\Documents\ChatGPT\AI Companion` or supply a writable, private folder outside the source checkout and any synced or shared folders. If Documents is synced, consider `%LOCALAPPDATA%\Glimmer Alive`. Paste the expanded absolute path from Explorer at the prompt. Type `INSTALL` to continue.

The installer stages and verifies the 87 listed files, then adds the app and launcher. It leaves existing versions and profiles intact. Repeating installation verifies an identical destination. Keep the extracted setup folder for Doctor, model configuration, the complete documentation and verification. The application itself runs from the destination.

## 5. Choose a launch mode

| Situation | File to open | Expected behavior |
| --- | --- | --- |
| First trial with compatible NVIDIA hardware | `Companion-2.5\Neutral test.cmd` | Private Studio and temporary data removed on normal exit. |
| Regular use with a dedicated Studio process | `Start-Companion-2.5.cmd` in the parent | Private loopback port and temporary Studio account. Saves the main Companion profile. |
| Glimmer is already running in Studio | `Companion-2.5\Start Studio.cmd` | Shares the authenticated local session and leaves it running on exit. |
| Studio backend fails but llama.cpp works | `Companion-2.5\Start GPU.cmd` | Starts the installed llama-server directly with the configured file. |
| GPU unavailable | `Companion-2.5\Start CPU.cmd` | Uses CPU inference, an 8,192-token window and shorter responses. |
| Second persistent character | `Companion-2.5\Separate profile.cmd` | Uses a separate label and private Studio. Labels allow 1–32 letters, digits, underscores or dashes. |

Keep the console open. Wait for the browser. If it does not appear, paste the complete private link printed in the console into a browser on the same PC. The fragment after the hash grants access. Keep it private. The app has no login service or background task that starts with Windows.

## First-session checklist

1. Confirm **3.1 · Preview** appears in the sidebar. In **Privacy**, check the active model, inference mode and context. If the profile is unfamiliar, quit before typing anything personal.
2. In Chat try “My favorite snack is hazelnuts.” Inspect **Memories**. Start a fresh Chat and ask “What is my favorite snack?” Check the cited memory if offered. Correct or remove the test detail afterward. Clearing the transcript is separate.
3. In **Avatar**, wait for Selene, the new starter. Click **Full length**, then **Surprise me**. Save an outfit and enable the checkbox to display it in Chat. The [avatar walkthrough](../Companion-2.5/AVATAR.md) covers VRoid imports, consent settings for changes and rollback.
4. In **Character**, set the name, personality, interests and limits. Use **Journal** for weekly proposals and callbacks. See [opt-in settings](OPERATIONS.md#initiative-and-quiet-hours).
5. Choose **Quit Companion**. Restart in the same persistent mode to confirm saved preferences. A neutral trial intentionally forgets its data. No device connection or private-room test is needed.

## Uninstall

Quit, retain any wanted recovery files, then remove only the installed `Companion-2.5` directory and its matching parent launcher. Keep `GlimmerCompanion-v2` if you use RC2. Named profiles, recovery files, Studio, browser data, exported PNGs and downloaded model files have separate lifecycles. Removing the program leaves them in place.
