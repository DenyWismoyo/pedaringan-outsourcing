// LOKASI FILE: src/hooks/useAttendance.ts
"use client";

import { useState, useEffect, useCallback } from "react";
import { attendanceService } from "@/services/attendanceService";
import { AttendanceLog } from "@/types/attendance";
import { toast } from "sonner";

// Parameter filter untuk hook
interface FilterParams {
  startDate?: Date;
  endDate?: Date;
  spkId?: string;
  workerId?: string; // Tambahkan workerId agar lebih fleksibel
}

export function useAttendance(initialFilters?: FilterParams) {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(true);
  
  // State tambahan jika ingin mendukung pagination di masa depan
  const [hasMore, setHasMore] = useState(false);

  // Fungsi fetch dengan parameter dinamis
  const fetchLogs = useCallback(async (filters?: FilterParams) => {
    setLoading(true);
    try {
      // Gabungkan initial filters dengan filter baru jika ada
      const params = { ...initialFilters, ...filters };
      
      // PERBAIKAN DI SINI:
      // attendanceService.getLogs sekarang mengembalikan object { data, lastDoc, hasMore }
      // bukan langsung array.
      const result = await attendanceService.getLogs(params);
      
      // Ambil array datanya saja
      setLogs(result.data); 
      setHasMore(result.hasMore);
      
    } catch (error) {
      console.error(error);
      toast.error("Gagal mengambil data presensi");
    } finally {
      setLoading(false);
    }
  }, [initialFilters]); // Dependency ke initialFilters agar stabil

  // Initial Load
  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const addSimulatedLog = async (data: any) => {
    try {
      await attendanceService.checkIn(data); 
      toast.success("Laporan berhasil masuk");
      fetchLogs(); // Refresh setelah add
      return true;
    } catch (error) {
      toast.error("Gagal mengirim laporan");
      return false;
    }
  };

  return {
    logs,
    loading,
    hasMore, // Return hasMore jika UI membutuhkannya
    refresh: fetchLogs, 
    addSimulatedLog
  };
}