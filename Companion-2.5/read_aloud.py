"""Render ordinary text to an in-memory WAV with the Windows desktop voice."""
import base64,os,subprocess
from pathlib import Path
from model import Problem

# Text only travels on stdin. No script evaluation, command line text or speech markup.
PROGRAM=r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
$buf=[System.IO.MemoryStream]::new()
try {
  $s.SetOutputToWaveStream($buf)
  foreach ($v in $s.GetInstalledVoices()){
    if($v.Enabled -and $v.VoiceInfo.Name -eq 'Microsoft Zira Desktop'){
      $s.SelectVoice($v.VoiceInfo.Name)
      break
    }
  }
  $text=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()))
  $s.Speak($text)
  $s.SetOutputToNull()
  [Console]::Write([Convert]::ToBase64String($buf.ToArray()))
} finally { $s.Dispose();$buf.Dispose() }
"""
def render(text):
    engine=Path(os.getenv('SystemRoot','C:/Windows'))/'System32/WindowsPowerShell/v1.0/powershell.exe'
    try:
        r=subprocess.run([engine,'-NoLogo','-NoProfile','-NonInteractive','-Command',PROGRAM],
            input=base64.b64encode(text.encode()),capture_output=True,timeout=40,check=True,
            creationflags=subprocess.CREATE_NO_WINDOW)
        wave=base64.b64decode(r.stdout,validate=True)
        if wave[:4]!=b'RIFF' or wave[8:12]!=b'WAVE' or len(wave)<45:raise ValueError
        return r.stdout.decode('ascii')
    except (OSError,subprocess.SubprocessError,ValueError):
        raise Problem('Windows voice unavailable. Check local speech installation or select another voice in Privacy.') from None

TRANSCRIBE=r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$rec=[System.Speech.Recognition.SpeechRecognitionEngine]::new()
$buf=[System.IO.MemoryStream]::new([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()))
try {
 $rec.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
 $rec.SetInputToWaveStream($buf)
 $line=$rec.Recognize([TimeSpan]::FromSeconds(6))
 if($line){[Console]::Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($line.Text)))}
} finally { $rec.Dispose();$buf.Dispose() }
"""
def transcribe(data):
    engine=Path(os.getenv('SystemRoot','C:/Windows'))/'System32/WindowsPowerShell/v1.0/powershell.exe'
    try:
        raw=base64.b64decode(data,validate=True)
        if len(raw)>760000 or raw[:4]!=b'RIFF' or raw[8:12]!=b'WAVE':raise ValueError
        cpu=Path.home()/'AppData/Local/Programs/Python/Python310/python.exe'
        helper=Path(__file__).with_name('speech_cpu.py')
        if cpu.is_file() and helper.is_file():
            try:
                result=subprocess.run([cpu,'-B','-I','-X','utf8',str(helper)],input=raw,capture_output=True,timeout=35,check=True,creationflags=subprocess.CREATE_NO_WINDOW)
                if result.stdout.strip():return result.stdout.decode().strip()[:2000]
            except (OSError,subprocess.SubprocessError):pass
        r=subprocess.run([engine,'-NoLogo','-NoProfile','-NonInteractive','-Command',TRANSCRIBE],
            input=data.encode('ascii'),capture_output=True,timeout=20,check=True,creationflags=subprocess.CREATE_NO_WINDOW)
        text=base64.b64decode(r.stdout,validate=True).decode().strip()
        if not text:raise ValueError
        return text[:2000]
    except (ValueError,TypeError,OSError,subprocess.SubprocessError):
        raise Problem('No local transcript. Check Windows speech recognition, or type your message.') from None
