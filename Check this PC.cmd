@echo off
setlocal
cd /d "%~dp0"
set "PY=%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe"
if not exist "%PY%" (
  echo Studio Python is missing. See docs\INSTALL.md and install Unsloth in its default folder.
  pause
  exit /b 1
)
echo Running disposable tests, then local Glimmer if GPU memory is available.
echo An existing Companion profile and running Studio session will be left alone.
echo A summary will be saved in this extracted folder. Please keep this window open.
"%PY%" -I -B -X utf8 tools\check_pc.py --live-if-idle
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
