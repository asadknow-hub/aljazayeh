@echo off
rem Double-click to make a backup now. Also what a daily scheduled task runs.
rem See docs\HANDOVER.md.
cd /d "%~dp0" & node scripts\office\backup.mjs & echo. & timeout /t 20
