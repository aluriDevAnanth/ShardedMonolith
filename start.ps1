<#
.SYNOPSIS
    ShardedMonolith - Direct Desktop Application Launcher
.DESCRIPTION
    Launches the Native Desktop Application (Tauri v2 + React 19).
    The S3 storage engine and all settings are controlled directly from the UI.
.PARAMETER Port
    Optional default port number for the S3 REST Gateway (default: 9000).
.PARAMETER StorageRoot
    Optional default path to storage directory (default: ./data).
.PARAMETER SkipAuth
    Optional switch to bypass AWS SigV4 authentication verification.
.EXAMPLE
    .\start.ps1
#>

[CmdletBinding()]
param(
    [Parameter()]
    [int]$Port = 9000,

    [Parameter()]
    [string]$StorageRoot = "./data",

    [Parameter()]
    [switch]$SkipAuth
)

$ErrorActionPreference = "Stop"

# Set script location as working directory
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

# Setup environment variables
$env:PORT = "$Port"
$env:STORAGE_ROOT = "$StorageRoot"
if ($SkipAuth) {
    $env:SKIP_AUTH = "1"
}

Write-Host ""
Write-Host "  ____  _                   _          _ __  __             _ _ _   _     " -ForegroundColor Cyan
Write-Host " / ___|| |__   __ _ _ __ __| | ___  __| |  \/  | ___  _ __   | (_) |_| |__  " -ForegroundColor Cyan
Write-Host " \___ \| '_ \ / _` | '__/ _` |/ _ \/ _` | |\/| |/ _ \| '_ \  | | | __| '_ \ " -ForegroundColor Cyan
Write-Host "  ___) | | | | (_| | | | (_| |  __/ (_| | |  | | (_) | | | | | | | |_| | | |" -ForegroundColor Cyan
Write-Host " |____/|_| |_|\__,_|_|  \__,_|\___|\__,_|_|  |_|\___/|_| |_| |_|_|\__|_| |_|" -ForegroundColor Cyan
Write-Host ""
Write-Host "  [+] Launching ShardedMonolith Native Desktop Application..." -ForegroundColor Magenta
Write-Host "  --------------------------------------------------------------------------------" -ForegroundColor DarkGray
Write-Host "  Storage Root : $StorageRoot" -ForegroundColor Gray
Write-Host "  Gateway Port : $Port" -ForegroundColor Gray
$authStatus = if ($env:SKIP_AUTH -eq "1") { "ENABLED (SKIP_AUTH=1)" } else { "DISABLED" }
Write-Host "  SigV4 Bypass : $authStatus" -ForegroundColor Gray
Write-Host "  --------------------------------------------------------------------------------" -ForegroundColor DarkGray
Write-Host ""

# 1. Verify Rust Toolchain
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Rust toolchain (cargo) was not found in PATH!" -ForegroundColor Red
    Write-Host "==> Install Rust from https://rustup.rs and restart your terminal." -ForegroundColor Yellow
    exit 1
}

# Ensure rustup has a valid default toolchain
$toolchainCheck = & rustup show 2>&1 | Out-String
if ($toolchainCheck -match "no active toolchain") {
    Write-Host "[INFO] Configuring stable Rust toolchain via rustup..." -ForegroundColor Yellow
    & rustup default stable
}

# 2. Verify Node.js & npm
if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js and npm are required for the Desktop application!" -ForegroundColor Red
    Write-Host "==> Please install Node.js (v18+) from https://nodejs.org" -ForegroundColor Yellow
    exit 1
}

# 3. Ensure frontend dependencies in admin-desktop
if (-not (Test-Path "admin-desktop/node_modules") -or -not (Test-Path "admin-desktop/node_modules/@tauri-apps/cli")) {
    Write-Host "[INFO] Installing frontend dependencies in admin-desktop..." -ForegroundColor Yellow
    Push-Location "admin-desktop"
    try {
        npm install
    } finally {
        Pop-Location
    }
}

# 4. Ensure S3 engine binary is pre-compiled for instant startup
if (-not (Test-Path "target/debug/ShardedMonolith.exe") -and -not (Test-Path "target/release/ShardedMonolith.exe")) {
    Write-Host "[INFO] Pre-compiling S3 engine binary (ShardedMonolith)..." -ForegroundColor Yellow
    cargo build --bin ShardedMonolith
}

# 5. Direct Launch of Tauri v2 Desktop Application
Write-Host "[+] Starting ShardedMonolith Desktop Application..." -ForegroundColor Green
Push-Location "admin-desktop"
try {
    npm run tauri dev
} finally {
    Pop-Location
    Write-Host "`n[*] ShardedMonolith Desktop closed cleanly." -ForegroundColor Green
}
