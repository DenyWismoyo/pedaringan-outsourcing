// LOKASI FILE: src/components/workers/worker-form-dialog.tsx
"use client";

import { useState, useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Plus, PhoneCall, Briefcase, AlertCircle, Save, Banknote, MapPin } from "lucide-react";
import { Worker } from "@/types/worker";
import { workerService } from "@/services/workerService";
import { spkService } from "@/services/spkService";
import { SPK } from "@/types/spk";
import { toast } from "sonner";
import { format, isValid } from "date-fns";

interface WorkerFormDialogProps {
  onSuccess: (data: any) => Promise<boolean>;
  workerToEdit?: Worker | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function WorkerFormDialog({ onSuccess, workerToEdit, open: controlledOpen, onOpenChange }: WorkerFormDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? onOpenChange! : setInternalOpen;

  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Data Master
  const [existingUnits, setExistingUnits] = useState<string[]>([]);
  const [activeSpks, setActiveSpks] = useState<SPK[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(false);

  const { register, handleSubmit, reset, setValue, getValues, watch, formState: { errors } } = useForm();

  // Watch fields untuk logika kondisional
  const selectedSpkId = watch("currentSpkId");
  const currentRequirementId = watch("currentSpkRequirementId");

  // Load Data Referensi (SPK & Existing Units)
  useEffect(() => {
    if (isOpen) {
      const loadMasterData = async () => {
        setLoadingRefs(true);
        try {
          // 1. Load Workers (Untuk Auto-complete Unit Manual)
          const allWorkers = await workerService.getWorkers();
          const units = Array.from(new Set(allWorkers.map(w => w.unit).filter(Boolean))).sort();
          setExistingUnits(units);

          // 2. Load SPK Aktif (Untuk Dropdown Penempatan & Formasi)
          const spks = await spkService.getSPK();
          setActiveSpks(spks.filter(s => s.status === 'active'));

        } catch (error) {
          console.error("Gagal memuat master data", error);
        } finally {
          setLoadingRefs(false);
        }
      };
      loadMasterData();

      // Setup Form untuk Mode Edit
      if (workerToEdit) {
        setValue("nik", workerToEdit.nik);
        setValue("fullName", workerToEdit.fullName);
        setValue("address", workerToEdit.address);
        setValue("phone", workerToEdit.phone);
        setValue("position", workerToEdit.position);
        
        // Setup Unit & SPK
        setValue("currentSpkId", workerToEdit.currentSpkId || "unassigned");
        setValue("currentSpkRequirementId", workerToEdit.currentSpkRequirementId || "");
        
        // Jika terhubung SPK, gunakan assignedUnitId untuk dropdown
        if (workerToEdit.currentSpkId && workerToEdit.assignedUnitId) {
            setValue("unitId", workerToEdit.assignedUnitId);
        } else {
            setValue("unit", workerToEdit.unit);
        }

        setValue("bankAccount", workerToEdit.bankAccount);
        setValue("bpjsKesehatan", workerToEdit.bpjsKesehatan);
        setValue("bpjsKetenagakerjaan", workerToEdit.bpjsKetenagakerjaan);
        setValue("shirtSize", workerToEdit.shirtSize);
        setValue("shoeSize", workerToEdit.shoeSize);
        setValue("skills", workerToEdit.skills.join(", "));
        setValue("status", workerToEdit.status);
        
        if (workerToEdit.joinDate) {
            const dateObj = new Date(workerToEdit.joinDate);
            if (isValid(dateObj)) {
                setValue("joinDate", format(dateObj, "yyyy-MM-dd"));
            }
        }
        
        if (workerToEdit.emergencyContact) {
            setValue("emergencyContact.name", workerToEdit.emergencyContact.name);
            setValue("emergencyContact.relationship", workerToEdit.emergencyContact.relationship);
            setValue("emergencyContact.phone", workerToEdit.emergencyContact.phone);
        }
      } else {
        // Mode Baru: Reset total
        reset({
            status: "active",
            shirtSize: "L",
            shoeSize: 40,
            position: "",
            currentSpkId: "unassigned", 
            currentSpkRequirementId: "",
            joinDate: format(new Date(), "yyyy-MM-dd")
        });
      }
    }
  }, [isOpen, workerToEdit, setValue, reset]);

  // Derived State: Data SPK Terpilih
  const selectedSpkData = useMemo(() => {
      return activeSpks.find(s => s.id === selectedSpkId);
  }, [activeSpks, selectedSpkId]);

  // Derived State: List Formasi dari SPK
  const spkRequirements = useMemo(() => {
      return selectedSpkData?.requirements || [];
  }, [selectedSpkData]);

  // Derived State: List Unit dari SPK
  const spkUnits = useMemo(() => {
      return selectedSpkData?.workUnits || [];
  }, [selectedSpkData]);

  // Helper: Info Gaji dari Formasi Terpilih
  const selectedRequirementInfo = useMemo(() => {
      return spkRequirements.find(r => r.id === currentRequirementId);
  }, [spkRequirements, currentRequirementId]);

  // Handler Submit Utama
  const processSubmit = async (data: any) => {
    setIsSubmitting(true);

    // LOGIKA SINKRONISASI UNIT & SPK
    let finalUnitName = data.unit; 
    let finalAssignedUnitId = null;
    let finalAssignedUnitName = null;
    let finalSpkId = null;
    let finalReqId = null;

    if (data.currentSpkId && data.currentSpkId !== "unassigned") {
        finalSpkId = data.currentSpkId;
        finalReqId = data.currentSpkRequirementId || null;
        
        // Jika mode SPK, ambil nama unit berdasarkan ID yang dipilih
        if (data.unitId) {
            const targetUnit = spkUnits.find(u => u.unitId === data.unitId);
            if (targetUnit) {
                finalUnitName = targetUnit.name;
                finalAssignedUnitId = targetUnit.unitId;
                finalAssignedUnitName = targetUnit.name;
            }
        }
    } else {
        // Manual Mode
        finalSpkId = null;
        finalReqId = null;
        finalAssignedUnitId = null;
        finalAssignedUnitName = null;
    }

    const formattedData = {
      ...data,
      shoeSize: Number(data.shoeSize),
      skills: data.skills ? (typeof data.skills === 'string' ? data.skills.split(",").map((s: string) => s.trim()) : data.skills) : [],
      
      // Update Relasi SPK & Jabatan
      currentSpkId: finalSpkId,
      currentSpkRequirementId: finalReqId,
      
      // Update Relasi Unit
      assignedUnitId: finalAssignedUnitId,
      assignedUnitName: finalAssignedUnitName,
      unit: finalUnitName || "Tanpa Unit",

      // Konversi String Date Input ke Object Date
      joinDate: data.joinDate ? new Date(data.joinDate) : new Date(),

      emergencyContact: {
        name: data.emergencyContact?.name || "",
        phone: data.emergencyContact?.phone || "",
        relationship: data.emergencyContact?.relationship || "",
      },
      status: data.status || "active"
    };

    // Bersihkan field temporary
    delete formattedData.unitId; 

    const success = await onSuccess(formattedData);
    setIsSubmitting(false);
    return success;
  };

  const onSubmit = async (data: any) => {
    const success = await processSubmit(data);
    if (success) {
      setOpen(false);
      if (!workerToEdit) reset();
    }
  };

  const onSaveAndAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    await handleSubmit(async (data) => {
        const success = await processSubmit(data);
        if (success) {
            toast.success("Data tersimpan. Silakan input personil berikutnya.");
            // Pertahankan konteks posisi & SPK untuk input cepat
            const currentPosition = getValues("position");
            const currentReqId = getValues("currentSpkRequirementId");
            const currentSpk = getValues("currentSpkId");
            const currentUnitId = getValues("unitId");
            const currentDate = getValues("joinDate");
            
            reset({
                status: "active",
                shirtSize: "L",
                shoeSize: 40,
                position: currentPosition,
                currentSpkId: currentSpk,
                currentSpkRequirementId: currentReqId,
                unitId: currentUnitId,
                joinDate: currentDate
            });
            setTimeout(() => {
                const nameInput = document.getElementById("nik");
                if (nameInput) nameInput.focus();
            }, 100);
        }
    })();
  };

  const isSpkMode = selectedSpkId && selectedSpkId !== "unassigned";

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
            <Button className="bg-blue-600 hover:bg-blue-700">
            <Plus className="mr-2 h-4 w-4" /> Tambah Manual
            </Button>
        </DialogTrigger>
      )}
      
      <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{workerToEdit ? "Edit Data Pekerja" : "Input Data Pekerja Baru"}</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 py-4">
          
          {workerToEdit && (
             <div className="bg-yellow-50 p-3 rounded border border-yellow-200 mb-2">
                <div className="grid gap-2">
                    <Label className="font-bold text-yellow-800">Status Kepegawaian</Label>
                    <Select onValueChange={(val) => setValue("status", val)} defaultValue={workerToEdit.status}>
                        <SelectTrigger className="bg-white">
                            <SelectValue placeholder="Pilih Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="active">Aktif (Bekerja)</SelectItem>
                            <SelectItem value="inactive">Non-Aktif (Resign/Cuti)</SelectItem>
                            <SelectItem value="blacklisted">Blacklist (Diberhentikan)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
             </div>
          )}

          {/* --- SECTION DATA PRIBADI --- */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-500 border-b pb-1">Data Pribadi</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="nik">NIK (KTP)</Label>
                <Input id="nik" placeholder="337205xxxx" {...register("nik", { required: true })} />
                {errors.nik && <span className="text-xs text-red-500">Wajib diisi</span>}
              </div>
              
              <div className="grid gap-2">
                <Label htmlFor="fullName">Nama Lengkap</Label>
                <Input id="fullName" placeholder="Budi Santoso" {...register("fullName", { required: true })} />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="address">Alamat Domisili</Label>
              <Input id="address" placeholder="Jl. Merdeka No. 1" {...register("address", { required: true })} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* PERBAIKAN: Input No HP dengan Validasi */}
              <div className="grid gap-2">
                <Label htmlFor="phone">No HP / WhatsApp</Label>
                <Input 
                    id="phone" 
                    type="tel"
                    placeholder="Contoh: 08123456789" 
                    {...register("phone", { 
                        required: "No. HP wajib diisi",
                        pattern: {
                            value: /^[0-9+]{9,15}$/,
                            message: "Format tidak valid (9-15 digit angka)"
                        }
                    })} 
                />
                {errors.phone && <span className="text-xs text-red-500">{errors.phone.message as string}</span>}
              </div>
              <div className="grid gap-2">
                 <Label htmlFor="joinDate">Tanggal Bergabung</Label>
                 <Input type="date" id="joinDate" {...register("joinDate")} />
              </div>
            </div>

             <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Ukuran Baju</Label>
                    <Select onValueChange={(val) => setValue("shirtSize", val)} defaultValue={workerToEdit?.shirtSize || "L"}>
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih" />
                      </SelectTrigger>
                      <SelectContent>
                        {["S", "M", "L", "XL", "XXL", "3XL"].map((size) => (
                          <SelectItem key={size} value={size}>{size}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Ukuran Sepatu</Label>
                    <Input 
                        type="number" 
                        placeholder="40" 
                        {...register("shoeSize", { required: true })} 
                        min="30" max="50"
                    />
                  </div>
              </div>
          </div>

          {/* --- SECTION POSISI & UNIT (INTELLIGENT SYNC) --- */}
          <div className="bg-blue-50 p-4 rounded-md border border-blue-100 space-y-4">
             <div className="flex items-center justify-between text-blue-700 mb-2">
               <div className="flex items-center gap-2">
                 <Briefcase className="h-4 w-4" />
                 <h3 className="text-sm font-semibold">Posisi & Penempatan (SPK)</h3>
               </div>
             </div>
             
             {/* 1. PILIH SPK */}
             <div className="grid gap-2">
                <Label>Lokasi Penempatan / SPK</Label>
                <Select 
                    onValueChange={(val) => {
                        setValue("currentSpkId", val);
                        setValue("currentSpkRequirementId", ""); // Reset jabatan
                        setValue("position", ""); // Reset text jabatan
                        setValue("unitId", ""); // Reset unit
                    }} 
                    defaultValue={workerToEdit?.currentSpkId || "unassigned"}
                >
                    <SelectTrigger className="bg-white border-blue-200">
                        <SelectValue placeholder="Pilih Proyek / SPK" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="unassigned" className="text-orange-600 font-medium">-- Belum Penempatan / Free Worker --</SelectItem>
                        {activeSpks.map(spk => (
                            <SelectItem key={spk.id} value={spk.id}>{spk.dinasName} - {spk.title}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
             </div>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 2. JABATAN (DINAMIS DARI SPK) */}
                <div className="grid gap-2">
                    <Label className="flex items-center justify-between">
                        Jabatan / Posisi
                        {isSpkMode && <span className="text-[10px] text-blue-600 bg-blue-100 px-1.5 rounded">Sesuai Kontrak</span>}
                    </Label>
                    
                    {loadingRefs ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500 h-9 px-3 border border-slate-200 rounded-lg bg-slate-50">
                            <Loader2 className="h-3 w-3 animate-spin" /> Memuat formasi...
                        </div>
                    ) : isSpkMode ? (
                        spkRequirements.length > 0 ? (
                            <div className="space-y-2">
                                <Select 
                                    onValueChange={(val) => {
                                        const req = spkRequirements.find(r => r.id === val);
                                        if (req) {
                                            setValue("currentSpkRequirementId", val);
                                            setValue("position", req.title); // Auto-fill nama jabatan
                                        }
                                    }} 
                                    defaultValue={workerToEdit?.currentSpkRequirementId || ""}
                                >
                                    <SelectTrigger className="bg-white">
                                        <SelectValue placeholder="Pilih Formasi Jabatan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {spkRequirements.map((req) => (
                                            <SelectItem key={req.id} value={req.id}>
                                                {req.title} (Kuota: {req.quota})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {/* INFO GAJI DARI FORMASI */}
                                {selectedRequirementInfo && (
                                    <div className="text-[10px] text-slate-600 bg-white p-2 rounded border border-slate-200 flex items-center gap-2">
                                        <Banknote className="h-3 w-3 text-green-600" />
                                        <span>
                                            GP: Rp {selectedRequirementInfo.salary.toLocaleString("id-ID")} 
                                            {selectedRequirementInfo.mealAllowance ? ` + Makan: Rp ${selectedRequirementInfo.mealAllowance.toLocaleString("id-ID")}/hari` : ""}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="h-10 px-3 py-2 text-xs text-red-500 bg-red-50 border border-red-200 rounded flex items-center gap-2">
                                <AlertCircle className="h-3 w-3" />
                                SPK ini belum ada data formasi jabatan.
                            </div>
                        )
                    ) : (
                        // MODE MANUAL (JIKA TIDAK ADA SPK)
                        <Input 
                            placeholder="Ketik jabatan manual (misal: Security)" 
                            {...register("position", { required: true })} 
                            className="bg-white"
                        />
                    )}
                </div>

                {/* 3. UNIT KERJA (DINAMIS DARI SPK) */}
                <div className="grid gap-2">
                    <Label className="flex items-center justify-between">
                        Unit Kerja
                        {isSpkMode && <span className="text-[10px] text-blue-600 bg-blue-100 px-1.5 rounded">List SPK</span>}
                    </Label>
                    
                    {isSpkMode ? (
                        spkUnits.length > 0 ? (
                            <Select 
                                onValueChange={(val) => setValue("unitId", val)} 
                                defaultValue={workerToEdit?.assignedUnitId || ""}
                            >
                                <SelectTrigger className="bg-white">
                                    <SelectValue placeholder="Pilih Unit di SPK ini" />
                                </SelectTrigger>
                                <SelectContent>
                                    {spkUnits.map((u) => (
                                        <SelectItem key={u.unitId} value={u.unitId}>{u.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : (
                            <div className="h-10 px-3 py-2 text-xs text-orange-500 bg-orange-50 border border-orange-200 rounded flex items-center gap-2">
                                <MapPin className="h-3 w-3" />
                                SPK ini belum memiliki Unit Kerja.
                            </div>
                        )
                    ) : (
                        <div className="relative">
                            <Input 
                                id="unit" 
                                className="bg-white" 
                                placeholder="Ketik manual..." 
                                list="unit-suggestions" 
                                {...register("unit")} 
                            />
                            <datalist id="unit-suggestions">
                                {existingUnits.map((unit, idx) => (
                                    <option key={idx} value={unit} />
                                ))}
                            </datalist>
                        </div>
                    )}
                </div>
             </div>
          </div>

          {/* --- SECTION ADMINISTRASI --- */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-500 border-b pb-1">Administrasi</h3>
            
            <div className="grid gap-2">
              <Label htmlFor="bankAccount">Nomor Rekening</Label>
              <Input id="bankAccount" placeholder="BCA 123xxxx" {...register("bankAccount")} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="bpjsKesehatan">BPJS Kesehatan</Label>
                <Input id="bpjsKesehatan" placeholder="No KIS" {...register("bpjsKesehatan")} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="bpjsKetenagakerjaan">BPJS Ketenagakerjaan</Label>
                <Input id="bpjsKetenagakerjaan" placeholder="No KPJ" {...register("bpjsKetenagakerjaan")} />
              </div>
            </div>
            
            <div className="grid gap-2">
                <Label htmlFor="skills">Keahlian Tambahan</Label>
                <Input id="skills" placeholder="K3 Umum, Gada Pratama..." {...register("skills")} />
            </div>
          </div>

          {/* --- SECTION KONTAK DARURAT --- */}
          <div className="bg-red-50 p-4 rounded-md border border-red-100 space-y-4">
            <div className="flex items-center gap-2 text-red-700 mb-2">
              <PhoneCall className="h-4 w-4" />
              <h3 className="text-sm font-semibold">Kontak Darurat</h3>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="ecName">Nama Kerabat</Label>
                <Input id="ecName" className="bg-white" placeholder="Nama" {...register("emergencyContact.name")} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ecRelation">Hubungan</Label>
                <Input id="ecRelation" className="bg-white" placeholder="Istri, Kakak" {...register("emergencyContact.relationship")} />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ecPhone">Nomor Telepon Darurat</Label>
              <Input id="ecPhone" className="bg-white" placeholder="08xxxx" {...register("emergencyContact.phone")} />
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-4 pt-4 border-t">
            {!workerToEdit && (
                <Button 
                    type="button" 
                    variant="outline"
                    onClick={onSaveAndAdd}
                    disabled={isSubmitting}
                    className="border-green-600 text-green-700 hover:bg-green-50"
                >
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    Simpan & Tambah Lagi
                </Button>
            )}

            <Button type="submit" disabled={isSubmitting} className="min-w-[120px]">
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {workerToEdit ? "Simpan Perubahan" : "Simpan & Tutup"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}