@echo off
title Barcos - Lobby beta
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Open
if errorlevel 1 pause
