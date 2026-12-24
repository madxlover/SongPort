@echo off
cd /d "%~dp0"
set "PY=python"
if exist "private\v02\Scripts\python.exe" set "PY=private\v02\Scripts\python.exe"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
"%PY%" -B server.py
if errorlevel 1 pause
