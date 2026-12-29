"""Optional offline adapter. Reads one WAV from stdin, returns UTF-8, never writes audio."""
import os,sys,io
from pathlib import Path
os.environ.update(HF_HUB_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1',CUDA_VISIBLE_DEVICES='-1')
from faster_whisper import WhisperModel
root=Path.home()/'.cache/huggingface/hub/models--Systran--faster-whisper-small/snapshots'
folder=next(p for p in root.iterdir() if all((p/n).is_file() for n in ('model.bin','config.json','tokenizer.json')))
m=WhisperModel(str(folder),device='cpu',compute_type='int8',cpu_threads=4,local_files_only=True)
segments,_=m.transcribe(io.BytesIO(sys.stdin.buffer.read(760001)),language='en',beam_size=1,condition_on_previous_text=False)
sys.stdout.buffer.write(' '.join(s.text.strip() for s in segments if s.no_speech_prob<.65).encode('utf8'))
