# Companion 2.5 · Avatar guide

**Windows · December 29, 2026**

## Start here

1. Quit any running copy using **Quit Companion**. Open **Start-Companion-2.5.cmd** in the AI Companion folder. The launcher starts a private local Unsloth Studio session with the installed Glimmer 1.5 model. Keep its console open.
2. Open **Avatar**. The original adult starter, Mira, is ready to try. Your character name, voice and memories stay with your profile. Drag the model to rotate it, or use Full length and Fit preview.
3. Try “Dress for a walk in my garden. I love forest green and embroidered ferns. Pick the rest.” Press **Surprise me**. Glimmer explains its choice below the buttons. **Save look** sets the default for this model. **Undo** steps through up to 20 changes in this session. Save after undo to make it stick.
4. Turn on **Show in Chat, Scene and Intimacy** to display the avatar beside conversations. Set Expression to Auto to follow Companion’s mood. If a chosen expression stays on screen, return to Auto and mark it Fixed.
5. Open **Personal style** to choose when Glimmer can change the look. The default is manual. For a first test try **When invited in Chat** and write “Pick an outfit for our sunset walk.” The answer comes first. The separate styling request may take another few seconds, and the next message uses the applied look.

The original portrait and conversation features remain available with the avatar off. This build uses local browser graphics, the existing Windows and Studio environment and the local model. It requires no Voxta, Marinara, companion-desktop, VRoid account, additional chat server or cloud rendering service. Workshop and the existing device controls retain their own setup.

## Give Glimmer creative freedom

| Setting | Effect |
| --- | --- |
| Free | Glimmer can choose the detail in a preview or an automatic change. |
| Preview | Glimmer can propose it through Surprise me. Automatic changes leave the field alone. Body and eye adjustments start here. |
| Fixed | Glimmer receives the current value as context. The field is excluded from the editable choices. You can change it yourself. |
| On opening Chat | One opportunity per page load, including a refresh. Requires a saved or default look, an enabled avatar and an idle Chat. |
| When invited in Chat | Recognizes direct phrases such as “change your outfit”, “dress up”, “pick a look” and “try on”. This is phrase matching and can miss indirect requests. |
| Every 3 Chat replies | Gives Glimmer an opportunity to choose after three successful Chat replies. A familiar choice may stay the same. |

Automatic choices save immediately. To revert, open Avatar, press Undo, then Save look. Keep a favorite of any baseline you care about. Drafts, unsaved changes, hidden tabs, Scene, an open private room and active device control suppress automatic styling. Model generation uses the same local inference queue as conversation. An unavailable or invalid option gets one retry. An invalid plan leaves the previous look on screen.

**Teach preferences.** Rate a feature such as Fabric with **Like** or **Less often**, or rate a group of details with **Whole look**. Separate controls let you favor your tastes, Glimmer’s recurring choices, a balance or experimentation. Glimmer’s recurring details come from the last 12 remembered choices on that model. Fixed fields are excluded. Glimmer is given those trends, your recent ratings, the current look, mood and the three most recent looks. These are prompt preferences, with no model retraining. Turning off character learning stops new automatic choice history. Explicit ratings and saved looks are separate.

**Keep or clear.** The album retains up to 36 favorites and 24 recent Glimmer choices across the profile, displayed per model. Oldest entries roll off first. Select **Try on** to preview a previous look. You can remove individual entries, reset ratings, forget style history, or clear avatar preferences. Favorites can retain their saved explanations until you remove them. The character’s existing profile and conversation memory have independent controls.

## Bring in your own VRoid model

1. Keep an editable backup of your own adult character’s .vroid project. Export a self-contained VRM 1.0 with embedded images. A compact export with separate named clothing, hair and iris materials is easiest to customize. Prefer 1024 or 2048 pixel textures while sharing the GPU with Glimmer.
2. Choose **Import VRM**. The file limit is 64 MiB. A normal humanoid rig with a head and hips is required. The importer checks embedded resources, metadata and scene complexity. Use trusted files. A corrupt asset, unusual shader or unsupported compression can still fail. Leave your source files intact.
3. Check **Fabric material**. Choose the shirt or dress material manually if the automatic match misses it. Leave fabric alone disables that treatment. Save changes before switching materials or models. An atlas that combines skin with clothing may tint both. A separate fabric material avoids that problem.
4. For different cuts, export the same person in several outfits. Give each export an individual name under **Complete VRoid outfits**. Clear the name and press **Set name** to withdraw it. With at least two named models, use **Let Glimmer pick a model**. You confirm a whole-model swap because it can replace even fixed features. Use Previous model to return. Switching keeps the camera and any compatible expression and pose.
5. **Fabric designer** makes a 1024 × 1024 PNG locally. Choose a motif, thread, placement, scale, border and variation. The starter has independent clothing and trim. The tile can be exported for use as a fabric layer. It is not a fitted VRoid clothing template. Additional cuts require prepared mesh geometry or another exported model.
6. Inspect **Fit preview** in stand, sit, lean, walking and arms-raised positions. Check both ends of every slider or preset. The starter adjusts several body and garment dimensions together. Other files can expose compatible named morph targets, head width and detected iris materials. Check the author’s clothing shapes before making imported controls Free. These previews use a rig and simple fitting rules. They cannot guarantee collision-free cloth on every body.

