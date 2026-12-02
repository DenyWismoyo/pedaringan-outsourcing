// LOKASI FILE: src/hooks/useSPK.ts
"use client";

import { useState, useEffect, useCallback } from "react";
import { spkService } from "@/services/spkService";
import { SPK } from "@/types/spk";
import { toast } from "sonner";

export function useSPK() {
  const [dataSPK, setDataSPK] = useState<SPK[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSPK = useCallback(async () => {
    setLoading(true);
    try {
      const data = await spkService.getSPK();
      setDataSPK(data);
    } catch (error) {
      toast.error("Gagal mengambil data SPK");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSPK();
  }, [fetchSPK]);

  const addSPK = async (data: any) => {
    try {
      await spkService.addSPK(data);
      toast.success("SPK berhasil dibuat");
      fetchSPK();
      return true;
    } catch (error) {
      toast.error("Gagal membuat SPK");
      return false;
    }
  };

  const deleteSPK = async (id: string) => {
    if (!confirm("Hapus kontrak ini? Data tidak bisa dikembalikan.")) return;
    try {
      await spkService.deleteSPK(id);
      toast.success("SPK dihapus");
      fetchSPK();
    } catch (error) {
      toast.error("Gagal menghapus SPK");
    }
  };

  return {
    dataSPK,
    loading,
    refresh: fetchSPK,
    addSPK,
    deleteSPK
  };
}