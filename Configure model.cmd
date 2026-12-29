@echo off
setlocal
cd /d "%~dp0"
set "PY=%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe"
if not exist "%PY%" (
  echo Studio Python is missing. See docs\INSTALL.md and install Unsloth in its default folder.
  pause
  exit /b 1
)
"%PY%" -I -B -X utf8 setup_check.py --choose
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
