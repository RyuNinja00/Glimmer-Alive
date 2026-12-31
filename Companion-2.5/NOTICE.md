# Source notes

The local integration uses selected components from [Hanamori's companion-emergence](https://github.com/hanamorix/companion-emergence/tree/17c9688b35b27e53e23c3b722742ebbae1452ed5), copyright 2026 Hanamori. Its MIT license is included in Hanamori-LICENSE.txt.

- attunement.py combines data classes from brain/attunement/schemas.py with the evidence gate, buffer view, normalization and maturity thresholds from brain/attunement/store.py and brain/dev_constants.py. File storage and the original detector are omitted.
- emotion.py adapts brain/emotion/state.py with a small local vocabulary. Intensity and decay signals are supplied by this application.

The UI, local inference adapter, feedback rules, storage, tests and Workshop gateway are separate integration code. This is a component port. It does not run upstream's desktop app or daemon. Glimmer Workshop, Unsloth Studio, their dependencies and the model must already exist locally. None is bundled. No right to redistribute third-party weights is implied.

The standalone memory, recap, relationship and project features were implemented for Companion. No Marinara Engine code or data is bundled. Semantic search can read compatible BGE-small-en-v1.5 model files already installed by the user. The CPU inference code uses local NumPy, SciPy, tokenizers and safetensors packages. These packages and the model weights are separate installations.

## Avatar renderer

Three.js r169, GLTFLoader and BufferGeometryUtils are bundled under the MIT license in avatar/LICENSE.txt. The two add-ons use local module paths. Upstream source is at https://github.com/mrdoob/three.js/tree/r169 . Companion supplies its own VRM binding code and wardrobe adapter. The Selene model combines CC0 MakeHuman assets processed by VRM Avatar Maker and a CC0 pore normal from CharacterCreator. See [asset provenance and rebuild steps](AVATAR-SOURCES.md). No online avatar service is required.
