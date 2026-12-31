# Dependencies and compatibility

## Studio physics

The [NeDO integration](SELENE-RENDERING.md) includes local FP32 network weights and an Apache-2.0 licence. WebGPU is optional. The render path still requires WebGL 2. Only the developer reference tests use NumPy and SciPy. The packaging tool needs NumPy and the exact upstream checkpoint. No model server, GPU Python package or network download is required to simulate the example.

## Selene VIII optional offline solver

The [standalone fitter](FULL-GNM.md) pins Google GNM aa3c115 and the v4 checkpoint hashes in tools/gnm_setup.py. Python 3.12 dependencies including CPU JAX, LiteRT, OpenCV and Pillow are pinned separately in tools/gnm_requirements.txt. The runtime needs only the baked example or a local fit. Weights are not bundled. The notes below cover the portable template and browser path.

## Selene VII head assets

[PhotoHuman ad94dd9](https://github.com/super3/photohuman/tree/ad94dd9fba9c344b8b0df7b1be42ddc963a459fc) supplies MIT assets, a modified Apache-2.0 Google GNM v4 head and the MIT tongue. [Head notices](../Companion-2.5/Head-NOTICE.txt) travel with releases. The data module is approximately 2.55 MB before ZIP compression. Use Python with NumPy only to regenerate it. Existing Three.js and the local vision stack handle the application. There is no additional model server or parameter download. See [generation and upstream review](ANATOMY.md).

## Selene

Photo fitting uses MediaPipe Tasks Vision 0.10.35 and three local models. See [files, versions and license](../Companion-2.5/Vision-NOTICE.md). The [optional local pack](INSTALL.md#optional-photo-fitting) ships separately from the Windows ZIP. Once installed, no package manager or downloads are required at runtime. For development, place the three model files from the notice beside node_modules in a clean build directory, install the exact package version and run `python -I -B tools/photo-pack.py path/to/build`. The recipe validates all six original files. Gzip output can vary by toolchain. The worker pins the expanded payload. Keep filenames, expanded length, hashes and attribution together on updates.

The development build embeds a local VRM generated from CC0 inputs. See [asset notes](../Companion-2.5/AVATAR-SOURCES.md). The shaders adapt Three.js r169 and selected Apache-2.0 routines from three.ws. Gaze damping and hair contact adapt MIT routines from Popmotion and three-vrm. The [motion licenses](../Companion-2.5/Motion-LICENSES.txt) and rendering notices ship with the app. See the [source review](AVATAR-RESEARCH.md). The portrait shaders use the bundled renderer. The generator requires two pinned checkouts and the existing Playwright test environment.


[Installation](INSTALL.md) · [Support](OPERATIONS.md) · [Back to home](../README.md)

## Optional online discovery

The search client uses Python HTTPS, Bing RSS and the English Wikipedia search endpoint. Where available, truststore supplies the native certificate store. Otherwise Python uses the default TLS context. No API key or extra server is required. Provider formats, availability, rate limits and network policies vary. A proxy-only environment can prevent direct public connections.

## Model selection

The reference system used **Muse-Glimmer-1.5-30B-Uncensored-IQ3_XXS.gguf** on Windows with a GeForce RTX 4070 Ti (12 GB) and 32 GB system memory. This describes one tested machine. It is not a guaranteed minimum or a universal tuning recipe.

- If you already have the working GGUF, use that file and record its hash locally for repeatable comparisons.
- For a new setup, review the [Muse Glimmer 1.5 GGUF family on Hugging Face](https://huggingface.co/unsloth/Muse-Glimmer-1.5-30B-GGUF). Pick a compatible text GGUF within your memory budget. Different publishers, fine-tunes, templates and quantizations may change behavior. The model family link does not establish the provenance or checksum of the exact reference file.
- Check the publisher, intended use, access terms and required runtime before downloading. Do not combine split files by hand. The simple path selector expects an existing local GGUF. A file header alone says nothing about suitability or authenticity.
- Try shared Studio first for a different quantization or GPU. Prove the model can reply there. A model file can be larger than available GPU memory if the inference backend places some work on the CPU. Generation also needs cache, runtime, browser and operating-system memory.
- Direct inference uses Muse Glimmer’s role and termination conventions in `model.py`. Other chat templates are outside the verified configurations. The shared adapter expects Studio to report a GGUF with “glimmer” in its active model name.

## Required runtime

| Component | Location or test | Used for |
| --- | --- | --- |
| Windows user account | Local writable profile directory and Windows data protection | Saves, locking, recovery, process cleanup |
| [Unsloth Windows installation](https://unsloth.ai/download/windows) | `%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe` | All supplied launchers and the installer |
| Studio backend | Under the environment at `Lib\site-packages\studio\backend\run.py` | Private Studio and neutral trials |
| llama.cpp server | `%USERPROFILE%\.unsloth\llama.cpp\build\bin\Release\llama-server.exe` | Private Studio and direct GPU or CPU |
| pywin32 | `win32crypt`, `win32job`, `win32api`, `win32con` | Windows protection and child-process supervision |
| NVIDIA driver utilities | `nvidia-smi` on PATH, GPU index 0 | Private and direct GPU admission checks |
| Web browser | Loopback access on the same PC. WebGL 2 for 3D. | Local user interface |

The supplied launchers rely on Studio’s installation layout. A global Python installation does not replace that layout. The installer copies application files only. It does not change Studio, install packages, fetch a model or register a service. Resolve missing Studio components using the installed version’s repair or setup procedure. A changed backend path or API may require adapting the launchers. [Unsloth documentation](https://unsloth.ai/docs) is the upstream reference.

## Launch policy in 2.5

| Mode | Model source | Context and placement |
| --- | --- | --- |
| Private Studio | Local path, temporary Studio home, random loopback port | Requests 24,576 tokens, vision disabled, Q8 KV and microbatch 256. Requests 53 GPU layers at 11,250 MiB free or higher, otherwise 48. |
| Shared Studio | Existing local service on port 8888 | Uses the loaded model. Companion caps its reported context at 49,152, with an 8,192 fallback. Authentication uses a local Studio credential or a launch environment key. |
| Direct GPU | Local file through Studio's llama-server | 24,576 tokens, flash attention, Q8 K/V, one slot, 48 or 53 layers. CUDA device discovery must work. |
| Direct CPU | Local file through llama-server | 8,192 tokens, no GPU offload, six CPU threads and shorter replies. |

Private Studio and direct GPU decline startup below 10,600 MiB free or above 60% utilization. That check is momentary. Dedicated GPU mode may still run out of memory. In the two reference browser runs, free GPU memory fell as low as 285 MiB. Try a smaller export, shared Studio with a lighter offload, or CPU. Reducing the context in ordinary Studio does not change the private launcher.

## Settings outside the repository

| Variable | Scope |
| --- | --- |
| `GLIMMER_GGUF` | Absolute path to the local file. Overrides the historical `R:\LocalAI\Models` default. Configure model.cmd writes this only after confirmation. |
| `COMPANION_BGE` | Optional directory with `config.json`, `tokenizer.json` and `model.safetensors` from one compatible snapshot. |
| `GLIMMER_HOME` | Optional trusted Workshop checkout with `outputs/Glimmer-Studio/workshop.py`. The adapter can also discover legacy locations, so check the path displayed before use. |
| `UNSLOTH_API_KEY` | Optional secret for shared Studio only. Prefer Studio’s own local authentication. Never store a key in tracked files, a shortcut, a screenshot, a chat or an issue. |

## Optional dependencies

- **Portable recovery** uses `cryptography`. Same-account protection uses Windows DPAPI.
- **Semantic memory** uses [BGE-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5), NumPy, SciPy, tokenizers and safetensors. Put the three files above in one local directory. Set `COMPANION_BGE` to that directory, restart and check the memory search status. Companion also searches the user Hugging Face cache and the legacy model hub. If unavailable, ordinary word search continues. No embeddings are fetched at runtime.
- **Voice** uses Windows PowerShell with System.Speech and installed voices or a local browser voice. For optional dictation, the CPU helper expects `%USERPROFILE%\AppData\Local\Programs\Python\Python310\python.exe`, faster-whisper and an already cached Systran faster-whisper-small snapshot. Windows recognition is a fallback. There is no always-on recording service.
- **3D** uses Three.js r169 and local add-ons already in the package. [VRoid Studio](https://vroid.com/en/studio) is useful for authoring. Keep the editable project outside the repository. The viewer consumes self-contained exports.
- **Workshop** uses six tools from the separate [Glimmer Assistant project](https://github.com/RyuNinja00/Glimmer-Assistant). Follow its own installation instructions for CAD, sample data and supporting environments. Leave the integration disabled unless you trust the selected checkout.
- **Handy** uses the bundled engine and `urllib3` for the optional HTTPS transport. The independent motion preview runs locally. Read [device behavior](../Companion-2.5/BEHAVIOR.md) before opening a live session.
- **Developer browser tests** use Node.js and Playwright. [Test instructions](TESTING.md) describe the isolated runs.

## Reference environment for debugging

On the machine used to prepare this publication, Studio’s environment reported Python 3.13.18, unsloth 2026.12.17, pywin32 312, cryptography 51.0.1, urllib3 2.8.1, NumPy 2.5.5, SciPy 1.18.1, tokenizers 0.22.2 and safetensors 0.8.0. These are diagnostic observations, not a requirement to overwrite working Studio packages or install a frozen global environment.
