@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo === MrHexaTheSpy ===
echo.

:: Инициализация БД
python -m server.seed_data
if errorlevel 1 (
    echo [ОШИБКА] Не удалось инициализировать БД
    pause
    exit /b 1
)

echo.
echo Сервер запускается на http://127.0.0.1:8080
echo Нажмите Ctrl+C для остановки
echo.

start http://127.0.0.1:8080
uvicorn server.main:app --host 127.0.0.1 --port 8080
pause
