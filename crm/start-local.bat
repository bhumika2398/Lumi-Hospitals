@echo off
rem Starts the Lumi CRM on this computer and opens it in the browser.
rem Double-click this file. Keep the two black windows open while you use the CRM.
cd /d "%~dp0"
set "DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres"

netstat -ano | findstr /r /c:":5432 .*LISTENING" >nul
if errorlevel 1 (
  echo Starting the database...
  start "Lumi database - keep open" /min cmd /k npm run db:local
  timeout /t 10 /nobreak >nul
)

netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul
if errorlevel 1 (
  if not exist ".next\BUILD_ID" (
    echo Preparing the app, this takes a few minutes the first time...
    call npx next build
  )
  echo Starting the app...
  start "Lumi CRM - keep open" /min cmd /k npx next start -p 3000
  timeout /t 8 /nobreak >nul
)

start "" http://localhost:3000/login
