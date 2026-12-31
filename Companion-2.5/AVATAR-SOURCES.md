# Selene • asset and build notes

## Photo reconstruction head

Selene VII uses the Google GNM v4 head as distributed in [PhotoHuman ad94dd9](https://github.com/super3/photohuman/tree/ad94dd9fba9c344b8b0df7b1be42ddc963a459fc). The reduced shape basis, expression deltas and eyelid loops are bundled in avatar/head-data.js. See [Head-NOTICE.txt](Head-NOTICE.txt) for license texts and changes. The source repository provides tools/bake_head.py to reproduce this file. The starter wardrobe model below is a separate asset.

## Animated studio example

The separate studio reference, `avatar/selene-studio.png`, is an AI-generated sheet of a fictional adult. Its SHA-256 is `c53780881c0cab2adb1bab916b02b5537006a642f504d766ba01b1337dcaa5f1`. The corresponding `selene-studio.json` contains local vision output for the five crops in fitting.js. The masks use alternating zero and one run lengths, starting with zero. These two assets are a matched pair. Regenerate the measurements when changing the sheet. No participant photographs, source camera metadata from a participant, or personal fit exports are included. The following notes describe the separate editable wardrobe rig.

## Wardrobe model

Selene is a fictional adult. The recipe uses the MakeHuman age setting for 30 years, a natural build, brown eyes, chestnut hair and independently adjusted facial proportions. It does not use a photograph or personal VRM. The model name identifies a visual preset. Existing character identity, pronouns, memory, voice and relationship settings are separate.

## Provenance

- [VRM Avatar Maker by ffunch](https://github.com/ffunch/vrm-avatar-maker/tree/1435345c66da752e0e7a3b6cbae2c09bb1766c98) provides CC0 MakeHuman assets and the build-time MIT editor, fit and export tools. The [catalog](https://github.com/ffunch/vrm-avatar-maker/blob/1435345c66da752e0e7a3b6cbae2c09bb1766c98/web/assets/index.json) identifies the clothing, hair and face components. Selene uses the fitted adult body, eyes, eyebrow005, eyelashes01, teeth, tongue, long01, ponytail01, a Toigo bob, Toigo dresses, separates and boots, jeans shorts, sportswear and tailored separates. See the build recipe for exact item IDs.
- The skin microdetail comes from the CC0 skin_normal texture in output/base_body.glb from [Kasper Olesen’s CharacterCreator](https://github.com/kblood/CharacterCreator/blob/e41b9b4368fe923ea2d83e4e635b898ce233d815/LICENSE-NOTES.md). Only this generated JPEG is included. The editor, other assets and GPL application code are absent.
- The VRM includes author, redistribution and use metadata. Inspect the [VRM 1.0 license](https://vrm.dev/licenses/1.0/) and embedded meta before reusing an export. Keep the upstream credits with the project. The app uses the existing local Three.js r169 files and their license in avatar/LICENSE.txt. Glimmer supplies the wardrobe adapter, procedural jewelry, expression controls and movement code.
- The backlight term in avatar/skin.js adapts [Three.js r169 SubsurfaceScatteringShader](https://github.com/mrdoob/three.js/blob/r169/examples/jsm/shaders/SubsurfaceScatteringShader.js) by the Three.js authors under the MIT license in avatar/LICENSE.txt. The adaptation uses the physical shader, directional shadows, a baked visibility attribute and separate diffuse responses for each color channel.
- The build uses a bounded edge midpoint based on Vlachos et al., Curved PN Triangles (2001). Surface normals are rebuilt for each facial shape. The two makeup masks come from VRM Avatar Maker. The additional long hair cards, strand texture, eyes and expression schedules are procedural.
- Selected GLSL routines were adapted from [@three-ws/agent-3d](https://github.com/threews/three.ws/tree/eb26adc99c9f439c9606836071187db5147fec0f/packages/agent-3d/src/shared/realism), Copyright 2026 three.ws. See ThreeWS-LICENSE.txt for Apache 2.0. Selene uses the local ribbon coordinates for two hair highlights, calibrated eye islands for refraction, and direct lighting for transmission at thin edges. The [look-at controller](https://github.com/threews/three.ws/tree/eb26adc99c9f439c9606836071187db5147fec0f/packages/agent-3d/src/procedural/look-at.js) and [idle timer](https://github.com/threews/three.ws/tree/eb26adc99c9f439c9606836071187db5147fec0f/packages/agent-3d/src/idle-animation.js) informed her orbit response and short attention windows. No remote service or runtime from three.ws is required.
- The gaze solver in avatar/motion.js adapts critical damping from [Popmotion](https://github.com/popmotion/popmotion/blob/adf681efd8568ada018ce68082dbd585f25c4c7d/packages/popmotion/src/animations/generators/spring.ts), Copyright © 2019 Framer BV. It keeps per-axis velocity for changing targets. MIT license in Motion-LICENSES.txt.
- The two shoulder capsules in avatar/hair.js adapt outside contact from [three-vrm](https://github.com/pixiv/three-vrm/blob/d381848d37a6342b9e4b0c1dc94a91e0d0b95648/packages/three-vrm-springbone/src/VRMSpringBoneColliderShapeCapsule.ts), Copyright (c) 2019-2026 pixiv Inc. The solver projects individual overlay vertices in head coordinates. MIT license in Motion-LICENSES.txt.
- Movement references include [Simple Two Joint IK](https://theorangeduck.com/page/simple-two-joint) and [Conversational Gaze Aversion for Virtual Agents](https://pages.cs.wisc.edu/~bilge/pubs/2013/IVA13-Andrist.pdf). The solver operates on Selene's own bind pose. The timing rules are local heuristics.
- No code or character assets from Virt-A-Mate, Utsuwa or YuriOS are bundled.

## Rebuilding in a development checkout

The packaged app already includes avatar/selene.vrm. It opens offline. The following developer steps are only for changing the starter. Use clean local checkouts at the exact revisions above with any large files materialized. The build helper checks both revisions. It uses Node with Playwright and Chromium, intercepts local editor requests in an isolated page and blocks outside origins. It reads only the named editor checkout and the generated body GLB.

From the repository root run the following with the two local checkout paths.

```sh
node tools/build-selene.cjs ../vrm-avatar-maker ../CharacterCreator
node tests/surface.mjs
node tests/hair.mjs
node tests/eyes.mjs
node tests/selene_motion.mjs
node tests/figure_motion.mjs
node tests/view_fidelity.mjs
node tests/freeform.mjs
```

The figure pass in tools/figure.mjs runs once on the source rest geometry, including fitted clothes, boot cuffs and the 79 joint positions. It produces atelier.figure 3 with surfaceVersion 2. The garment sheen and shoulder contacts run only in Glimmer.

Review the fitted looks, body masks, lip closures, hairline and boots after any change. Browser image encoders can vary by version. Refresh the release inventory after reviewing the new binary. The public glTF scene contains the halter outfit. Extra garments live in inactive nodes sharing the same skin. Only the packaged starter may activate the wardrobe metadata. An import of the same file gets its ordinary default VRM scene. The generator removes vertices unused across all covered looks. It stores no body age controls or personal images.

## Development limits

The viewer approximates light scattering and skin roughness in one standard-material pass. It uses a separate shadow pass. Five damped hair chains and layered ribbons follow the head. They can intersect shoulders or garments during extreme movement. The bob and bun use the original bound meshes. Fitted clothing uses pose corrections. Shoulder capsules protect the overlay. There is no simulation of full garment contact or individual fibers. Body extremes can alter the apparent highlight placement because skin detail remains anchored to the rest surface.

Speech driven by PCM uses spectral estimates. Browser SpeechSynthesis has no PCM access here and uses a timed jaw fallback. The model and renderer work locally. A generic VRM player will only see the standard model, materials, expression data and default scene.
