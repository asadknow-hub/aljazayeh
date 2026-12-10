@echo off
rem Double-click to update. See docs\HANDOVER.md.
cd /d "%~dp0" & node scripts\office\update.mjs & echo. & pause
