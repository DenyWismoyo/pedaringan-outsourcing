"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { SPK } from "@/types/spk";
import { format } from "date-fns";

interface SPKFormDialogProps {
  onSuccess: (data: any) => Promise<boolean>;
  initialData?: SPK | null;
  trigger?: React.ReactNode;
  
  // Props baru untuk kontrol eksternal
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function SPKFormDialog({ onSuccess, initialData, trigger, open: controlledOpen, onOpenChange }: SPKFormDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Gunakan state eksternal jika ada, jika tidak gunakan internal
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = onOpenChange || setInternalOpen;

  const { register, handleSubmit, reset, formState: { errors } } = useForm();

  // Reset form saat dialog dibuka
  useEffect(() => {
    if (isOpen) {
        if (initialData) {
            reset({
                spkNumber: initialData.spkNumber,
                dinasName: initialData.dinasName,
                title: initialData.title,
                startDate: formatDateForInput(initialData.startDate),
                endDate: formatDateForInput(initialData.endDate),
            });
        } else {
            reset({
                spkNumber: "", dinasName: "", title: "", startDate: "", endDate: ""
            });
        }
    }
  }, [isOpen, initialData, reset]);

  const formatDateForInput = (dateVal: any) => {
      if (!dateVal) return "";
      const d = dateVal.toDate ? dateVal.toDate() : new Date(dateVal);
      return format(d, "yyyy-MM-dd");
  };

  const onSubmit = async (data: any) => {
    if (!data.startDate || !data.endDate) {
        toast.error("Tanggal mulai dan selesai wajib diisi");
        return;
    }

    setIsSubmitting(true);
    try {
        const success = await onSuccess(data);
        if (success) {
            setOpen(false);
            reset();
        }
    } catch (e) {
        console.error(e);
        toast.error("Gagal menyimpan SPK");
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {/* Render trigger hanya jika tidak dikontrol eksternal */}
      {controlledOpen === undefined && (
          <DialogTrigger asChild>
            {trigger ? trigger : (
                <Button className="bg-blue-600 hover:bg-blue-700 shadow-sm">
                    <Plus className="mr-2 h-4 w-4" /> Buat SPK Baru
                </Button>
            )}
          </DialogTrigger>
      )}
      
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{initialData ? "Edit Data Kontrak" : "Input SPK / Kontrak Dinas"}</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label>Nomor SPK / Kontrak</Label>
            <Input placeholder="027/SPK/DINAS-X/2024" {...register("spkNumber", { required: true })} />
            {errors.spkNumber && <span className="text-red-500 text-xs">Wajib diisi</span>}
          </div>
          
          <div className="grid gap-2">
            <Label>Nama Dinas / Instansi</Label>
            <Input placeholder="Dinas Pendidikan Kota..." {...register("dinasName", { required: true })} />
            {errors.dinasName && <span className="text-red-500 text-xs">Wajib diisi</span>}
          </div>

          <div className="grid gap-2">
            <Label>Judul Pekerjaan</Label>
            <Input placeholder="Pengadaan Jasa Keamanan..." {...register("title", { required: true })} />
             {errors.title && <span className="text-red-500 text-xs">Wajib diisi</span>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>Tanggal Mulai</Label>
              <Input type="date" {...register("startDate", { required: true })} />
               {errors.startDate && <span className="text-red-500 text-xs">Wajib</span>}
            </div>
            <div className="grid gap-2">
              <Label>Tanggal Selesai</Label>
              <Input type="date" {...register("endDate", { required: true })} />
               {errors.endDate && <span className="text-red-500 text-xs">Wajib</span>}
            </div>
          </div>

          <div className="flex justify-end mt-4">
            <Button type="submit" disabled={isSubmitting} className={initialData ? "bg-orange-600 hover:bg-orange-700" : ""}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {initialData ? "Simpan Perubahan" : "Simpan Kontrak"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}