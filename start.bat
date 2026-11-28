@echo off
chcp 65001 > nul
title منظومة إدارة التطوع والمقابلات - مؤسسة الإصلاح الخيرية
cd /d "%~dp0"

if not exist "dist\index.html" (
  echo جاري بناء واجهة التطبيق للمرة الأولى...
  call npm.cmd run build
)

echo.
echo جاري تشغيل منظومة إدارة التطوع والمقابلات على http://localhost:3000 ...
start "" http://localhost:3000
node server/index.js
pause