The editor reads VRM exports, with basic legacy VRM 0.x support. It leaves .vroid projects untouched. It cannot recreate every source slider, generate arbitrary garment geometry or write an edited .vroid project. Rendering uses bundled Three.js r169 and Companion’s own rig and expression adapter. Custom toon shaders, spring hair, unusual bone orientations and nonstandard expressions can differ from VRoid Studio. Gaze, blinking, breathing, expressions and speech movement depend on the available rig. Windows audio drives approximate mouth opening. Browser speech uses a timed fallback. Glimmer receives the applied appearance fields as text. It has no camera or visual inspection of the canvas.

## Privacy, resources and rollback

* Avatar data is under **GlimmerCompanion-v2/Avatar** for the main profile. Other named profiles use their own folders. Imported copies and settings are protected with Windows user account encryption. The original models and exported PNG files remain ordinary files where you keep them.
* The separate avatar folder is outside conversation backups and profile reset. Use **Remove** on each imported model to delete its local copy, and **Clear avatar preferences** to clear appearance settings. Keep the original .vrm exports for recovery. A conflict between tabs stops saves until you reload.
* Private-room messages never enter the style planner or wardrobe history. No avatar action creates a device lease, sends commands or alters safety limits. Ordinary Chat conversations can mention clothing and are saved under the existing Chat rules.
* The renderer limits canvas size, caps frame rate at about 30 fps and pauses drawing on hidden pages. Large source textures are scaled for display before upload, targeting roughly 64 MiB of base texture data with mipmaps. Geometry, render surfaces, patterned materials and model loading use additional memory. This is not a total GPU cap. If the rendering context is lost, chat stays available. Close other GPU work, reload, and choose a smaller export or disable the avatar.
* **Return to RC2** by choosing Quit Companion and opening **Start-Companion-2.0-RC2.cmd**. Both read the same main 2.0 profile. Changes to chats and memories follow you. RC2 ignores the separate avatar store. Run only one version at a time. The older 1.0 profile remains independent.

## What was checked

| Milestone | Live Glimmer 1.5 check in local Unsloth Studio |
| --- | --- |
| 2.1 | Chose a happy expression and inquisitive head tilt. Browser loaded the model and restored settings. |
| 2.2 | Chose a plum sweater, waves and moon pin. Switched jacket, dress, hair and accessories. |
| 2.3 | Chose champagne ferns on a forest sweater. Verified pattern changes and a 1024 × 1024 PNG. |
| 2.4 | Honored the requested broader shoulders, jacket and amber eyes. Checked fit poses at both tested shape extremes and corrected knee coverage, skirt drape and jacket clipping. |
| 2.5 | Retained fixed amber eyes despite a conflicting request, recalled the forest rating and described the actual dress and accessories. Invitations changed the dress to a sweater in one run and a jacket in the final run. Checked favorite, reload, undo and clearing. |

All five milestones used Muse-Glimmer-1.5-30B-Uncensored-IQ3_XXS at 24,576 tokens in private Studio sessions. The 2.5 browser also ran on the RTX 4070 Ti using Direct3D 11. Two runs showed 623 MiB free before the avatar, 517–569 MiB after opening it and 285–301 MiB later in Chat. These are system-wide snapshots. Available memory changes as Studio and the browser work.

The 108 existing tests, 14 offline Handy tests and 12 avatar tests use synthetic profiles. Additional checks cover browser navigation, media, simulated device stop paths, model import, linked resource rejection, texture reduction, context loss and restoring an outfit. No physical device was operated. The 10,000-message 95th percentile exceeded 500 ms during simultaneous load. After reducing repeated history processing, it measured 289 ms in isolation. Retrieval matched 100 of 100 named prompts and 92 of 100 paraphrases. Four of 100 unrelated probes returned a hit. Heavy concurrent workloads may still slow replies.

The installer passed two fresh installs, legacy migration and a repeat install. The original RC2 reader opened the synthetic profile again after 2.5 saved a new memory, with callbacks and weekly goals still enabled. Corrupt avatar and device package entries were rejected before installation. The original RC2 code and the bundled device components were checked for changes.

The character and textured import fixtures were generated for these tests. No personal VRoid export was available. Check an actual export for material mapping, expressions and fit before relying on automatic style changes. A long-term owner pilot remains open.

