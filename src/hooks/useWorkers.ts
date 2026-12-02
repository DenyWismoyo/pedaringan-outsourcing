// LOKASI FILE: src/hooks/useWorkers.ts
"use client";

import { useState, useEffect, useCallback } from "react";
import { workerService } from "@/services/workerService";
import { Worker } from "@/types/worker";
import { toast } from "sonner";

interface WorkerFilters {
  status?: string;
  unit?: string;
  availability?: string;
}

export function useWorkers(initialFilters?: WorkerFilters) {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch dengan kemampuan menerima filter override
  const fetchWorkers = useCallback(async (filtersOverride?: WorkerFilters) => {
    setLoading(true);
    try {
      const activeFilters = { ...initialFilters, ...filtersOverride };
      const data = await workerService.getWorkers(activeFilters);
      setWorkers(data);
    } catch (error) {
      toast.error("Gagal mengambil data pekerja");
    } finally {
      setLoading(false);
    }
  }, [initialFilters]);

  useEffect(() => {
    fetchWorkers();
  }, [fetchWorkers]);

  const addWorker = async (data: any) => {
    try {
      await workerService.addWorker(data);
      toast.success("Pekerja berhasil ditambahkan");
      fetchWorkers(); 
      return true;
    } catch (error) {
      toast.error("Gagal menambah pekerja");
      return false;
    }
  };

  const updateWorker = async (id: string, data: any) => {
    try {
      await workerService.updateWorker(id, data);
      toast.success("Data pekerja berhasil diperbarui");
      fetchWorkers();
      return true;
    } catch (error) {
      toast.error("Gagal memperbarui data");
      return false;
    }
  };

  const deleteWorker = async (id: string) => {
    if (!confirm("Apakah Anda yakin ingin menghapus data ini?")) return;
    
    try {
      await workerService.deleteWorker(id);
      toast.success("Data dihapus");
      fetchWorkers();
    } catch (error) {
      toast.error("Gagal menghapus data");
    }
  };

  return {
    workers,
    loading,
    refresh: fetchWorkers,
    addWorker,
    updateWorker,
    deleteWorker
  };
}