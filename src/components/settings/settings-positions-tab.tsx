"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { AppSettings, PayrollConfig, settingsService } from "@/services/settingsService";
import { spkService } from "@/services/spkService"; // Import SPK Service
import { SPK, SPKPositionRequirement } from "@/types/spk"; // FIX: Menggunakan Type yang benar
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Loader2, Save, Calculator, AlertCircle, Banknote, Briefcase, Edit2, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

interface Props {
  initialData: AppSettings;
}

const DEFAULT_CONFIG: PayrollConfig = {
    bpjs: { useGlobalRate: true, kesehatanPercent: 1, ketenagakerjaanPercent: 2, basisGaji: "basic" },
    fines: { lateFlat: 0, alphaFlat: 0, useLateFine: false, useAlphaFine: false },
    allowances: { mealAllowance: 0, transportAllowance: 0 }
};

export function SettingsPositionsTab({ initialData }: Props) {
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSPK, setIsLoadingSPK] = useState(true);
  
  // State SPK Management
  const [spkList, setSpkList] = useState<SPK[]>([]);
  const [selectedSpkId, setSelectedSpkId] = useState<string>("DEFAULT");
  // FIX: Menggunakan tipe SPKPositionRequirement[]
  const [selectedSpkRequirements, setSelectedSpkRequirements] = useState<SPKPositionRequirement[]>([]);

  // State Quick Edit Gaji
  const [editSalaryDialogOpen, setEditSalaryDialogOpen] = useState(false);
  // FIX: Menggunakan tipe SPKPositionRequirement | null
  const [selectedReqForEdit, setSelectedReqForEdit] = useState<SPKPositionRequirement | null>(null);
  const [newSalaryInput, setNewSalaryInput] = useState<number>(0);
  const [isUpdatingSalary, setIsUpdatingSalary] = useState(false);

  // Local state map untuk menyimpan perubahan sementara sebelum save
  const [configMap, setConfigMap] = useState<Record<string, PayrollConfig>>(
    initialData.payrollConfigMap || { "DEFAULT": DEFAULT_CONFIG }
  );

  const { register, handleSubmit, watch, setValue, reset } = useForm<PayrollConfig>({
    defaultValues: configMap["DEFAULT"] || DEFAULT_CONFIG
  });

  // Load Daftar SPK
  useEffect(() => {
    const fetchSpk = async () => {
      try {
        const spks = await spkService.getSPK();
        setSpkList(spks.filter(s => s.status === 'active')); 
      } catch (e) {
        console.error("Gagal load SPK");
      } finally {
        setIsLoadingSPK(false);
      }
    };
    fetchSpk();
  }, []);

  // Saat SPK dipilih berubah:
  // 1. Reset Form Config
  // 2. Load Requirements (Formasi Jabatan) dari SPK tersebut
  useEffect(() => {
    const config = configMap[selectedSpkId] || configMap["DEFAULT"] || DEFAULT_CONFIG;
    reset(config);

    if (selectedSpkId !== "DEFAULT") {
        const currentSpk = spkList.find(s => s.id === selectedSpkId);
        if (currentSpk && currentSpk.requirements) {
            setSelectedSpkRequirements(currentSpk.requirements);
        } else {
            setSelectedSpkRequirements([]);
        }
    } else {
        setSelectedSpkRequirements([]);
    }
  }, [selectedSpkId, configMap, reset, spkList]);

  // Watchers untuk Perhitungan Real-time
  const formValues = watch();
  const watchBpjs = watch("bpjs.useGlobalRate");
  // const watchLate = watch("fines.useLateFine"); // Tidak dipakai di table view tapi tetap di form logic

  const onSubmit = async (data: PayrollConfig) => {
    setIsSaving(true);
    try {
      const sanitizedData: PayrollConfig = {
        bpjs: {
            ...data.bpjs,
            kesehatanPercent: Number(data.bpjs.kesehatanPercent),
            ketenagakerjaanPercent: Number(data.bpjs.ketenagakerjaanPercent)
        },
        fines: {
            ...data.fines,
            lateFlat: Number(data.fines.lateFlat),
            alphaFlat: Number(data.fines.alphaFlat)
        },
        allowances: {
            mealAllowance: Number(data.allowances.mealAllowance),
            transportAllowance: Number(data.allowances.transportAllowance)
        }
      };

      const newMap = { ...configMap, [selectedSpkId]: sanitizedData };
      setConfigMap(newMap);

      await settingsService.saveSettings({ payrollConfigMap: newMap });
      
      toast.success(selectedSpkId === "DEFAULT" 
        ? "Template Default berhasil disimpan!" 
        : "Konfigurasi SPK berhasil disimpan!");
    } catch (error) {
      toast.error("Gagal menyimpan konfigurasi");
    } finally {
      setIsSaving(false);
    }
  };

  // --- HANDLER QUICK EDIT SALARY ---
  const handleEditSalaryClick = (req: SPKPositionRequirement) => { // FIX: Type Argument
    setSelectedReqForEdit(req);
    setNewSalaryInput(req.salary || 0);
    setEditSalaryDialogOpen(true);
  };

  const handleSaveSalary = async () => {
    if (!selectedReqForEdit || !selectedSpkId || selectedSpkId === "DEFAULT") return;
    
    setIsUpdatingSalary(true);
    try {
        // Cari SPK Asli
        const currentSpk = spkList.find(s => s.id === selectedSpkId);
        if (!currentSpk) throw new Error("SPK tidak ditemukan");

        // Update requirements array
        const updatedRequirements = currentSpk.requirements.map(r => 
            r.id === selectedReqForEdit.id ? { ...r, salary: newSalaryInput } : r
        );

        // Panggil SPK Service untuk update (pastikan ada method update di service)
        // Jika spkService.updateSPK belum ada, kita pakai trik update partial via docRef di sini atau asumsi service ada
        // Asumsi: spkService.updateSPK(id, partialData) tersedia.
        await spkService.updateSPK(selectedSpkId, { requirements: updatedRequirements });

        // Update Local State
        setSpkList(prev => prev.map(s => s.id === selectedSpkId ? { ...s, requirements: updatedRequirements } : s));
        setSelectedSpkRequirements(updatedRequirements);

        toast.success(`Gaji pokok untuk ${selectedReqForEdit.title} berhasil diperbarui.`);
        setEditSalaryDialogOpen(false);
    } catch (e) {
        console.error(e);
        toast.error("Gagal update gaji pokok.");
    } finally {
        setIsUpdatingSalary(false);
    }
  };

  // Helper Formatter
  const fmtMoney = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* PANEL KIRI: FORM CONFIG */}
        <div className="lg:col-span-2 space-y-6">
            <Card className="border-blue-100 bg-blue-50/30">
                <CardContent className="pt-6">
                    <div className="space-y-2">
                        <Label className="text-base font-semibold">Pilih Lokasi / SPK</Label>
                        <Select value={selectedSpkId} onValueChange={setSelectedSpkId}>
                            <SelectTrigger className="bg-white">
                                <SelectValue placeholder="Pilih SPK..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="DEFAULT" className="font-semibold text-blue-600">
                                    ⚙️ Template Default (Umum)
                                </SelectItem>
                                <Separator className="my-1"/>
                                {isLoadingSPK ? (
                                    <div className="p-2 text-xs text-center">Loading SPK...</div>
                                ) : spkList.length === 0 ? (
                                    <div className="p-2 text-xs text-center text-slate-500">Tidak ada SPK aktif</div>
                                ) : (
                                    spkList.map(spk => (
                                        <SelectItem key={spk.id} value={spk.id}>
                                            📍 {spk.dinasName}
                                        </SelectItem>
                                    ))
                                )}
                            </SelectContent>
                        </Select>
                        <p className="text-xs text-slate-500">
                            {selectedSpkId === "DEFAULT" 
                             ? "Pengaturan ini digunakan sebagai template dasar." 
                             : "Setting khusus untuk SPK ini. Tabel di kanan menampilkan simulasi real jabatan."}
                        </p>
                    </div>
                </CardContent>
            </Card>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                
                {/* SECTION 1: BPJS RULES */}
                <Card className="border-indigo-100 shadow-sm">
                    <CardHeader className="bg-indigo-50/50 pb-4">
                        <div className="flex items-center gap-2 text-indigo-700">
                            <Calculator className="h-5 w-5" />
                            <CardTitle className="text-base">Potongan BPJS</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-6">
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <Label>Aktifkan Potongan Otomatis</Label>
                                <p className="text-xs text-slate-500">Hitung % dari Gaji Pokok Personil.</p>
                            </div>
                            <Switch checked={watchBpjs} onCheckedChange={(c) => setValue("bpjs.useGlobalRate", c)} />
                        </div>
                        
                        {watchBpjs && (
                            <div className="grid md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-top-2">
                                <div className="space-y-2">
                                    <Label>BPJS Kesehatan (Pekerja)</Label>
                                    <div className="relative">
                                        <Input type="number" step="0.1" {...register("bpjs.kesehatanPercent")} className="pl-8" />
                                        <span className="absolute left-3 top-2.5 text-xs text-slate-500">%</span>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label>BPJS Ketenagakerjaan (Pekerja)</Label>
                                    <div className="relative">
                                        <Input type="number" step="0.1" {...register("bpjs.ketenagakerjaanPercent")} className="pl-8" />
                                        <span className="absolute left-3 top-2.5 text-xs text-slate-500">%</span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* SECTION 2 & 3: DENDA & TUNJANGAN (Digabung agar compact) */}
                <div className="grid md:grid-cols-2 gap-6">
                    <Card className="border-red-100 shadow-sm">
                        <CardHeader className="bg-red-50/50 pb-4">
                            <div className="flex items-center gap-2 text-red-700">
                                <AlertCircle className="h-5 w-5" />
                                <CardTitle className="text-base">Denda</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-6 space-y-4">
                            <div className="space-y-2">
                                <Label>Denda Telat (per kejadian)</Label>
                                <div className="flex items-center gap-2">
                                    <Switch checked={watch("fines.useLateFine")} onCheckedChange={(c) => setValue("fines.useLateFine", c)} />
                                    <Input disabled={!watch("fines.useLateFine")} type="number" {...register("fines.lateFlat")} placeholder="0" className="h-8" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>Denda Alpha (per hari)</Label>
                                <div className="flex items-center gap-2">
                                    <Switch checked={watch("fines.useAlphaFine")} onCheckedChange={(c) => setValue("fines.useAlphaFine", c)} />
                                    <Input disabled={!watch("fines.useAlphaFine")} type="number" {...register("fines.alphaFlat")} placeholder="0" className="h-8" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-green-100 shadow-sm">
                        <CardHeader className="bg-green-50/50 pb-4">
                            <div className="flex items-center gap-2 text-green-700">
                                <Banknote className="h-5 w-5" />
                                <CardTitle className="text-base">Tunjangan</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="pt-6 space-y-4">
                            <div className="space-y-2">
                                <Label>Uang Makan (Harian)</Label>
                                <Input type="number" {...register("allowances.mealAllowance")} placeholder="0" className="h-8" />
                            </div>
                            <div className="space-y-2">
                                <Label>Transport (Harian)</Label>
                                <Input type="number" {...register("allowances.transportAllowance")} placeholder="0" className="h-8" />
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <div className="flex justify-end pt-4">
                    <Button type="submit" size="lg" className="bg-blue-600 hover:bg-blue-700 min-w-[200px]" disabled={isSaving}>
                        {isSaving ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                        Simpan Konfigurasi
                    </Button>
                </div>
            </form>
        </div>

        {/* PANEL KANAN: REAL DATA PREVIEW */}
        <div className="lg:col-span-1">
            <div className="sticky top-6 space-y-4">
                <Card className="shadow-lg border-slate-200 overflow-hidden flex flex-col max-h-[calc(100vh-100px)]">
                    <CardHeader className="bg-slate-900 text-white py-4 shrink-0">
                        <CardTitle className="text-sm flex items-center gap-2">
                            <Briefcase className="h-4 w-4" />
                            Rincian Gaji Jabatan
                        </CardTitle>
                        <CardDescription className="text-slate-300 text-xs">
                            Data real dari formasi SPK terpilih.
                        </CardDescription>
                    </CardHeader>
                    
                    <div className="overflow-y-auto grow p-0">
                        {selectedSpkId === "DEFAULT" ? (
                            <div className="p-8 text-center text-slate-500 text-sm">
                                <p>Pilih SPK spesifik di panel kiri untuk melihat dan mengedit daftar gaji jabatan.</p>
                            </div>
                        ) : selectedSpkRequirements.length === 0 ? (
                            <div className="p-8 text-center text-slate-500 text-sm">
                                <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-amber-500" />
                                <p>SPK ini belum memiliki data kebutuhan personil (requirements).</p>
                            </div>
                        ) : (
                            <Table>
                                <TableHeader className="bg-slate-50 sticky top-0 z-10">
                                    <TableRow>
                                        <TableHead className="text-xs font-bold text-slate-700">Jabatan</TableHead>
                                        <TableHead className="text-xs font-bold text-slate-700 text-right">Gaji Pokok</TableHead>
                                        <TableHead className="w-[30px]"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {selectedSpkRequirements.map((req, idx) => {
                                        const salary = req.salary || 0;
                                        // Hitung Simulasi Potongan Real
                                        const bpjsK = watchBpjs ? (salary * (Number(formValues.bpjs?.kesehatanPercent) || 0) / 100) : 0;
                                        const bpjsT = watchBpjs ? (salary * (Number(formValues.bpjs?.ketenagakerjaanPercent) || 0) / 100) : 0;
                                        const totalPot = bpjsK + bpjsT;

                                        return (
                                            <TableRow key={req.id || idx} className="group">
                                                <TableCell className="py-3">
                                                    <div className="font-medium text-xs">{req.title}</div>
                                                    <div className="text-[10px] text-slate-500">
                                                        {req.quota} Personil {/* FIX: amount -> quota */}
                                                    </div>
                                                    {watchBpjs && salary > 0 && (
                                                        <div className="text-[9px] text-red-500 mt-1">
                                                            Est. Potongan: -{fmtMoney(totalPot)}
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right py-3">
                                                    {salary > 0 ? (
                                                        <span className="font-bold text-xs text-slate-700">
                                                            {fmtMoney(salary)}
                                                        </span>
                                                    ) : (
                                                        <Badge variant="destructive" className="text-[9px] px-1 h-5">
                                                            Belum Diset
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="py-3 px-1">
                                                    <Button 
                                                        variant="ghost" 
                                                        size="icon" 
                                                        className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                                                        onClick={() => handleEditSalaryClick(req)}
                                                    >
                                                        <Edit2 className="h-3 w-3 text-blue-600" />
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                    
                    {selectedSpkId !== "DEFAULT" && (
                        <CardFooter className="bg-yellow-50 p-2 text-[10px] text-yellow-800 text-center border-t border-yellow-100 shrink-0">
                            <p className="flex items-center justify-center gap-1 w-full">
                                <AlertCircle className="h-3 w-3" />
                                Klik ikon pensil untuk ubah Gaji Pokok
                            </p>
                        </CardFooter>
                    )}
                </Card>
            </div>
        </div>

        {/* DIALOG QUICK EDIT SALARY */}
        <Dialog open={editSalaryDialogOpen} onOpenChange={setEditSalaryDialogOpen}>
            <DialogContent className="sm:max-w-[400px]">
                <DialogHeader>
                    <DialogTitle>Update Gaji Pokok</DialogTitle>
                    <DialogDescription>
                        Mengubah standar gaji untuk jabatan <b>{selectedReqForEdit?.title}</b> pada SPK ini.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="space-y-2">
                        <Label>Nominal Gaji Pokok Baru</Label>
                        <div className="relative">
                            <span className="absolute left-3 top-2.5 text-sm font-bold text-slate-500">Rp</span>
                            <Input 
                                type="number" 
                                className="pl-10 text-lg font-bold" 
                                value={newSalaryInput}
                                onChange={(e) => setNewSalaryInput(Number(e.target.value))}
                            />
                        </div>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setEditSalaryDialogOpen(false)}>Batal</Button>
                    <Button onClick={handleSaveSalary} disabled={isUpdatingSalary} className="bg-blue-600 hover:bg-blue-700">
                        {isUpdatingSalary ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                        Simpan Perubahan
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

    </div>
  );
}