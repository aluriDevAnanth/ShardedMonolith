import React from "react";
import { AdminProvider, useAdmin } from "./context/AdminContext";
import { Sidebar } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { ToastContainer } from "./components/layout/ToastContainer";

// 10 Tabs
import { OverviewTab } from "./components/tabs/OverviewTab";
import { BucketsTab } from "./components/tabs/BucketsTab";
import { ObjectsTab } from "./components/tabs/ObjectsTab";
import { VirtualDisksTab } from "./components/tabs/VirtualDisksTab";
import { BucketConfigTab } from "./components/tabs/BucketConfigTab";
import { MeshTab } from "./components/tabs/MeshTab";
import { GlacierTab } from "./components/tabs/GlacierTab";
import { CorruptionTab } from "./components/tabs/CorruptionTab";
import { IamTab } from "./components/tabs/IamTab";
import { AuditTab } from "./components/tabs/AuditTab";
import { LogsTab } from "./components/tabs/LogsTab";

// Modals
import { MediaPreviewModal } from "./components/modals/MediaPreviewModal";
import { PresignedUrlModal } from "./components/modals/PresignedUrlModal";
import { ShardPlacementModal } from "./components/modals/ShardPlacementModal";
import { MountDiskModal } from "./components/modals/MountDiskModal";
import { MultipartManagerModal } from "./components/modals/MultipartManagerModal";
import { CreateBucketModal } from "./components/modals/CreateBucketModal";
import { UploadFileModal } from "./components/modals/UploadFileModal";
import { AddNodeModal } from "./components/modals/AddNodeModal";
import { GlacierRestoreModal } from "./components/modals/GlacierRestoreModal";
import { CreateIamKeyModal } from "./components/modals/CreateIamKeyModal";
import { MetaInspectorModal } from "./components/modals/MetaInspectorModal";
import { SetupWizard } from "./components/modals/SetupWizard";
import { EngineSettingsModal } from "./components/modals/EngineSettingsModal";

const MainContent: React.FC = () => {
  const { activeTab } = useAdmin();

  return (
    <div className="flex-1 overflow-y-auto p-6">
      {activeTab === "overview" && <OverviewTab />}
      {activeTab === "buckets" && <BucketsTab />}
      {activeTab === "objects" && <ObjectsTab />}
      {activeTab === "virtual_disks" && <VirtualDisksTab />}
      {activeTab === "bucket_config" && <BucketConfigTab />}
      {activeTab === "mesh" && <MeshTab />}
      {activeTab === "glacier" && <GlacierTab />}
      {activeTab === "corruption" && <CorruptionTab />}
      {activeTab === "iam" && <IamTab />}
      {activeTab === "audit" && <AuditTab />}
      {activeTab === "logs" && <LogsTab />}
    </div>
  );
};

export function App() {
  return (
    <AdminProvider>
      <div className="flex h-screen w-screen overflow-hidden bg-slate-950 text-slate-100 font-sans">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <Header />
          <MainContent />
        </div>

        {/* Global Toast Notifications */}
        <ToastContainer />

        {/* Modals & Dialogs */}
        <MediaPreviewModal />
        <PresignedUrlModal />
        <ShardPlacementModal />
        <MountDiskModal />
        <MultipartManagerModal />
        <CreateBucketModal />
        <UploadFileModal />
        <AddNodeModal />
        <GlacierRestoreModal />
        <CreateIamKeyModal />
        <MetaInspectorModal />
        <SetupWizard />
        <EngineSettingsModal />
      </div>
    </AdminProvider>
  );
}

export default App;