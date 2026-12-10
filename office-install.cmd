@echo off
rem Double-click to install. See docs\HANDOVER.md.
cd /d "%~dp0" & node scripts\office\install.mjs & echo. & pause
