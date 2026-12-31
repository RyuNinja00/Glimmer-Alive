@echo off
setlocal
if not defined SELENE_GNM_HOME set "SELENE_GNM_HOME=%USERPROFILE%\.selene-gnm-v4"
set "PY=%SELENE_GNM_HOME%\py\Scripts\python.exe"
if not exist "%PY%" goto missing
if "%~1"=="" goto interactive
"%PY%" -I -B -X utf8 "%~dp0tools\gnm_fit.py" "%~f1"
goto done
:interactive
"%PY%" -I -B -X utf8 "%~dp0tools\gnm_fit.py"
:done
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
:missing
echo Run Setup-GNM.cmd once from this folder. See docs\FULL-GNM.md.
pause
exit /b 1
