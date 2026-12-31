# Source notes

The local integration uses selected components from [Hanamori's companion-emergence](https://github.com/hanamorix/companion-emergence/tree/17c9688b35b27e53e23c3b722742ebbae1452ed5), copyright 2026 Hanamori. Its MIT license is included in Hanamori-LICENSE.txt.

- attunement.py combines data classes from brain/attunement/schemas.py with the evidence gate, buffer view, normalization and maturity thresholds from brain/attunement/store.py and brain/dev_constants.py. File storage and the original detector are omitted.
- emotion.py adapts brain/emotion/state.py with a small local vocabulary. Intensity and decay signals are supplied by this application.

The UI, local inference adapter, feedback rules, storage, tests and Workshop gateway are separate integration code. This is a component port. It does not run upstream's desktop app or daemon. Glimmer Workshop, Unsloth Studio, their dependencies and the model must already exist locally. None is bundled. No right to redistribute third-party weights is implied.

The standalone memory, recap, relationship and project features were implemented for Companion. No Marinara Engine code or data is bundled. Semantic search can read compatible BGE-small-en-v1.5 model files already installed by the user. The CPU inference code uses local NumPy, SciPy, tokenizers and safetensors packages. These packages and the model weights are separate installations.

## Avatar renderer

Three.js r169, GLTFLoader and BufferGeometryUtils are bundled under the MIT license in avatar/LICENSE.txt. The two add-ons use local module paths. Upstream source is at https://github.com/mrdoob/three.js/tree/r169 . Companion supplies its own VRM binding code and wardrobe adapter. The Selene model combines CC0 MakeHuman assets processed by VRM Avatar Maker and a CC0 pore normal from CharacterCreator. See [asset provenance and rebuild steps](AVATAR-SOURCES.md). No online avatar service is required.

The backlight computation in avatar/skin.js adapts [SubsurfaceScatteringShader.js from r169](https://github.com/mrdoob/three.js/blob/r169/examples/jsm/shaders/SubsurfaceScatteringShader.js). Copyright © 2010-2024 three.js authors. See [the included MIT license](avatar/LICENSE.txt).

### @three-ws/agent-3d

Copyright 2026 three.ws

Licensed under the Apache License, Version 2.0. See [ThreeWS-LICENSE.txt](ThreeWS-LICENSE.txt). [Source revision eb26adc99c9f439c9606836071187db5147fec0f](https://github.com/threews/three.ws/tree/eb26adc99c9f439c9606836071187db5147fec0f/packages/agent-3d/src/shared/realism). The following files contain modified shader routines.

- `avatar/hair.js` adapts `hair-shading.js` for a known ribbon UV layout. It takes jitter from the existing strand atlas and uses the three directional lights in the local scene.
- `avatar/eyes.js` adapts `eye-shading.js` for a two-eye atlas. The eye joint frame replaces the generic UV reconstruction and the original tint controls remain active.
- `avatar/skin.js` adapts the thin-edge lighting from `skin-sss.js` and the cavity response from `skin-detail.js` to the r169 standard material and baked surface visibility.

Other third-party portions identified in the upstream NOTICE relate to the separate viewer, Sonar and QR generator. These portions are absent from this build.

## Selene III movement

- `avatar/motion.js` adapts the critical damping branch of [Popmotion spring.ts](https://github.com/popmotion/popmotion/blob/adf681efd8568ada018ce68082dbd585f25c4c7d/packages/popmotion/src/animations/generators/spring.ts), Copyright © 2019 Framer BV, to retain the velocity of each gaze axis in seconds.
- `avatar/hair.js` adapts the outside contact calculation from [three-vrm](https://github.com/pixiv/three-vrm/blob/d381848d37a6342b9e4b0c1dc94a91e0d0b95648/packages/three-vrm-springbone/src/VRMSpringBoneColliderShapeCapsule.ts), Copyright (c) 2019-2026 pixiv Inc. This implementation projects hair vertices in head space with a fallback for a point on the centerline.

Both MIT licenses are reproduced in [Motion-LICENSES.txt](Motion-LICENSES.txt).

## Neural cloth

[Neural Deformable Optimizer (NeDO)](https://github.com/zhojyu/nedo/tree/b857e4536ba1306a8d610349a8e7eb1da46634e9), by Jingyu Zhou, Chenyang Zhou, Junjie Cao, Miles Macklin and Anka He Chen. Distributed under the [Apache License, Version 2.0](NeDO-LICENSE.txt). The bundled avatar/nedo-weights.js contains transposed and padded FP32 inference tensors from checkpoints/2026-12-05.pt. The browser implementation in avatar/nedo.js adapts the authors' graph optimizer to WGSL with tiled matrix products, a capped step size and a different contact projection. Selene supplies the garment energy, constraints, finite elements, coupling and runtime. The upstream training data and CUDA runtime are excluded.
