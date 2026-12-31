@echo off
setlocal
title DAYBOOK 2027
cd /d "%~dp0"

curl -s -o nul --max-time 2 http://localhost:2027
if not errorlevel 1 (
  start "" http://localhost:2027
  exit /b 0
)

where node >nul 2>nul
if errorlevel 1 (
  echo Daybook needs Node.js. Install it from https://nodejs.org and open this file again.
  pause
  exit /b 1
)

if not exist node_modules\vite (
  echo Setting up Daybook for the first time. This takes a minute.
  call npm install --no-fund --no-audit
  if errorlevel 1 goto trouble
)

echo.
echo Daybook opens at http://localhost:2027
echo Leave this window open while you use it.
echo Install Daybook from the browser's address bar and it will open without this window.
echo.
call npm start
if not errorlevel 1 exit /b 0

:trouble
echo.
echo Something went wrong. The message above says what.
pause
exit /b 1
