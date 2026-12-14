@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul || (echo Python 3.11 or newer is required. & goto :fail)
where node >nul 2>nul || (echo Node.js 20 or newer is required. & goto :fail)
if not exist "backend\.env" (
  copy "backend\.env.example" "backend\.env" >nul
  echo Created backend\.env - fill in the values, save, then run this file again.
  notepad "backend\.env"
  goto :end
)
if not exist "backend\.venv\Scripts\python.exe" python -m venv backend\.venv || goto :fail
backend\.venv\Scripts\python.exe -m pip install -q -r backend\requirements-local.txt || goto :fail
if not exist "frontend\dist\index.html" (
  pushd frontend
  call npx --yes yarn@1.22.22 install || (popd & goto :fail)
  call npx --yes yarn@1.22.22 build || (popd & goto :fail)
  popd
)
echo.
echo Open http://localhost:8001 in your browser. Close this window to stop the app.
start "" http://localhost:8001
cd backend
.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8001
goto :end
:fail
echo Something failed. Copy the message above.
:end
pause
