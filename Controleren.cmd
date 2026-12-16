@echo off
rem Controleert de Canvas-koppeling en zet de uitkomst in canvas-controle.txt op het bureaublad.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0canvas-mcp\controleren-windows.ps1"
