@echo off
cd /d "%~dp0"
if not exist "node_modules\next\package.json" (
  call npm ci --no-audit --no-fund
  if errorlevel 1 exit /b 1
)
echo SellerClip http://localhost:3071
call npm run dev
pause
