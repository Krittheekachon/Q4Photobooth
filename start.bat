@echo off
setlocal
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo npm install failed. Check that Node.js 20+ is installed.
    pause
    exit /b 1
  )
)

echo.
echo Starting FLASHE Photobooth...
echo Open http://localhost:3000/host in your browser.
echo.
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:3000/host"
call npm start
pause
