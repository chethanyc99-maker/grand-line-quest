@echo off
title Grand Line Quest: Bounty & Voyage
cd /d "%~dp0"

echo ==================================================
echo   GRAND LINE QUEST: BOUNTY ^& VOYAGE
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js was not found in PATH.
    echo Please install Node.js LTS from https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Installing npm dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

echo Starting Vite dev server on http://localhost:5173 ...
echo Browser will open automatically in 2 seconds.
echo Press Ctrl+C in this window to stop the server.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5173"
call npm run dev
pause
