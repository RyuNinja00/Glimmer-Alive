# Selene • development build

## A separate photo avatar

Choose **Fit a separate avatar from angled photos** in Fit from photos. Supply standing front and side views that include knees and ankles, a clear portrait and optionally another portrait. The local vision pack is required for new photos. Review clothing fit and toggle **Use GNM Body v4 for proportions and contours** to compare against the direct estimate. **Add GLB reference** accepts a static, uncompressed standing mesh. Use **Adjust proportions** for the waist, hip level, knee, thigh and calf. **Replace animation** applies changes to the preview. **Return to wardrobe** leaves all saved characters intact. Treat the fit as a private, session-only approximation.

In the bundled example, try **Use motion capture for Walk**, **Fuller, relaxed fit** or **Cut and wear top**. Shape controls can be saved with Selene. The cut and optional second layer are temporary. **Measure swept clearances** enables extra work and reports distances and durations. Turn it off for normal playback. Motion data is for noncommercial use under CC BY-NC 4.0.

## Selene Atelier on the studio example

Open **Fit from photos** on the bundled Selene model. Select **Try the studio example**, then expand **Selene Atelier**. Try **Wear Obsession teal**, switch to **Reach**, and drag to inspect the wrists, shoulders and back. **Restore studio outfit** switches to sportswear on the same underlying figure. **Return to wardrobe** releases the reconstruction.

### Adjusting the studio body

Use **Bust size** in Selene Atelier to adjust the live model from 50% to 145%. The percentage controls a blend of depth, width, height and downward displacement around the studio shape at 100%. Open **Adjust shape** for independent base width, vertical position, lower fullness and spacing. Positive values increase the named adjustment. It is independent of bra sizing. Both the fitted layer and chest ribbons follow the adjustment. You can turn Selene to the side and drag the slider while she walks.

**Natural movement** adds a damped response to motion and changes of posture. Try Walk and compare a structured bodice with a fitted top with straps. Turning movement off retains the size. **Reset body** returns to 100% with movement on. The app remembers these settings locally for the studio example. Changing, exporting or rating clothing leaves the body settings separate. Personal scans and imported models keep their own fit controls.

### Fitting a clothed silhouette

Analyze a full-length front view with the arms clear of the waist. A usable outline offers **Clear photos and preview width only on Selene**. A matching side view can also estimate size, position and fullness if it shows a clear outline. The button tells you which option is available. It clears the selected photos and opens the studio with estimated values. **Save estimated shape** or adjust a body control to keep the values. A loose garment, arm occlusion, padding, camera angle or posture can skew the estimate. Check the side view and adjust spacing by eye.

The studio takes skin color and local contrast from the bundled portrait. Body freckles are generated in fixed surface coordinates. A personal silhouette preview leaves the studio portrait in place.

### Measuring the solver

Start a walk and expand **Selene Atelier**. The selector requests a cloth budget. The line underneath reports the active adapter or fallback. **NeDO · real time (4)** is the starting setting. Try **detail (10)** or **research (30)** to spend more compute on each cloth update. **XPBD · CPU** skips neural work. The reduced tissue solver stays active with Natural movement. The quality selection lasts for this studio session.

