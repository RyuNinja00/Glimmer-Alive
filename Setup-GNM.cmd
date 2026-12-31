@echo off
setlocal
cd /d "%~dp0"
py -3.12 -I -c "import sys;sys.exit(sys.maxsize < 2**32)" >nul 2>&1
if errorlevel 1 goto fallback
py -3.12 -I -B -X utf8 tools\gnm_setup.py
goto done
:fallback
set "PY=%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe"
if not exist "%PY%" goto missing
"%PY%" -I -B -X utf8 tools\gnm_setup.py
:done
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
:missing
echo Install 64-bit Python 3.12 with the py launcher. See docs\FULL-GNM.md.
pause
exit /b 1
