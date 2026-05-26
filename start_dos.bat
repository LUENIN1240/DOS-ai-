@echo off
chcp 65001 >nul
title DOS
echo 🌟 启动 DOS 电台...
cd /d "%~dp0"
start /min node src/server.js
timeout /t 3 >nul
start http://localhost:8080
echo DOS 已启动，按任意键隐藏此窗口
pause >nul
exit
