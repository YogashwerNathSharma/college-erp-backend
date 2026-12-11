@echo off
REM ═══════════════════════════════════════════════════════════════
REM  College ERP — Render par load test
REM  Frontend : https://college-erp-frontend-92p8.onrender.com
REM  Backend  : https://college-erp-backend-91zi.onrender.com  (test isi par chalta hai)
REM
REM  Usage (backend folder se):
REM    scripts\run-render-test.cmd            -> sab teachers EK SAATH (burst)
REM    scripts\run-render-test.cmd ramp       -> 5 minute me phaila kar (normal din)
REM ═══════════════════════════════════════════════════════════════

cd /d "%~dp0.."
set BACKEND=https://college-erp-backend-91zi.onrender.com

if not exist "scripts\load-test-users.csv" (
  echo [X] scripts\load-test-users.csv nahi mili.
  exit /b 1
)

echo.
echo  Backend jaga rahe hain (free plan so gaya ho to 30-60 sec lag sakte hain)...
curl -s -o nul -w "  Health: HTTP %%{http_code} in %%{time_total}s\n" --max-time 90 %BACKEND%/api/health
echo.

if /i "%1"=="ramp" (
  node scripts/load-test-login.js --base %BACKEND% --users scripts/load-test-users.csv --dashboard --warmup --ramp 300
) else (
  node scripts/load-test-login.js --base %BACKEND% --users scripts/load-test-users.csv --dashboard --warmup
)
