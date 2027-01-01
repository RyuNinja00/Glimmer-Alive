"""RTX walk matrix using the normal PrivateStudio adapter, no application account."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'Companion-2.5'))
from private_studio import PrivateStudio


class MeasuredStudio(PrivateStudio):
    def post(self, path, data, authenticated=True):
        if path == 'inference/load':
            self.layers = data['gpu_layers']
            print(f"Requested {self.layers} GPU layers with {data['cache_type_kv']} cache", flush=True)
        return super().post(path, data, authenticated)


def now():
    return time.time_ns() // 1_000_000


def walk(root, args, state, chunks, layers=0):
    missing = []
    readings = []
    gpu = subprocess.Popen(['nvidia-smi', '-i', '0',
                            '--query-gpu=memory.free,memory.used,utilization.gpu',
                            '--format=csv,noheader,nounits', '-lms', '200'],
                           stdout=subprocess.PIPE, text=True)

    def sample():
        for line in gpu.stdout:
            readings.append((now(), *map(int, line.strip().split(','))))

    observer = threading.Thread(target=sample)
    observer.start()
    try:
        cmd = ['node', 'tests/native.mjs', '--root', root, '--runs', str(args.runs),
               '--dur', str(args.seconds), '--modes', args.modes]
        if args.outfit:
            cmd.append('--'+args.outfit)
        with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE, text=True, encoding='utf8') as proc:
            for line in proc.stdout:
                row = json.loads(line)
                row.update(state=state, outfit=args.outfit or 'pleated', revision=Path(root).resolve().name, modelLayers=layers)
                if 'start' in row:
                    data = [r for r in readings if row['start'] <= r[0] <= row['end']]
                    if not data:
                        raise RuntimeError('GPU telemetry missing')
                    row.update(minFree=min(r[1] for r in data), maxUsed=max(r[2] for r in data),
                               samples=len(data), meanGPU=round(sum(r[3] for r in data)/len(data), 1))
                    if state == 'generating':
                        row.update(chunks=sum(row['start'] <= t <= row['end'] for t in chunks))
                        if not row['chunks']:
                            missing.append((row['mode'], row['run']))
                print(json.dumps(row), flush=True)
            if proc.wait():
                raise RuntimeError('Browser test failed')
        if missing:
            raise RuntimeError(f'No streamed text for these iteration and run numbers {missing}')
    finally:
        gpu.terminate()
        gpu.wait()
        observer.join()
        gpu.stdout.close()


def qualify(args):
    print(subprocess.check_output(['nvidia-smi', '-i', '0',
                                   '--query-gpu=name,driver_version,memory.total,memory.free',
                                   '--format=csv'], text=True).strip(), flush=True)
    studio = None
    chunks = []
    stop = threading.Event()
    failures = []
    streaming = threading.Event()

    def generate():
        try:
            while not stop.is_set():
                prompt = ('Write a long botanical catalogue of 350 plants in a garden. '
                          'Give each plant a numbered entry of two sentences about its '
                          'flowers, leaves and seasonal colours. Start directly with entry 1.')
                for _ in studio.stream([dict(role='user', content=prompt)], limit=8192, temp=.4):
                    if stop.is_set():
                        return
                    chunks.append(now())
                    streaming.set()
        except Exception as error:
            failures.append(error)
            streaming.set()

    writer = None
    try:
        if 'unloaded' in args.states:
            active = subprocess.check_output(['nvidia-smi', '-i', '0', '--query-compute-apps=process_name',
                                              '--format=csv,noheader'], text=True).lower()
            if 'llama-server' in active:
                raise RuntimeError('A llama-server process is already active')
            for root in args.roots:
                walk(root, args, 'unloaded', chunks)
        if 'loaded' in args.states or 'generating' in args.states:
            studio = MeasuredStudio()
            studio.connect()
            # Check the model and exercise the decoder before taking samples.
            # Short output budgets can elapse before the first visible word.
            list(studio.stream([dict(role='user', content='Name three colors.')], limit=1024, temp=.1))
            if 'loaded' in args.states:
                for root in args.roots:
                    studio.verify_studio()
                    walk(root, args, 'loaded', chunks, studio.layers)
            if 'generating' in args.states:
                writer = threading.Thread(target=generate)
                writer.start()
                if not streaming.wait(150):
                    raise RuntimeError('Model did not start streaming')
                if failures:
                    raise failures[0]
                for root in args.roots:
                    walk(root, args, 'generating', chunks, studio.layers)
    finally:
        stop.set()
        if writer:
            writer.join()
        if studio:
            studio.close()
            if studio.home:
                raise RuntimeError('Temporary model home was not released')
    if failures:
        raise failures[0]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('roots', nargs='+')
    parser.add_argument('--states', nargs='+', choices=['unloaded', 'loaded', 'generating'], required=True)
    parser.add_argument('--modes', default='0,4,10,30')
    parser.add_argument('--seconds', type=int, default=10)
    parser.add_argument('--runs', type=int, default=3)
    garment = parser.add_mutually_exclusive_group()
    for name in ['sport', 'drape', 'garment', 'layers', 'native']:
        garment.add_argument('--' + name, action='store_const', const=name, dest='outfit')
    qualify(parser.parse_args())
