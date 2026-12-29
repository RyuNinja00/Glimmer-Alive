@echo off
cd /d "%~dp0"
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 private_studio.py --profile --recover 
pause

