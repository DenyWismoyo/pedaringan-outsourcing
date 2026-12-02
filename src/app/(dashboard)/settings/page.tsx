"use client";

import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
// Import komponen tab
import { SettingsProfileTab } from "@/components/settings/settings-profile-tab";
import { SettingsPositionsTab } from "@/components/settings/settings-positions-tab"; // Pastikan file ini sudah menerima props 'initialData'
import { SettingsSPKSchedule } from "@/components/settings/settings-spk-schedule";
import { SettingsWorkUnitTab } from "@/components/settings/settings-work-unit-tab";
import { SettingsAutomationTab } from "@/components/settings/settings-automation-tab";
import { SettingsRbacAuditTab } from "@/components/settings/settings-rbac-audit-tab";
import { settingsService, AppSettings } from "@/services/settingsService"; // Pastikan AppSettings diexport dari sini
import { Loader2 } from "lucide-react";

export default function SettingsPage() {
  // State untuk menyimpan data settings global yang diambil dari server
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch Settings saat halaman dimuat pertama kali
  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await settingsService.getSettings();
        setSettings(data);
      } catch (error) {
        console.error("Gagal memuat settings:", error);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  // Tampilkan loading saat data sedang diambil
  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  // Jika data gagal dimuat (opsional handler)
  if (!settings) {
    return <div className="p-8 text-center text-red-500">Gagal memuat data konfigurasi.</div>;
  }

  return (
    <div className="space-y-6 pb-20">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Pengaturan Sistem</h1>
          <p className="admin-page-subtitle">
            Kelola profil perusahaan, kebijakan gaji & potongan, jam kerja shift, dan unit penempatan.
          </p>
        </div>
      </div>

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="admin-tabs-scrollable">
          <TabsTrigger value="profile" className="admin-tab-trigger">Profil Perusahaan</TabsTrigger>
          <TabsTrigger value="positions" className="admin-tab-trigger">Aturan Potongan & Gaji</TabsTrigger>
          <TabsTrigger value="schedule" className="admin-tab-trigger">Jadwal & Shift</TabsTrigger>
          <TabsTrigger value="work-units" className="admin-tab-trigger">Unit Kerja</TabsTrigger>
          <TabsTrigger value="automation" className="admin-tab-trigger">Autopilot & WA Bot</TabsTrigger>
          <TabsTrigger value="rbac-audit" className="admin-tab-trigger">Hak Akses & Audit SPI</TabsTrigger>
        </TabsList>
        
        <TabsContent value="profile" className="space-y-4">
          <SettingsProfileTab initialData={settings} />
        </TabsContent>
        
        <TabsContent value="positions" className="space-y-4">
          <SettingsPositionsTab initialData={settings} />
        </TabsContent>

        <TabsContent value="schedule" className="space-y-4">
          <SettingsSPKSchedule />
        </TabsContent>

        <TabsContent value="work-units" className="space-y-4">
          <SettingsWorkUnitTab />
        </TabsContent>

        <TabsContent value="automation" className="space-y-4">
          <SettingsAutomationTab />
        </TabsContent>

        <TabsContent value="rbac-audit" className="space-y-4">
          <SettingsRbacAuditTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}