Click **Measure 10 seconds** and leave playback visible. Look for completed batches and applied panel updates. A count of zero means the neural work made no contribution during the measurement. High stale counts mean the solver fell behind. Reduce the budget or choose XPBD. The reported buffer size excludes rendering, the browser and any language model. For a repeatable hardware check, use the [measurement procedure](../docs/SELENE-RENDERING.md#checking-an-rtx-4070-ti).

### Watching the fabric

Choose **Wear Obsession teal**, start a walk and check **Draped neckline**. The attached piece count changes from ten to eleven. Look at the sag between the two side seams, then rotate to a profile and try **Lean**. The new panel hangs over the fitted lace. The neckline control applies to Atelier patterns for this studio session. Turn it off to compare the same pose and base cut. Saving or rating a pattern leaves this preference out. Opening the example again clears the checkbox.

The pleats check for contact with the moving hands and against their own folds. Fast changes of pose reset the cloth. The simulation can still miss small gaps or crossings, particularly between separate accessories. Report the pose, camera angle, body settings, garment dimensions and solver mode alongside a capture.

Use **Walk** to see the pleats and ribbon tails lag behind the moving body. The fitted material can lift, slip and stretch. A structured bodice limits movement more than a soft top. The lining follows the body at tight folds, including the seated lap and underarms. A held pose uses the authored drape. Switching poses or pausing for a long interval resets inertia.

### Designing from photos

1. Use a centered front crop from shoulders through stocking tops with separated arms and a plain background. Choose a JPG, WebP or PNG up to 16 MiB and 36 megapixels per view. A rear view can reveal the opening. A second front angle helps estimate flare. Clear an ambiguous optional view and retry if it conflicts.
2. Choose **Measure and fit lace** to preserve the lined teal design with new measurements, or **Infer a new cut** to estimate construction from the fabric silhouette, straps, width, gaps and density. Both run in this browser. Check the listed defaults. A close measurement match can supply unobserved dimensions, bows and hosiery from a liked pattern or the three-view benchmark. The report identifies any borrowed details. The model receives no pictures.
3. Adjust the neckline, sleeves, lower panels, fabric, pleats, bows and stockings. The fitter reconciles combinations, such as dropping suspenders under leggings. Sliders use studio millimetres including half-spacing for straps and lacing. Some controls affect only specific pieces. Check movement with Walk and Sit. **Undo fitting** restores the preceding preview.
4. **Save pattern** exports the last design as a small JSON file with color, dimensions and optional construction choices. **Load pattern** also accepts the original teal format. Keep newer designs with this build, as older versions ignore new construction fields. The preview stays active in Chat until released or replaced.

The shared figure includes the limbs, hands and feet. The fitted cloth is drawn on its surface. Bows and pleated side panels use moving geometry with hip clearance and a seated shape. Garment layers are specific to this example. Personal reconstructions retain their captured outfits. The VRM editor and static GLB use their own body surfaces. Unsupported cuts, hidden seams, neutral or skin-toned fabrics, busy backgrounds and perspective may produce inaccurate results. The measurements are visual estimates.

### Letting Glimmer use the fitter

Enter a design brief such as “Wine satin, wrap front, long sleeves, fitted leggings” and choose **Ask Glimmer to design**. The app sends a compact menu and rating summary to the configured model. It checks the answer, resolves conflicting combinations and fits the design. If the model cannot provide a valid plan the previous outfit stays in place. You can always use the controls without a model.

**Like** and **Dislike** save the final pattern and vote locally, up to 12 distinct entries. Adjustments made before rating are included. Rating the same pattern again replaces its vote. **Recall** loads the selected example. **Remove rating** removes that entry and **Clear ratings** clears them all. Patterns you simply try on remain temporary.

For automatic changes in Chat, enable the avatar, allow original panels in **Freehand pattern studio**, and set the garment, fabric and original panel controls to Free. Set Initiative to invitations or an automatic cadence. Enable **Use this studio in Chat** and leave the studio example running. Try “Design a new outfit from scratch.” The existing intimate wardrobe option also controls whether automatic plans include corsets, briefs, ruffles and hosiery. Reloading the app retains ratings and permission but releases the live model. Open the example again to resume. Uncheck the studio option to return automatic styling to the usual wardrobe.

Reference for the supplied pattern was the [Obsession teal product gallery](https://www.spicylingerie.com/obsession-teal-lace-crotchless-teddy-stockings.html), style EY-KMA581880180DT, views 1, 2 and 3. The preset contains measurements and color only. The embroidery is drawn in code. No store photographs are distributed.

## Fit from photos

Selene VIII uses the fully fitted GNM v4 head for the studio animation and compatible still scans. Personal sets start with Quick GNM. To use Full GNM, analyze the front and side body photos plus the portrait and close profile, then use **Full GNM · local photo fitting**. The extracted ZIP contains Setup-GNM.cmd, Full-GNM.cmd and docs/FULL-GNM.md. Export the pair and load the result only with those same close-ups. Both files contain private data. The portrait error reports the median distance to selected input features in pixels. A low value cannot establish likeness or depth. Rotate both ways to inspect the ears, forehead, jaw and neck. The studio identity was solved offline from its two close-ups. Use the status to distinguish quick and full fits.

While editing a personal set, analyze the revised views and choose **Replace animation**. The preview holds its last frame during detection. **Cancel** stops an analysis and keeps the photos. Use **Clear photos** afterward to discard the set. If fitting fails, the previous animation can stay on screen. Check the status to see which fit succeeded. Removing photos or switching away can clear it. The animation lasts for this session. A static GLB contains recognizable face colors and the model license. Keep it private.

**Try the studio example** loads the fictional adult and starts the reconstructed animation directly, even in the Windows ZIP without a vision pack. Choose **Close-up**, **Portrait** or **Full length**. The usual expression, gaze, speech and five pose controls drive this model. **Animate** resumes motion if paused.

When starting from the studio example, the first upload clears all five demo photos. Check **Keep the other example views** first only if you intend to mix them. When switching between your own sets, choose **Clear photos** before loading the next person. Replacing one tile keeps the other selected files. Applied wardrobe controls are separate.

For the close profile, face screen left with the full crown, nose, chin and nape visible. Keep the head level. **Profile fitted** means the outline passed the geometry checks. **Profile skipped** means the model uses an estimate. Retake the profile, replace that tile and choose **Analyze photos** again. The software cannot tell whether the photos show the same person.

With your own images, provide a straight-on portrait plus front and side full-length views. Keep the face and wrists visible in the front view. Choose **Analyze photos** and then **Animate reconstruction**. Add the back and left-facing profile for more coverage. This mode keeps the pictured clothing and is available in Chat for the current session if avatar display is enabled. It uses its own mesh and leaves saved body controls and pins alone. Choose **Return to wardrobe**, edit a garment, clear photos or reload to end it. The captured outfit cannot be changed on this mesh.

**Save look** and **Export fit** work with the editable wardrobe and its numeric measurements. **Export GLB** saves the still scan. None of these saves an animated copy of the photo scene.

For Windows ZIP installs, place [Selene-Vision.pack](https://github.com/RyuNinja00/Glimmer-Alive/raw/refs/heads/main/Companion-2.5/avatar/Selene-Vision.pack) next to **Start-Companion-2.5.cmd** in the installation folder. The source checkout and standalone Photo fit viewer include the pack. You can import a fit or adjust sliders without it.

Open **Avatar → Fit from photos** with the bundled Selene selected. Choose photos of the same consenting adult. Use fitted, opaque clothing against a plain contrasting background. Keep the camera level at mid-body height, avoid wide-angle selfies and include the head, hands and feet. Use even light and stand upright with the arms slightly apart.

| Input | Best use |
| --- | --- |
| Front | Start here for shoulder span, leg and torso lengths and visible widths. A sufficiently clear face also contributes. |
| Side | Turn 90 degrees so the shoulders overlap in the picture. Move the arms away from the waist. Supplies chest, waist and hip depth. |
| Back | Stand squarely with hair out of the way. Adds a second measurement of length and width. |
| Portrait | Face the camera straight on, with a neutral expression and closed mouth. This takes priority over the smaller face in the front photo. |
| Profile | Close side portrait, nose pointing left on screen. Include the top of the hair and chin. This helps the photo mesh around the temples, nose and ears. |

Use JPG, PNG or WebP up to 24 MiB per view. **Analyze photos** runs locally. Check the message below each view. Replace unusable views and retry if needed. You can start with one view or use **Adjust by hand**. **Fit strength** scales adjustments around the starter. Expand the Body and Face sections to change individual sliders. Values are percentages of each control's available range. Select the areas you want and choose **Preview on Selene**. A full-length fit keeps the current clothes. **Check in shorts** selects a fitted camisole and shorts as a separate wardrobe change.

Use **Undo fit** to compare, **Clear photos** to release the references and **Save look** in the installed app to retain the new shape. **Export fit** saves Selene-Fit.json for **Import fit** in the app or standalone viewer. Importing a preset opens the same review step. The standalone viewer keeps changes in the tab until you export. **Remove fit** clears unlocked photo adjustments. Existing body and face menus can override a fitted value. Return that menu to **Fitted** to restore it. Unpin a Fixed field before fitting it.

**View 3D reconstruction** becomes available with clear front and side views and sufficient mask coverage. Drag to rotate, zoom with a wheel or pinch, and compare Portrait with Clay. Include a back view to avoid mirrored front colors. The GLB export is a static, identifiable, photo-colored mesh with five overlapping parts and a nominal height of 1.72 m. It has no rig. Keep the exported file private.

**Preview on Selene** preserves animation and wardrobe. Check the 3D contours option to apply local facial and body corrections. Fixed controls block changing the associated dense group. Portrait detail is temporary and removed by Clear photos. The saved appearance and exported fit contain numeric settings only. [Source review and technical limitations](../docs/PHOTO-RECONSTRUCTION.md).

The result estimates likeness. It cannot establish exact identity, true height or hidden surfaces. Outlines include fabric and can merge with limbs. A skirt can obscure the thighs and hands near the waist can exaggerate its width. Inspect the profile, seated fit, eye closure and hair after strong changes. If the worker cannot start, use recent Chrome or Edge with hardware acceleration, import a preset or use manual adjustments.

## See the updated silhouette

Choose **Full length** on the bundled character. The shoulders now sit lower and closer together, the waist tapers into the hips and one boot rests a little forward. Compare **Waves** and **Bun** to see the shoulder line. Rotate the dress to compare satin highlights with velvet. Existing saved looks use the revised proportions when they load. Your field selections and permissions stay the same.

While motion is running, try the walking fit preview and return to standing. Her arms swing opposite her legs. Standing, leaning, walking and reaching ease into each other. The seated preview changes immediately because the dress uses a different lap fit. Pause selects a repeatable inspection pose. To compare the previous figure use a separate installation from developer commit b10989b.

## See the updated portrait

Open **Avatar → Close-up** on the bundled Selene. Choose **Auto** and **Waves** to see her gaze, asymmetric smile, relaxed eyelids and hair movement. Move the pointer slowly inside the preview. Drag horizontally to turn her. In Auto she follows small turns and lets her gaze relax at wider angles. The start of speech briefly delays an upcoming blink while allowing one in progress to finish. **Portrait** returns to the wider view. **Full length** shows how her hips and shoulders counterbalance over planted feet. Close-up resets the fit preview to standing. Imported models keep their own materials and the original framing options.

The shader adds warm backlighting, cheek and lip color, small changes in surface roughness, iris depth and reflections. The reflections move with the eyes. The color selector changes iris pigment while preserving the whites. Try **Pause** to check the fit in a repeatable pose. When evaluating a new outfit, check both profiles as well as seated contact. Loose hair can pass through fabric, especially with unusual proportions or lifted panels.

## Create an outfit from a blank pattern

For a first design, use **Avatar → Full length** and try this request.

> Invent an ocean-green outfit with a sweeping high-low hem, one bell sleeve on the left, a narrow bronze band on the other arm, and a diagonal sash. Decide where the pieces meet.

Choose **Design from scratch**. This asks Glimmer for fresh outlines and gives her no list of named garments to choose from. The local renderer wraps the pieces around the current body and attaches them to the rig. Glimmer must change at least one outline. Switching only colors, pleats, corner order or lift leaves the outlines unchanged. After two failed attempts the previous outfit stays. Use **Surprise me** for the earlier catalog workflow. Fitted freehand panels persist as a layer until you change or clear them.

- **Selene** uses a camisole and shorts beneath newly drawn pieces. A Fixed garment stays underneath. Each panel can use the fabric tile, contrasting thread or an independent color.
- **Imported avatars** keep their original exported clothing as the base. Choose a close-fitting base for the most freedom. To keep the exported material intact while designing your own print, select **Imported materials → Fabric → Drawn panels only** before you start. This also works on a single shared texture. Changing the mapping reloads the saved look. A bulky coat or skirt can poke through a tight design. Increase lift at the affected corners. The program cannot reconstruct missing skin under exported clothes.
- **Independent designs** are opt-in per model. Open **Freehand pattern studio**, set **Original panels** to **Free**, and check **Let Glimmer invent and replace panels on her own**. Enable **Show in Chat, Scene and Intimacy**, choose **Let Glimmer decide when** under **Personal style** and save the look. For an explicit Chat test, choose **When invited in Chat** and say “Design a longer outfit from scratch.” A fresh design can still use her taste, your ratings, approved inspiration and eligible memories. **Preview** allows proposals in Avatar. **Fixed** removes drawing permission. The catalog option for extra outfits is separate. Freehand drawings are geometric and have no automatic clothing category detector.
- **Keep unfinished work** by declining a model or material change while editing. Use **Fit panel** or **Fit pattern**, then **Save look** before switching. If another tab saved first, reload the stale tab to see the latest saved version.
- **Check the fit** in Stand, Sit, Lean, Walk and Raise arms. Rotate the view and check the seams from behind. Use **Save look**, **Undo** or **Try previous save**. Favorite a successful combination before experimenting. Saving a look and exporting a pattern are separate actions.

### Edit or transfer the pieces

1. In **Freehand pattern studio**, select a fitted piece or choose **New panel**. Choose which surface to wrap. Pick **Both arms** or **Both legs** for mirrored pieces. Use separate sides for different sleeves or trouser legs.
2. Tap corners around the edge in order. The last edge closes automatically. Drag a numbered point or use its numeric fields. On the body, the horizontal axis wraps from the back through the side, front and opposite side to the back again. Match both back edges for a closed seam. Vertically, 0 is the neck, 15 the bust, 28 the waist, 40 the hips, 50 the crotch, 72 the knees and 100 the ankles. On limbs, 50 is the elbow or knee.
3. Adjust **Lift** at each corner to flare one part of the surface. It adds 0–36 cm on the normalized 1.72 m preview. Set 0–20 pleats. Select **Custom color** for a panel with its own dye. Use **Fit panel** after each piece. A panel needs 3–18 corners. Each design supports 12 panels and 108 corners total. Edges cannot self-intersect. Leave spaces between separate pieces for openings.
4. **Pattern data → Export JSON** saves the fitted outlines. On another avatar, paste the exported file's text into **Pattern data**, choose **Fit pattern**, check poses, then **Save look**. This transfers the outlines, colors and folds. Fabric and thread references use the destination's selections. The file contains no avatar, profile or photos. It is a 3D design recipe, unsuitable for cutting real cloth.

## Reshape an imported VRoid character

Use a self-contained VRM 1.0 or legacy 0.x export of an adult character. Open **Model compatibility** to see the available controls. The importer locates the head, eyes, hips and limbs and can move the underlying surface even without author-supplied body morphs. Where available, the original expression bindings and additional named shapes remain usable.

1. Pause animation and switch to Portrait. Under **Face & fit**, **Body proportions** and **Facial features & coloring**, try nose size, cheeks, eye spacing, chin length, torso and waist. Return a field to **Original** to remove that edit. Use **Free face & body** to allow automatic changes. Keep identity features **Fixed** where desired. A fixed measurement can still move with its parent, for example when stature changes.
2. If the target area is off, open **Align facial features** and adjust eye height, horizontal distance, lip height relative to the eyes or depth. The offset applies to the sculpting region. It does not move the neutral mesh itself. Choose **Reset alignment** to restore inferred landmarks. Alignment is saved separately per model.
3. Prefer a dedicated iris or hair material. If the export combines them with skin, the optional **Approximate by position** mapping uses local vertex regions. Inspect closely for tint spill. Use **Leave alone** to stop material recoloring. A low-density face can show uneven tints. Freckle reduction can soften the cheek region but cannot erase markings painted into a texture. Missing geometry, merged hair and incomplete limb chains limit some effects.
4. Check the result with expressions, speech and each pose. The app works from the original mesh for each edit and keeps the imported file unchanged. It does not implement VRoid Studio’s entire modeling system, simulate cloth collisions, or export a rewritten VRM.

## The fitted catalog on Selene

**Try this on Selene first.** In **Avatar**, choose **Full length**, type “Design a forest-green slip dress with a sweeping hem and your own embroidered motif” and press **Surprise me**. The small fabric tile shows the repeat. Try the five poses, turn the model to check the back, and choose **Save look**. The preview works locally on Windows using the existing Companion model connection. You can edit a design by hand even if a styling request fails.

## Let the character evolve

1. In **Creative freedom**, enable **Use clothing and color preferences from Chat memories** if desired. Try “I love forest green dresses.” in ordinary Chat. After the next design, the panel lists the style terms Glimmer was offered. A current memory and a rating are independent. Remove or correct a memory in **Memories**. Reset ratings in **Personal style**.
2. Set any features that should stay stable to **Fixed**. Use **Free face & body** to offer the remaining proportions and facial details to the planner. **Preview only** returns unpinned body controls to manual proposals. Both shortcuts preserve pins.
3. Allow the extra tank and skirt sets independently using the checkbox in Creative freedom. Automatic changes still respect each field’s permission.
4. Enable **Show in Chat, Scene and Intimacy**. Under **Personal style**, choose **Let Glimmer decide when** and save the current look. After three eligible Chat replies Glimmer can keep it or change Free details. She can choose a wait of 3–12 more eligible replies. The next interval is saved per model. The in-session counter restarts on load or a model switch. This is an in-app opportunity, with no background observer.
5. To pause, set Initiative to **Only when asked here**. **Undo** steps back through session changes. **Try previous save** retrieves the most recent different saved look for this model even after reload. Both are previews until you press **Save look**. Keep named favorites for older designs. If Undo, Try previous save or a saved look would replace an unfinished pattern, cancel the prompt to keep drawing. Cancelling keeps your undo history. If the wardrobe is full, free space and save again. Automatic styling waits for a successful save. A stale tab requires a reload. **Clear avatar preferences** clears saved looks, votes, choices, settings and reference information. Imported model files remain available.

Manual styling remains the default. The planner can select catalog details or draw bounded pieces on a blank chart. It sees the avatar's prior values, repeated style choices, the selected direction, recent ratings and any authorized inspiration. A change in one measurement can affect its neighbors visually. Fixed keeps the parameter value stable. The planner may make an awkward combination or explain it inaccurately. The planner checks common English eye-color claims against the applied setting. When they conflict, the explanation shows the applied color or stays blank for an unknown original color. Other generated details can still be inaccurate. Inspect the actual preview. Changing clothes in conversation alone cannot apply a design.

## Design clothes and fabric

Selene has ten fitted selections including the halter, a sweater, tailored jacket, camisole and shorts, day dress, slip dress, skirt set, lounge set and two optional looks. Each uses skinned meshes and its own coverage mask. Only contour, hem, length, flare and finish have been retargeted from the old fitted catalog. Previous strap, rise, neckline, sleeve, cut, trim, accent and edge settings are inactive here. Use freehand panels for additional shapes.

### Existing appearance profiles

The internal key `mira` still identifies the starter slot. The original rig and generator have been removed. The wrap dress slot displays the halter, bun displays a ponytail, and the two former intimate slots display a tank with shorts and a bodice with a ruffled skirt. This is a visual change. Older drawings may need adjustment. Freehand drawings, model IDs, ratings, saved looks and pins still use the original store format. Keep a backup of the original profile before saving adapted looks. To return to the prior appearance, quit both builds and use the previous installation with its own untouched profile.

The new model has ten wardrobe configurations, three hairstyles and four accessory choices including None. Inspect folds and seams after large proportion changes. The development renderer can show intersections, especially in seated poses, long skirts and layered designs. See [model sources](AVATAR-SOURCES.md).

- **Pattern cutting → Adjust the silhouette** controls extra fullness at the chest, waist, hips and hem. Four digits record the four slider positions. Some details apply only to certain cuts. An italic label marks a control for another cut. A bralette has no skirt hem, for instance.
- **Fabric designer → Draw an original repeat** edits an eight-by-eight stitch grid. The sixteen characters above it are a compact copy of the design. Each cell toggles one stitch. Select **Custom** in Motif to wear it. The model can draw its own grid. Try a delicate scale on a skirt and a bold scale on a smaller top. **Export fabric PNG** saves an ordinary 1024-pixel square tile.
- **Creative freedom → Inspiration** accepts a PNG, JPEG or WebP up to 8 MiB. A close-up gives up to three colors and an estimate of texture or stripes. Select a color chip to preview that exact shade or let the planner use it on a later design. For **Flat-lay outfit**, lay the entire garment upright on a contrasting plain background with all four corners clear. Check the suggested cut and choose **Use cut** or **Colors only**. A corrected cut discards the other outline guesses. The estimate uses a coarse outline. It can miss straps or confuse garments, especially on a person, in shadows or against a busy background.
- The browser discards the image and mask after analysis. The active reference retains only colors, a pattern estimate and an optional confirmed outline. Removing it preserves colors already used in looks and ratings. No camera, screen capture, vision service, file watcher or training job runs. A text-only Glimmer receives style data. This provides inspiration without reconstructing a photograph or copying a sewing pattern.
- The memory option reads a limited English vocabulary from active, explicit statements such as “My favorite color is lavender” or “I dislike striped shirts.” Review items, expired, quiet, private and retired notes, Scene and private-room messages are excluded. The planner does not search raw transcripts. Turning off character learning or adaptation suppresses this source. Existing choices and their explanations remain independent records. Clear history and remove any favorites you no longer want.

## Body and face

Selene supports stature, head size and width, torso and neck length, shoulders, chest, waist, hips, arm length and build, hands, leg length, thighs, calves and feet. Face controls include length, jaw, cheeks, chin, ears, brows, eye size and spacing, iris color, nose, lips, lipstick, skin and freckles. Hair length, volume, style and color, accessories and shoe color are also adjustable. Blinks, gaze, expression bindings and speech remain active. Proportions have bounded ranges on this skinned adult rig.

The fitting system uses bone transforms, shared body offsets, procedural panels and seated corrections. It does not simulate cloth physics. At extremes, trims, straps, hair, a pin or limbs may intersect. The app does not export the edited mesh or modify VRoid project files. **Model compatibility** lists bones, missing expressions, detected shapes, materials and mapped slots. The report is local. Inspect material and shape names before sharing information from it. Shared or skin-like materials are skipped during automatic mapping. Selecting them explicitly can affect skin or several surfaces.

## Original 2.5 controls

1. Quit any running copy using **Quit Companion**. Open **Start-Companion-2.5.cmd** in the AI Companion folder. The launcher starts a private local Unsloth Studio session with the installed Glimmer 1.5 model. Keep its console open.
2. Open **Avatar**. The adult starter, Selene, is ready to try. Your character name, voice and memories stay with your profile. Drag the model to rotate it, or use Full length and Fit preview.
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
| When invited in Chat | Recognizes direct phrases such as “change your outfit”, “dress up”, “pick a look” and “try on”. A fresh drawing invitation needs clothing words and drawing permission. A locked drawing keeps the current outfit. This is phrase matching and can miss indirect requests. |
| Every 3 Chat replies | Gives Glimmer an opportunity to choose after three successful Chat replies. A familiar choice may stay the same. |

Automatic choices save immediately. To revert, open Avatar, press Undo, then Save look. Keep a favorite of any baseline you care about. Drafts, unsaved changes, hidden tabs, Scene, an open private room and active device control suppress automatic styling. Model generation uses the same local inference queue as conversation. An unavailable or invalid option gets one retry. An invalid plan leaves the previous look on screen.

**Teach preferences.** Rate a feature such as Fabric with **Like** or **Less often**, or rate a group of details with **Whole look**. Separate controls let you favor your tastes, Glimmer’s recurring choices, a balance or experimentation. Glimmer’s recurring details come from the last 12 remembered choices on that model. Fixed fields are excluded. Glimmer is given those trends, your recent ratings, the current look, mood and the three most recent looks. These are prompt preferences, with no model retraining. Turning off character learning stops new automatic choice history. Explicit ratings and saved looks are separate.

**Keep or clear.** The album retains up to 36 favorites and 24 recent Glimmer choices across the profile, displayed per model. Oldest entries roll off first. Select **Try on** to preview a previous look. You can remove individual entries, reset ratings, forget style history, or clear avatar preferences. Favorites can retain their saved explanations until you remove them. The character’s existing profile and conversation memory have independent controls.

## Bring in your own VRoid model

1. Keep an editable backup of your own adult character’s .vroid project. Export a self-contained VRM 1.0 with embedded images. A compact export with separate named clothing, hair and iris materials is easiest to customize. Prefer 1024 or 2048 pixel textures while sharing the GPU with Glimmer.
2. Choose **Import VRM**. The file limit is 64 MiB. A normal humanoid rig with a head and hips is required. The importer checks embedded resources, metadata and scene complexity. Use trusted files. A corrupt asset, unusual shader or unsupported compression can still fail. Leave your source files intact.
3. Check **Fabric material**. Choose the shirt or dress material manually if the automatic match misses it. Leave fabric alone disables that treatment. Save changes before switching materials or models. Use the Hair and Eyes selectors for missed materials. An atlas that combines skin with clothing may tint both. A separate fabric material avoids that problem.
4. To keep multiple authored base outfits, export the same person in several outfits. Give each export an individual name under **Complete VRoid outfits**. Clear the name and press **Set name** to withdraw it. With at least two named models, use **Let Glimmer pick a model**. You confirm a whole-model swap because it can replace even fixed features. Use Previous model to return. Switching keeps the camera and any compatible expression and pose.
5. **Fabric designer** makes a 1024 × 1024 PNG locally. Choose a motif, thread, placement, scale, border and variation. The starter has independent clothing and trim. The tile can be exported for use as a fabric layer. It is not a fitted VRoid clothing template. The freehand editor draws new clothing over an imported base.
6. Inspect **Fit preview** in stand, sit, lean, walking and arms-raised positions. Check both ends of every slider or preset. The starter adjusts several body and garment dimensions together. Other files can expose compatible named morph targets, head controls and mapped iris materials. Skinned exports with the relevant joints can also offer limb, hand, foot, torso and stature adjustments. Check the author’s clothing shapes before making imported controls Free. These previews use a rig and simple fitting rules. They cannot guarantee collision-free cloth on every body.

The editor reads VRM exports, with basic legacy VRM 0.x support. It leaves .vroid projects untouched. Source sliders, patterns and Companion edits have different formats. Keep the source project for re-export. Rendering uses bundled Three.js r169 and Companion’s own rig and expression adapter. Custom toon shaders, spring hair, unusual bone orientations and nonstandard expressions can differ from VRoid Studio. Gaze, blinking, breathing, expressions and speech movement depend on the available rig. Windows audio drives approximate mouth opening. Browser speech uses a timed fallback. Glimmer receives the applied appearance fields as text. It has no camera or visual inspection of the canvas.

## Privacy, resources and rollback

* Avatar data is under **GlimmerCompanion-v2/Avatar** for the main profile. Other named profiles use their own folders. Imported copies and settings are protected with Windows user account encryption. The original models and exported PNG and pattern JSON files remain ordinary files where you keep them.
* The separate avatar folder is outside conversation backups and profile reset. Use **Remove** on each imported model to delete its local copy, and **Clear avatar preferences** to clear appearance settings. Keep the original .vrm exports for recovery. A conflict between tabs stops saves until you reload.
* Private-room messages never enter the style planner or wardrobe history. No avatar action creates a device lease, sends commands or alters safety limits. Ordinary Chat conversations can mention clothing and are saved under the existing Chat rules.
* The renderer limits canvas size and pauses drawing on hidden pages. Selene targets up to 60 frames per second, dropping to 30 during sustained slow callbacks. Imports target 30. Large source textures are scaled for display before upload, targeting roughly 64 MiB of base texture data with mipmaps. Geometry, render surfaces, patterned materials and model loading use additional memory. This is not a total GPU cap. If the rendering context is lost, chat stays available. Close other GPU work, reload, and choose a smaller export or disable the avatar.
* **Return to RC2** by choosing Quit Companion and opening **Start-Companion-2.0-RC2.cmd**. Both read the same main 2.0 profile. Changes to chats and memories follow you. RC2 ignores the separate avatar store. Run only one version at a time. The older 1.0 profile remains independent.

## Earlier 2.5 validation

These live results predate both Atelier and Freeform. See [current testing](../docs/TESTING.md) for its separate evidence.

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

