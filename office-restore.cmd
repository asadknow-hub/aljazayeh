@echo off
rem Double-click to restore. See docs\HANDOVER.md.
cd /d "%~dp0" & node scripts\office\restore.mjs & echo. & pause
