@echo off
rem Runs from this script's own folder, so moving the project doesn't break it.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
set PYTHONUTF8=1
call venv\Scripts\activate.bat
python main.py >> "%~dp0scraper.log" 2>&1
