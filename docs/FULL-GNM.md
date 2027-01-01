# Selene VIII • Full GNM on Windows

For the built-in fictional example, install the [Windows development package](INSTALL.md), select the bundled Selene, then open **Avatar → Fit from photos → Try the studio example**. Look for **Full GNM v4 head**. The package contains the result of the full solve. No extra download is needed for this example. Use **Close-up** for eyelids, **View 3D reconstruction → Clay** for the untextured shape, and **Return to wardrobe** for garment editing.

## Fit your own photographs

1. Keep the extracted development ZIP folder. For ordinary photo analysis, follow [the optional vision pack steps](INSTALL.md#optional-photo-fitting). The separate pack measures posture, body contours and the standing face.
2. Install 64-bit Python 3.12 with the Windows Python launcher. **Setup-GNM.cmd** can also use a compatible 3.12 installation in the default Unsloth directory. It creates a separate environment in `%USERPROFILE%\.selene-gnm-v4`. It does not install libraries inside Unsloth. Allow about 6 GB of free disk space plus temporary installation space. Run setup once with internet access for packages, upstream code and about 3.5 GB of model files. Setup verifies the source archive, template map and model hashes.
3. Use the same consenting adult in all views. Choose fitted, opaque clothing. Include standing front and side views, a level close neutral portrait and a close profile facing screen left. A standing back view helps the body. Keep both ears and the jaw unobstructed. Choose **Analyze photos**. The **Quick GNM** result is available immediately after analysis.
4. Expand **Full GNM · local photo fitting**. Select **Export private pair**. Drag the downloaded `.selene-source` file onto **Full-GNM.cmd** in the extracted folder. Or double-click the command, drag the file into the console and press Enter. Leave the photo set open until loading the result. Fitting runs locally on CPU and may take several minutes. The process exits after writing a sibling `.gnmfit` file. Existing results are protected from overwrite.
5. Select **Load .gnmfit** inside the same section. A successful load activates the fitted animation. Confirm the status says **Full GNM**. View the result from both sides before exporting a still GLB. After changing a close-up, export a fresh pair and fit again. If you change only the body photos, analyze the new set and reload the existing fit using the same decoded close-ups.

## Optional native body

For **Fit a separate avatar from angled photos**, Setup-GNM also verifies Google's GNM Body weights and builds `GNM-Body.pack` in the same per-user cache. The pack contains only the generic body response. It takes about 16 MB in addition to the weights. A setup that predates this feature can be upgraded by rerunning **Setup-GNM.cmd**. The body step can fail independently of the full head. The proportion transfer stays available offline.

Keep **Use GNM Body v4** selected and load the matching head to activate the native fit. Use the native mesh checkbox to compare it with the transfer or try the native body with a quick head first. Resetting photos releases the current fit. Removing the optional pack from the GNM cache disables this body on the next session. It leaves the wardrobe and prior head fits intact.

The ZIP contains both command files and the tools directory. They stay in the extracted setup folder. The installed app needs no background fitter, new port, model key or always-running service. After setup, the command reads only local files. The Windows launcher has not been qualified on a physical Windows PC. The Python solver was run end to end with Python 3.12 on Linux.

## Files and recovery

- The pair contains raw RGBA pixels at the browser's working resolution, up to 1440 pixels on the longest edge. The result contains identifying shape, projection coordinates, camera statistics and hashes of the decoded close-ups. Treat both as private. Clear photos cannot erase downloads, backups or a GLB. Delete those separately.
- Use only your own results. Import verifies the schema, dimensions, decoded pixel hashes, numeric bounds, camera residuals and mesh edge lengths. A matching hash binds the result to the two images. It does not authenticate the author. Export fit in the wardrobe saves ordinary numeric adjustments only.
- If setup stops, rerun it to reuse verified downloads. A missing or incorrect model fails before fitting. If memory is tight, close other models. A small-detector alternative is available below. If fitting rejects the cameras or too few points survive, use uncropped close-ups in diffuse light. A failed import leaves the prior animation intact. The **Quick GNM** path remains available without installing the extra environment.
- To remove the optional fitter, first close its console. Remove only the dedicated `.selene-gnm-v4` directory you created. If you set `SELENE_GNM_HOME`, use the same dedicated directory for setup and fitting. This does not remove exported pairs or results.

## Additional angles and reproducibility

Run in PowerShell from the extracted directory. Replace the example paths with your own. One or two additional three-quarter views constrain the shared identity. The first two close-ups supply the visible texture. Extra views should have clear, neutral faces at similar resolution. Their pixels stay local.

```powershell
$python = "$env:USERPROFILE\.selene-gnm-v4\py\Scripts\python.exe"
& $python -I -B tools\gnm_setup.py --verify
& $python -I -B tools\gnm_fit.py ".\pair.selene-source" --extra ".\left.png" --extra ".\right.png" --output ".\angles.gnmfit"
```

For the smaller landmark detector run `py -3.12 -I -B tools\gnm_setup.py --small` and pass `--small` to the Python fit command. The optimizer, shape basis and GMR remain full size. To reproduce the shipped studio fit from a source checkout, choose an unused output file.

```powershell
& $python -I -B tools\gnm_fit.py --studio Companion-2.5\avatar\selene-studio.png --output studio-rebuilt.js
```

## What the full solve estimates

[Google GNM at aa3c115](https://github.com/google/GNM/tree/aa3c1150a8b0ab75304cd8784a840accb5a47f0c) supplies the v4 shape model, GLR detection, GMR initialization, joint rotations, differentiable cameras, losses and optimizer. See [GNM](https://huggingface.co/google/gnm-v4), [GLR](https://huggingface.co/google/glr-v4), [GMR](https://huggingface.co/google/gmr-v4) and [head attribution](../Companion-2.5/Head-NOTICE.txt). The binary map translates Google's vertex order into the runtime topology. Rebuild it with the pinned [PhotoHuman converter](ANATOMY.md). The model files stay outside the repository.

- Every crop is letterboxed to 560 × 560. GLR predicts 729 points, subject to visibility and weight checks. The initializer searches plausible focal lengths, refines pose, and uses Google's PnP initializer. The same-person preset runs 2,000 first-order updates on one 253-component identity, independent 383-component expressions, poses and cameras. It evaluates all 17,821 head vertices. This is a head fit. The body still comes from the existing silhouette and pose pipeline.
- The browser receives the neutral identity displacement in 0.01 mm units, the two camera projections and diagnostics. The full solver is not running each animation frame. The local rig retains eight grouped facial morphs and 52 bones. The solver's expression coefficients are temporary. The runtime relaxes the lip corners, refines eyelids and ear flare, blends the throat into the torso, and adds separate eyes and hair. The numbers below are measured before these presentation adjustments.
- On the supplied images, the portrait used 715 points with median 0.430 px and 90th percentile 1.428 px. The profile used 729 with median 0.381 px and 90th percentile 1.628 px. These are errors against the fitted landmarks at source resolution. Selene VII used a different detector, landmark subset and profile metric. Do not treat the two numbers as a percentage gain in likeness.
- Perspective, expression, hair and lighting remain ambiguous. The far side reuses the observed profile color. Ear visibility limits projection onto the back of the ear. The bun, flyaways and neck transition are procedural. No independently photographed rear or three-quarter close-up was available to establish anatomical accuracy. The optional additional-angle path was exercised with a synthetic third view. It still needs a real matched set for evaluation.
