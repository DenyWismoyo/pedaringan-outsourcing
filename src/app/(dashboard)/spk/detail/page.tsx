"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { spkService } from "@/services/spkService";
import { SPK } from "@/types/spk";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Loader2, CalendarRange, Building2 } from "lucide-react";
import { format, isValid } from "date-fns"; // Tambah isValid
import { id as idLocale } from "date-fns/locale";

// Import Tab Components
import { SPKOverviewTab } from "@/components/spk/spk-overview-tab";
import { SPKManpowerTab } from "@/components/spk/spk-manpower-tab";
import { SPKTeamManager } from "@/components/spk/spk-team-manager";
import { SPKDocumentsTab } from "@/components/spk/spk-documents-tab";
import { SPKSettingsTab } from "@/components/spk/spk-settings-tab";
import { SPKClientPortalTab } from "@/components/spk/spk-client-portal-tab";

// Helper aman untuk format tanggal di UI
const formatDateSafe = (date: any) => {
  if (!date) return "-";
  // Pastikan objek Date valid sebelum diformat
  const d = new Date(date);
  if (!isValid(d)) return "-";
  return format(d, "dd MMM yyyy", { locale: idLocale });
};

export default function SPKDetailPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = searchParams.get("id");

  const [spk, setSpk] = useState<SPK | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSPK = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await spkService.getSPKById(id);
      setSpk(data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchSPK();
    } else {
      router.push("/spk");
    }
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!spk) {
    return <div className="p-8 text-center">Data SPK tidak ditemukan.</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header Navigation */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Kembali
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{spk.dinasName || "Tanpa Nama Dinas"}</h1>
          <p className="text-sm text-slate-500 flex items-center gap-2">
            <Building2 className="h-3 w-3" /> {spk.title || "Tanpa Judul"}
          </p>
        </div>
      </div>

      {/* Summary Card Kecil */}
      <div className="flex items-center gap-4 p-4 bg-white border border-slate-200/90 rounded-xl shadow-xs">
         <div className="flex items-center gap-2 text-sm text-slate-600">
            <CalendarRange className="h-4 w-4 text-blue-500" />
            <span>Periode: </span>
            <span className="font-medium text-slate-900">
               {/* FIX: Gunakan helper formatDateSafe untuk mencegah crash */}
               {formatDateSafe(spk.startDate)} 
               <span className="mx-2">-</span>
               {formatDateSafe(spk.endDate)}
            </span>
         </div>
         <div className={`px-2 py-0.5 text-xs font-bold rounded ${spk.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
            {(spk.status || "UNKNOWN").toUpperCase()}
         </div>
      </div>

      {/* Tabs Content */}
      <Tabs defaultValue="team" className="space-y-4">
        <TabsList className="bg-slate-100/80 border border-slate-200/80 p-1 rounded-xl w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="manpower">Formasi & Gaji</TabsTrigger>
          <TabsTrigger value="team">Tim Lapangan</TabsTrigger>
          <TabsTrigger value="settings">Jadwal & Shift</TabsTrigger>
          <TabsTrigger value="documents">Arsip Dokumen</TabsTrigger>
          <TabsTrigger value="client-portal">Portal Klien</TabsTrigger>
        </TabsList>

        {/* Pass data spk ke komponen anak hanya jika spk ada (redundant check but safe) */}
        
        <TabsContent value="overview">
           <SPKOverviewTab spk={spk} onUpdate={fetchSPK} />
        </TabsContent>
        
        <TabsContent value="manpower">
           <SPKManpowerTab spk={spk} onUpdate={fetchSPK} />
        </TabsContent>
        
        <TabsContent value="team">
           <SPKTeamManager spk={spk} />
        </TabsContent>

        <TabsContent value="settings">
            <SPKSettingsTab spk={spk} onUpdate={fetchSPK} />
        </TabsContent>

        <TabsContent value="documents">
            <SPKDocumentsTab spk={spk} onUpdate={fetchSPK} />
        </TabsContent>

        <TabsContent value="client-portal">
            <SPKClientPortalTab spk={spk} onUpdate={fetchSPK} />
        </TabsContent>
      </Tabs>
    </div>
  );
}