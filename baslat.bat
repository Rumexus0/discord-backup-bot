@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Discord Backup Bot

if not exist ".env" (
    echo [HATA] .env dosyasi bulunamadi!
    echo .env.example dosyasini .env olarak kopyalayip bilgilerinizi girin.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Bagimliliklar yukleniyor...
    call npm install
    if errorlevel 1 (
        echo [HATA] npm install basarisiz oldu.
        pause
        exit /b 1
    )
)

if not exist "dist\index.js" (
    echo Proje derleniyor...
    call npm run build
    if errorlevel 1 (
        echo [HATA] Build basarisiz oldu.
        pause
        exit /b 1
    )
)

echo Bot baslatiliyor...
node dist\index.js
set EXIT_CODE=%errorlevel%

echo.
echo Bot durduruldu (cikis kodu: %EXIT_CODE%).
pause
exit /b %EXIT_CODE%
