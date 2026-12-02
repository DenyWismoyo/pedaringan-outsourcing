"use client";

import { useState } from "react";
import { useSPK } from "@/hooks/useSPK";
import { spkService } from "@/services/spkService";
import { SPK } from "@/types/spk";
import { SPKCard } from "@/components/spk/spk-card";
import { SPKFormDialog } from "@/components/spk/spk-form-dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, Archive, FolderOpen, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function SPKPage() {
  const router = useRouter();
  const { dataSPK, loading, refresh, addSPK, deleteSPK } = useSPK();
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("active");
  
  // State untuk Mode Edit
  const [editingSPK, setEditingSPK] = useState<SPK | null>(null);

  const filteredData = dataSPK.filter((spk) => {
    const matchesSearch = spk.dinasName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          spk.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          spk.spkNumber.toLowerCase().includes(searchTerm.toLowerCase());
    
    const isArchived = spk.status === 'archived';
    
    const matchesTab = activeTab === "archived" 
        ? (isArchived || spk.status === 'terminated')
        : (!isArchived && spk.status !== 'terminated');

    return matchesSearch && matchesTab;
  });

  const handleArchive = async (id: string) => {
    if (!confirm("Arsip kontrak ini? Kontrak akan dipindahkan ke tab Arsip.")) return;
    try {
        await spkService.changeSPKStatus(id, 'archived');
        toast.success("Kontrak berhasil diarsipkan");
        refresh();
    } catch (e) {
        toast.error("Gagal mengarsipkan");
    }
  };

  const handleActivate = async (id: string) => {
    if (!confirm("Aktifkan kembali kontrak ini?")) return;
    try {
        await spkService.changeSPKStatus(id, 'active');
        toast.success("Kontrak kembali aktif");
        refresh();
    } catch (e) {
        toast.error("Gagal mengaktifkan");
    }
  };

  const handleUpdateSPK = async (data: any) => {
      if (!editingSPK) return false;
      try {
          // Kita pastikan payload sesuai dengan Partial<SPK>
          // Jika startDate/endDate merah, biasanya karena data.startDate masih string dari form input date
          // Kita konversi eksplisit ke Date object.
          const payload: Partial<SPK> = {
              spkNumber: data.spkNumber,
              dinasName: data.dinasName,
              title: data.title,
              startDate: new Date(data.startDate),
              endDate: new Date(data.endDate)
          };

          await spkService.updateSPK(editingSPK.id, payload);
          toast.success("Data kontrak diperbarui");
          setEditingSPK(null); 
          refresh();
          return true;
      } catch (e) {
          toast.error("Gagal update data");
          return false;
      }
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Manajemen Kontrak (SPK)</h1>
          <p className="admin-page-subtitle">Kelola daftar kontrak kerja dinas, lokasi penempatan, dan alokasi personil.</p>
        </div>
        <SPKFormDialog onSuccess={addSPK} />
      </div>

      {/* Tabs & Search */}
      <Tabs defaultValue="active" value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 mb-6">
              <TabsList className="admin-tabs-scrollable">
                  <TabsTrigger value="active" className="admin-tab-trigger flex items-center gap-2">
                      <FolderOpen className="h-4 w-4" /> 
                      Proyek Aktif
                  </TabsTrigger>
                  <TabsTrigger value="archived" className="admin-tab-trigger flex items-center gap-2">
                      <Archive className="h-4 w-4" /> 
                      Arsip / Selesai
                  </TabsTrigger>
              </TabsList>

              <div className="relative w-full md:w-80">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input 
                    placeholder="Cari nama dinas atau nomor SPK..." 
                    className="admin-search-box pl-9.5 text-xs sm:text-sm font-medium"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
              </div>
          </div>

          {/* Konten Aktif */}
          <TabsContent value="active" className="mt-0">
             {loading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin text-indigo-600 h-8 w-8" /></div>
             ) : filteredData.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-slate-200">
                    <p className="text-slate-400 font-medium text-sm">Tidak ada kontrak aktif ditemukan.</p>
                </div>
             ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredData.map((spk) => (
                        <SPKCard 
                            key={spk.id} 
                            spk={spk} 
                            onDetail={(id) => router.push(`/spk/detail?id=${id}`)}
                            onDelete={deleteSPK}
                            onArchive={handleArchive}
                            onActivate={handleActivate}
                            onEdit={setEditingSPK}
                        />
                    ))}
                </div>
             )}
          </TabsContent>

          {/* Konten Arsip */}
          <TabsContent value="archived" className="mt-0">
             {loading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin text-indigo-600 h-8 w-8" /></div>
             ) : filteredData.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-slate-200">
                    <p className="text-slate-400 font-medium text-sm">Belum ada kontrak yang diarsipkan.</p>
                </div>
             ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredData.map((spk) => (
                        <SPKCard 
                            key={spk.id} 
                            spk={spk} 
                            onDetail={(id) => router.push(`/spk/detail?id=${id}`)}
                            onDelete={deleteSPK}
                            onArchive={handleArchive}
                            onActivate={handleActivate}
                            onEdit={setEditingSPK}
                        />
                    ))}
                </div>
             )}
          </TabsContent>
      </Tabs>

      {/* Dialog Edit (Controlled) */}
      {editingSPK && (
          <SPKFormDialog 
             initialData={editingSPK}
             onSuccess={handleUpdateSPK}
             open={true}
             onOpenChange={(open) => !open && setEditingSPK(null)}
          />
      )}

    </div>
  );
}