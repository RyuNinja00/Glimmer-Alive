@echo off
cd /d "%~dp0"
"%USERPROFILE%\.unsloth\studio\unsloth_studio\Scripts\python.exe" -I -B -X utf8 live_check.py --gpu
if errorlevel 1 goto :failure
echo Finished.
goto :done
:failure
echo Check the message above.
:done
pause
