@echo off
rem Double-click to set a new password for the owner. See docs\HANDOVER.md.
cd /d "%~dp0" & node scripts\office\owner-password.mjs & echo. & pause
