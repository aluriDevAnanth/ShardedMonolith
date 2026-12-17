pub mod supervisor;
pub mod virtual_disk;

use supervisor::{ClusterSupervisor, EngineConfig, EngineStatus};
use virtual_disk::{get_platform_mount_engine, MountedDiskInfo};

#[tauri::command]
async fn mount_disk(bucket: String, mount_point: String) -> Result<MountedDiskInfo, String> {
    let engine = get_platform_mount_engine();
    engine.mount(&bucket, &mount_point).await
}

#[tauri::command]
async fn unmount_disk(mount_point: String) -> Result<(), String> {
    let engine = get_platform_mount_engine();
    engine.unmount(&mount_point).await
}

#[tauri::command]
async fn open_in_file_manager(target: String) -> Result<(), String> {
    let engine = get_platform_mount_engine();
    engine.open_in_file_manager(&target).await
}

#[tauri::command]
async fn list_mounted_disks() -> Result<Vec<MountedDiskInfo>, String> {
    let engine = get_platform_mount_engine();
    engine.list_mounted().await
}

#[tauri::command]
async fn start_s3_engine(config: EngineConfig) -> Result<EngineStatus, String> {
    let supervisor = ClusterSupervisor::global();
    supervisor.start_engine(config).await
}

#[tauri::command]
async fn stop_s3_engine() -> Result<(), String> {
    let supervisor = ClusterSupervisor::global();
    supervisor.stop_engine().await
}

#[tauri::command]
async fn restart_s3_engine(config: EngineConfig) -> Result<EngineStatus, String> {
    let supervisor = ClusterSupervisor::global();
    let _ = supervisor.stop_engine().await;
    supervisor.start_engine(config).await
}

#[tauri::command]
async fn get_s3_engine_status() -> Result<EngineStatus, String> {
    let supervisor = ClusterSupervisor::global();
    Ok(supervisor.get_status().await)
}

#[tauri::command]
async fn get_s3_engine_logs(since_line: usize) -> Result<Vec<String>, String> {
    let supervisor = ClusterSupervisor::global();
    Ok(supervisor.get_logs(since_line).await)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|_app| {
            let supervisor = ClusterSupervisor::global();
            supervisor.start_monitor();
            let sup = supervisor.clone();
            tauri::async_runtime::spawn(async move {
                let _ = sup.start_engine(EngineConfig::default()).await;
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            mount_disk,
            unmount_disk,
            open_in_file_manager,
            list_mounted_disks,
            start_s3_engine,
            stop_s3_engine,
            restart_s3_engine,
            get_s3_engine_status,
            get_s3_engine_logs,
        ])
        .build(tauri::generate_context!())
        .expect("error while building ShardedMonolith desktop application")
        .run(|_app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                let supervisor = ClusterSupervisor::global();
                tauri::async_runtime::block_on(async {
                    supervisor.shutdown().await;
                });
            }
        });
}
