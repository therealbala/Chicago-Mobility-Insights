@echo off
setlocal

cd /d "%~dp0"

echo Starting Chicago Mobility Insights setup...

where py >nul 2>&1
if errorlevel 1 (
    where python >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Python was not found. Install Python 3.10 or newer and try again.
        pause
        exit /b 1
    )
    set "PYTHON_COMMAND=python"
) else (
    set "PYTHON_COMMAND=py -3"
)

if not exist "venv\Scripts\python.exe" (
    echo Creating virtual environment...
    %PYTHON_COMMAND% -m venv venv
    if errorlevel 1 (
        echo [ERROR] Could not create the virtual environment.
        pause
        exit /b 1
    )
)

echo Installing dependencies...
call "venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 (
    echo [ERROR] Could not upgrade pip.
    pause
    exit /b 1
)

call "venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
    echo [ERROR] Could not install requirements.
    pause
    exit /b 1
)

if not exist "config.json" (
    echo [ERROR] config.json was not found.
    echo Add config.json with an output_dir before starting the dashboard.
    pause
    exit /b 1
)

echo Setup complete.
echo Opening http://127.0.0.1:5000/
start "" cmd /d /c "timeout /t 2 /nobreak >nul && start \"\" \"http://127.0.0.1:5000/\""

call "venv\Scripts\python.exe" run.py

echo.
echo The dashboard has stopped.
pause
endlocal
