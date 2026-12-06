@echo off
setlocal enabledelayedexpansion

title ShardedMonolith S3 Desktop Console
cd /d "%~dp0"

if not defined PORT set PORT=9000
if not defined STORAGE_ROOT set STORAGE_ROOT=./data

cls
echo ==============================================================================
echo                      SHARDEDMONOLITH S3 STORAGE CLUSTER
echo                      Native Desktop Application Launcher
echo ==============================================================================
echo   Storage Root : %STORAGE_ROOT%
echo   Gateway Port : %PORT%
echo ==============================================================================
echo.

where cargo >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Rust toolchain cargo was not found in PATH!
    echo Please install Rust from https://rustup.rs
    echo.
    pause
    exit /b 1
)

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js was not found in PATH!
    echo Please install Node.js (v18+) from https://nodejs.org
    echo.
    pause
    exit /b 1
)

if not exist "admin-desktop\node_modules\@tauri-apps\cli" (
    echo [INFO] Installing frontend dependencies in admin-desktop...
    cd admin-desktop
    call npm install
    cd ..
)

if not exist "target\debug\ShardedMonolith.exe" if not exist "target\release\ShardedMonolith.exe" (
    echo [INFO] Pre-compiling S3 engine binary ^(ShardedMonolith^)...
    cargo build --bin ShardedMonolith
)

echo [+] Launching ShardedMonolith Native Desktop Application...
cd admin-desktop
call npm run tauri dev
cd ..
echo [*] Services stopped cleanly.
