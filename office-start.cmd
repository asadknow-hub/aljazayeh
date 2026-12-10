@echo off
rem Double-click to start the system for the office. See docs\HANDOVER.md.
cd /d "%~dp0"
rem Opens the browser once the system has had a moment to start.
start "" /min cmd /c "timeout /t 8 >nul & start http://localhost:3000"
node scripts\office\start.mjs
echo.
pause
