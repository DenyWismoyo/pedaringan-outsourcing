// LOKASI FILE: src/components/attendance/attendance-simulation-dialog.tsx
"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Zap } from "lucide-react";
import { workerService } from "@/services/workerService";
import { spkService } from "@/services/spkService";
import { Worker } from "@/types/worker";
import { SPK } from "@/types/spk";

interface Props {
  onSuccess: (data: any) => Promise<boolean>;
}

export function AttendanceSimulationDialog({ onSuccess }: Props) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Data Master untuk Dropdown
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [spkList, setSpkList] = useState<SPK[]>([]);

  const { register, handleSubmit, setValue, reset } = useForm();

  // Ambil data Pekerja & SPK saat dialog dibuka agar dropdown terisi
  useEffect(() => {
    if (open) {
      workerService.getWorkers().then(setWorkers);
      spkService.getSPK().then(setSpkList);
    }
  }, [open]);

  const onSubmit = async (data: any) => {
    setIsSubmitting(true);
    
    // Cari nama pekerja & judul SPK berdasarkan ID yang dipilih
    const selectedWorker = workers.find(w => w.id === data.workerId);
    const selectedSpk = spkList.find(s => s.id === data.spkId);

    const formattedData = {
      ...data,
      workerName: selectedWorker?.fullName || "Unknown",
      spkTitle: selectedSpk?.title || "Unknown",
    };

    const success = await onSuccess(formattedData);
    setIsSubmitting(false);
    if (success) {
      setOpen(false);
      reset();
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="border-dashed border-blue-400 text-blue-600 bg-blue-50">
          <Zap className="mr-2 h-4 w-4" /> Simulasi Laporan (Mode Test)
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Input Laporan Harian (Admin)</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 py-4">
          
          {/* Dropdown Pilih Pekerja */}
          <div className="grid gap-2">
            <Label>Nama Pekerja</Label>
            <Select onValueChange={(val) => setValue("workerId", val)}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih pekerja..." />
              </SelectTrigger>
              <SelectContent>
                {workers.map((w) => (
                  <SelectItem key={w.id} value={w.id}>{w.fullName}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Dropdown Pilih SPK */}
          <div className="grid gap-2">
            <Label>Lokasi / SPK</Label>
            <Select onValueChange={(val) => setValue("spkId", val)}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih lokasi tugas..." />
              </SelectTrigger>
              <SelectContent>
                {spkList.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.title} ({s.dinasName})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label>Laporan Kegiatan</Label>
            <Input placeholder="Contoh: Patroli keliling area parkir..." {...register("activityLog", { required: true })} />
          </div>

          <div className="flex justify-end mt-4">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Kirim Laporan
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}