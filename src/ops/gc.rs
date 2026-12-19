use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use tokio::sync::{mpsc, oneshot};

/// Asynchronous Garbage Collection tasks.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum GcTask {
    /// Delete an individual shard or temporary file.
    PurgeFile(PathBuf),
    /// Recursively delete an expired multipart or object directory.
    PurgeDirectory(PathBuf),
}

/// Client handle for enqueueing background GC work.
#[derive(Debug, Clone)]
pub struct GarbageCollector {
    tx: mpsc::Sender<GcTask>,
    purged_count: Arc<AtomicUsize>,
}

impl GarbageCollector {
    /// Creates a new `GarbageCollector` and paired `GcWorker`.
    pub fn new(capacity: usize) -> (Self, GcWorker) {
        let (tx, rx) = mpsc::channel(capacity.max(1));
        let purged_count = Arc::new(AtomicUsize::new(0));

        let gc = Self {
            tx,
            purged_count: Arc::clone(&purged_count),
        };

        let worker = GcWorker {
            rx,
            purged_count,
        };

        (gc, worker)
    }

    /// Schedules a task into the non-blocking background queue.
    pub async fn schedule(&self, task: GcTask) -> Result<(), String> {
        self.tx
            .send(task)
            .await
            .map_err(|e| format!("Failed to enqueue GC task: {}", e))
    }

    /// Returns the total number of successfully executed purge operations.
    pub fn purged_count(&self) -> usize {
        self.purged_count.load(Ordering::SeqCst)
    }
}

/// Background worker that executes physical filesystem purge tasks.
pub struct GcWorker {
    rx: mpsc::Receiver<GcTask>,
    purged_count: Arc<AtomicUsize>,
}

impl GcWorker {
    /// Executes a single GC purge task.
    pub fn execute_task(task: &GcTask) -> io::Result<()> {
        match task {
            GcTask::PurgeFile(path) => {
                if path.exists() {
                    fs::remove_file(path)?;
                }
            }
            GcTask::PurgeDirectory(path) => {
                if path.exists() {
                    fs::remove_dir_all(path)?;
                }
            }
        }
        Ok(())
    }

    /// Runs the worker processing loop until a shutdown signal is received or the queue closes.
    pub async fn run(mut self, mut shutdown_rx: oneshot::Receiver<()>) {
        loop {
            tokio::select! {
                _ = &mut shutdown_rx => {
                    break;
                }
                task_opt = self.rx.recv() => {
                    match task_opt {
                        Some(task) => {
                            if Self::execute_task(&task).is_ok() {
                                self.purged_count.fetch_add(1, Ordering::SeqCst);
                            }
                        }
                        None => break, // All senders dropped
                    }
                }
            }
        }
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::fs::File;
    use std::io::Write;
    use std::time::Duration;
    use uuid::Uuid;

    #[tokio::test]
    pub async fn test_gc() {
        let temp_dir = std::env::temp_dir().join(format!("sharded_monolith_gc_test_{}", Uuid::new_v4()));
        fs::create_dir_all(&temp_dir).expect("Create temp dir failed");

        // 1. Create a dummy shard file to purge
        let test_file = temp_dir.join("dangling_part.1");
        {
            let mut f = File::create(&test_file).expect("Create test file failed");
            f.write_all(b"dangling shard bytes").expect("Write test file failed");
        }
        assert!(test_file.exists());

        // 2. Create a dummy multipart directory to purge
        let test_subdir = temp_dir.join("multipart_upload_tmp");
        fs::create_dir_all(&test_subdir).expect("Create test subdir failed");
        let sub_file = test_subdir.join("part.1");
        File::create(&sub_file).expect("Create subfile failed");
        assert!(test_subdir.exists());

        // 3. Initialize Garbage Collector & spawn worker
        let (gc, worker) = GarbageCollector::new(16);
        let (shutdown_tx, shutdown_rx) = oneshot::channel();
        let worker_handle = tokio::spawn(worker.run(shutdown_rx));

        // 4. Enqueue purge tasks
        gc.schedule(GcTask::PurgeFile(test_file.clone()))
            .await
            .expect("Schedule file purge failed");
        gc.schedule(GcTask::PurgeDirectory(test_subdir.clone()))
            .await
            .expect("Schedule dir purge failed");

        // 5. Allow worker brief time to process tasks
        tokio::time::sleep(Duration::from_millis(50)).await;

        // 6. Verify items are purged from disk
        assert!(!test_file.exists(), "Target file should be deleted by GC");
        assert!(!test_subdir.exists(), "Target directory should be deleted by GC");
        assert_eq!(gc.purged_count(), 2, "Purged count metric must equal 2");

        // 7. Clean shutdown
        let _ = shutdown_tx.send(());
        let _ = worker_handle.await;
        let _ = fs::remove_dir_all(&temp_dir);
    }
}
