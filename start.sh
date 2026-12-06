#!/usr/bin/env bash
# ==============================================================================
# ShardedMonolith - Direct Desktop Application Launcher (Linux / macOS / WSL)
# ==============================================================================

set -e

# ANSI Color Codes
CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
PURPLE='\033[0;35m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${PORT:-9000}"
STORAGE_ROOT="${STORAGE_ROOT:-./data}"
SKIP_AUTH="${SKIP_AUTH:-0}"

echo -e "${CYAN}"
cat << "EOF"
  ____  _                   _          _ __  __             _ _ _   _     
 / ___|| |__   __ _ _ __ __| | ___  __| |  \/  | ___  _ __   | (_) |_| |__  
 \___ \| '_ \ / _` | '__/ _` |/ _ \/ _` | |\/| |/ _ \| '_ \  | | | __| '_ \ 
  ___) | | | | (_| | | | (_| |  __/ (_| | |  | | (_) | | | | | | | |_| | | |
 |____/|_| |_|\__,_|_|  \__,_|\___|\__,_|_|  |_|\___/|_| |_| |_|_|\__|_| |_|
EOF
echo -e "${NC}"
echo -e "${PURPLE}  ⚡ Launching ShardedMonolith Native Desktop Application...${NC}"
echo -e "  Storage Root : ${STORAGE_ROOT}"
echo -e "  Gateway Port : ${PORT}\n"

if ! command -v cargo &> /dev/null; then
    echo -e "${RED}❌ Rust toolchain (cargo) was not found in PATH!${NC}"
    echo -e "${YELLOW}👉 Install Rust from https://rustup.rs${NC}"
    exit 1
fi

if ! command -v node &> /dev/null || ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ Node.js and npm are required to run the Desktop Application!${NC}"
    echo -e "${YELLOW}👉 Install Node.js from https://nodejs.org${NC}"
    exit 1
fi

if [ ! -d "admin-desktop/node_modules" ] || [ ! -d "admin-desktop/node_modules/@tauri-apps/cli" ]; then
    echo -e "${YELLOW}📦 Installing frontend dependencies in admin-desktop...${NC}"
    (cd admin-desktop && npm install)
fi

if [ ! -f "target/debug/ShardedMonolith" ] && [ ! -f "target/release/ShardedMonolith" ] && [ ! -f "target/debug/ShardedMonolith.exe" ] && [ ! -f "target/release/ShardedMonolith.exe" ]; then
    echo -e "${YELLOW}🔨 Pre-compiling S3 engine binary (ShardedMonolith)...${NC}"
    cargo build --bin ShardedMonolith
fi

echo -e "${GREEN}🚀 Starting Tauri v2 Desktop Shell...${NC}\n"
cd admin-desktop
npm run tauri dev
echo -e "\n${GREEN}✨ ShardedMonolith Desktop closed cleanly.${NC}"
