#!/usr/bin/env python3
"""
ShardedMonolith - Direct Desktop Application Launcher
Works across Windows, macOS, and Linux.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
ADMIN_DESKTOP_DIR = ROOT_DIR / "admin-desktop"


def main():
    port = int(os.environ.get("PORT", "9000"))
    storage_root = os.environ.get("STORAGE_ROOT", "./data")
    skip_auth = os.environ.get("SKIP_AUTH") == "1"

    print("\033[96m" + r"""
  ____  _                   _          _ __  __             _ _ _   _     
 / ___|| |__   __ _ _ __ __| | ___  __| |  \/  | ___  _ __   | (_) |_| |__  
 \___ \| '_ \ / _` | '__/ _` |/ _ \/ _` | |\/| |/ _ \| '_ \  | | | __| '_ \ 
  ___) | | | | (_| | | | (_| |  __/ (_| | |  | | (_) | | | | | | | |_| | | |
 |____/|_| |_|\__,_|_|  \__,_|\___|\__,_|_|  |_|\___/|_| |_| |_|_|\__|_| |_|
""" + "\033[0m")
    print("\033[95m  ⚡ Launching ShardedMonolith Native Desktop Application...\033[0m")
    print(f"  Storage Root : {storage_root}")
    print(f"  Gateway Port : {port}\n")

    if not shutil.which("cargo"):
        print("\033[91m❌ Rust toolchain (cargo) was not found in PATH!\033[0m")
        print("\033[93m👉 Install Rust from https://rustup.rs and restart your terminal.\033[0m")
        sys.exit(1)

    if not shutil.which("node") or not shutil.which("npm"):
        print("\033[91m❌ Node.js and npm are required to run the Desktop Application!\033[0m")
        print("\033[93m👉 Install Node.js from https://nodejs.org\033[0m")
        sys.exit(1)

    node_modules = ADMIN_DESKTOP_DIR / "node_modules"
    tauri_cli = node_modules / "@tauri-apps" / "cli"
    if not node_modules.exists() or not tauri_cli.exists():
        print("\033[93m📦 Installing frontend dependencies in admin-desktop...\033[0m")
        subprocess.check_call(["npm", "install"], cwd=str(ADMIN_DESKTOP_DIR), shell=(sys.platform == "win32"))

    env = os.environ.copy()
    env["PORT"] = str(port)
    env["STORAGE_ROOT"] = str(storage_root)
    if skip_auth:
        env["SKIP_AUTH"] = "1"

    print("\033[92m🚀 Starting Tauri v2 Desktop Shell...\033[0m\n")
    try:
        subprocess.check_call(["npm", "run", "tauri", "dev"], cwd=str(ADMIN_DESKTOP_DIR), env=env, shell=(sys.platform == "win32"))
    except KeyboardInterrupt:
        pass
    print("\n\033[92m✨ ShardedMonolith Desktop closed cleanly.\033[0m")


if __name__ == "__main__":
    main()
