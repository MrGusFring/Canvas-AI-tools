@echo off
rem Controleert de Canvas-koppeling en zet de uitkomst in canvas-controle.txt op het bureaublad.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0controleren-windows.ps1"
