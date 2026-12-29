@echo off
cd /d "%~dp0"
echo Glimmer Companion - local session
echo Profile in "%~dp0..\GlimmerCompanion-v2"
nvidia-smi --query-gpu=name,memory.free --format=csv
echo 1 Private Studio  2 Shared Studio  3 Direct GPU  4 CPU  5 Neutral test  6 Separate profile
choice /C 123456 /N
if errorlevel 6 goto profile
if errorlevel 5 goto neutral
if errorlevel 4 goto cpu
if errorlevel 3 goto gpu
if errorlevel 2 goto shared
call "Start Private Studio.cmd"
exit /b
:shared
call "Start Studio.cmd"
exit /b
:gpu
call "Start GPU.cmd"
exit /b
:cpu
call "Start CPU.cmd"
exit /b
:neutral
call "Neutral test.cmd"
exit /b
:profile
call "Separate profile.cmd"
