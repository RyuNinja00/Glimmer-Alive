@echo off
cd /d "%~dp0"
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 long_check.py
pause
