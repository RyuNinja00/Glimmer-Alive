# Selene • asset and build notes

Selene is a fictional adult. The recipe uses the MakeHuman age setting for 30 years, a natural build, brown eyes, chestnut hair and independently adjusted facial proportions. It does not use a photograph or personal VRM. The model name identifies a visual preset. Existing character identity, pronouns, memory, voice and relationship settings are separate.

## Provenance

- [VRM Avatar Maker by ffunch](https://github.com/ffunch/vrm-avatar-maker/tree/1435345c66da752e0e7a3b6cbae2c09bb1766c98) provides CC0 MakeHuman assets and the build-time MIT editor, fit and export tools. The [catalog](https://github.com/ffunch/vrm-avatar-maker/blob/1435345c66da752e0e7a3b6cbae2c09bb1766c98/web/assets/index.json) identifies the clothing, hair and face components. Selene uses the fitted adult body, eyes, eyebrow005, eyelashes01, teeth, tongue, long01, ponytail01, a Toigo bob, Toigo dresses, separates and boots, jeans shorts, sportswear and tailored separates. See the build recipe for exact item IDs.
- The skin microdetail comes from the CC0 skin_normal texture in output/base_body.glb from [Kasper Olesen’s CharacterCreator](https://github.com/kblood/CharacterCreator/blob/e41b9b4368fe923ea2d83e4e635b898ce233d815/LICENSE-NOTES.md). Only this generated JPEG is included. The editor, other assets and GPL application code are absent.
- The VRM includes author, redistribution and use metadata. Inspect the [VRM 1.0 license](https://vrm.dev/licenses/1.0/) and embedded meta before reusing an export. Keep the upstream credits with the project. The app uses the existing local Three.js r169 files and their license in avatar/LICENSE.txt. Glimmer supplies the wardrobe adapter, procedural jewelry, expression controls and movement code.
- No source or character assets from Utsuwa or YuriOS are bundled.

## Rebuilding in a development checkout

The packaged app already includes avatar/selene.vrm. It opens offline. The following developer steps are only for changing the starter. Use clean local checkouts at the exact revisions above with any large files materialized. The build helper checks both revisions. It uses Node with Playwright and Chromium, intercepts local editor requests in an isolated page and blocks outside origins. It reads only the named editor checkout and the generated body GLB.

From the repository root run the following with the two local checkout paths.

```sh
node tools/build-selene.cjs ../vrm-avatar-maker ../CharacterCreator
node tests/view_fidelity.mjs
node tests/freeform.mjs
```

Review the fitted looks, body masks, lip closures, hairline and boots after any change. Browser image encoders can vary by version. Refresh the release inventory after reviewing the new binary. The public glTF scene contains the halter outfit. Extra garments live in inactive nodes sharing the same skin. Only the packaged starter may activate the wardrobe metadata. An import of the same file gets its ordinary default VRM scene. The generator removes vertices unused across all covered looks. It stores no body age controls or personal images.

## Development limits

The app handles the eye bones, weighted humanoid and facial presets. Long hair has spring rig metadata, but the viewer currently uses skeletal motion. The shirt and skirt refits approximate motion. They do not simulate physical fabric, collisions or strand dynamics. Face and skin use real-time materials without subsurface scattering. Speech from PCM uses spectral estimates and timing. Browser SpeechSynthesis has no PCM access here and uses a timed jaw fallback. This build has no neural animation or cloud renderer.
