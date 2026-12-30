@echo off
cd /d "%~dp0"
set "OPT="
if /I "%~1"=="--workshop" set "OPT=--workshop"
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_release.py
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_life.py
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_roadmap.py
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 check.py %OPT%
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_handy.py
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_avatar.py
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_style.py
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_psychology.py
if errorlevel 1 goto :failure
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 test_tools.py
if errorlevel 1 goto :failure
echo Finished.
pause
exit /b 0
:failure
echo Check the message above.
pause
exit /b 1
