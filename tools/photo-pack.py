"""Pack unmodified pinned MediaPipe files for the offline photo worker."""
from pathlib import Path
import gzip,hashlib,struct,sys

root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1])
vision=source/'node_modules/@mediapipe/tasks-vision'
files=[
 (vision/'vision_bundle.mjs','55d7ab624fbb70dcc5adc4ae6d7ea9cfcb569139d3dbfbf2b1deafcb966bc0fe'),
 (vision/'wasm/vision_wasm_internal.js','e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c'),
 (vision/'wasm/vision_wasm_internal.wasm','6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc'),
 (source/'pose_landmarker_lite.task','59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'),
 (source/'face_landmarker.task','64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'),
 (source/'selfie_segmenter.tflite','191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b')]
payload=bytearray()
for path,digest in files:
    raw=path.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=digest:raise SystemExit('Check source revision for '+path.name)
    payload.extend(struct.pack('<I',len(raw)))
    payload.extend(raw)
out=root/'Companion-2.5/avatar/Selene-Vision.pack'
out.write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
print(out.stat().st_size,len(payload),hashlib.sha256(payload).hexdigest(),hashlib.sha256(out.read_bytes()).hexdigest())
