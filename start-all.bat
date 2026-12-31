@echo off
title ShopSense - all services in one window
cd /d "%~dp0"
echo Starting ShopSense: API (5000) + ML (5001) + Web (5173) in this one window...
echo Open http://localhost:5173 in a few seconds. Press Ctrl+C to stop everything.
echo Demo logins: admin@shopsense.in / Admin123!  ^|  customer@shopsense.in / Customer123!
echo.
call npm run dev
pause
