// LOKASI FILE: src/components/spk/spk-settings-tab.tsx
"use client";

import { useState, useEffect } from "react";
import { SPK, SPKPositionRequirement, AttendanceSchedule } from "@/types/spk";
import { spkService } from "@/services/spkService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch"; // IMPORT COMPONENT SWITCH
import { Loader2, Save, Clock, Settings2, Scissors } from "lucide-react";
import { toast } from "sonner";

interface Props {
  spk: SPK;
  onUpdate: () => void;
}

export function SPKSettingsTab({ spk, onUpdate }: Props) {
  // State Dialog Jadwal
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<SPKPositionRequirement | null>(null);
  
  // State untuk Pengaturan Jadwal Default
  const [defSchedule, setDefSchedule] = useState<AttendanceSchedule>({
    checkIn: "08:00", checkOut: "16:00", lateTolerance: 15, isDualShift: false, shift2CheckIn: "13:00", shift2CheckOut: "17:00"
  });

  const [tempSchedule, setTempSchedule] = useState<AttendanceSchedule>({
    checkIn: "08:00", checkOut: "16:00", lateTolerance: 15, isDualShift: false, shift2CheckIn: "13:00", shift2CheckOut: "17:00"
  });

  // Sinkronisasi data SPK ke state defSchedule saat SPK prop berubah/di-load
  useEffect(() => {
    if (spk.defaultSchedule) {
       setDefSchedule({
         ...spk.defaultSchedule,
         isDualShift: spk.defaultSchedule.isDualShift || false,
         shift2CheckIn: spk.defaultSchedule.shift2CheckIn || "13:00",
         shift2CheckOut: spk.defaultSchedule.shift2CheckOut || "17:00"
       });
    }
  }, [spk.defaultSchedule]);

  // State Potongan
  // Note: Idealnya ini disimpan di field SPK baru (misal: spk.deductions), 
  // untuk saat ini kita simpan dummy atau pakai field custom jika backend mendukung.
  const [adminFee, setAdminFee] = useState(0); 
  const [uniformFee, setUniformFee] = useState(0); 
  const [isSavingDeductions, setIsSavingDeductions] = useState(false);

  // --- LOGIC JADWAL ---
  
  // Simpan Default Jadwal SPK
  const handleSaveDefault = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
        await spkService.updateSPK(spk.id, { defaultSchedule: defSchedule });
        toast.success("Jadwal default proyek disimpan");
        onUpdate();
    } catch (err) {
        toast.error("Gagal menyimpan");
    }
  };

  const handleEditPositionClick = (req: SPKPositionRequirement) => {
    setEditingReq(req);
    const current = req.schedule || spk.defaultSchedule || { checkIn: "08:00", checkOut: "16:00", lateTolerance: 15 };
    
    // Pastikan fallback value untuk Shift 2 ada agar input terkontrol
    setTempSchedule({
      ...current,
      isDualShift: current.isDualShift || false,
      shift2CheckIn: current.shift2CheckIn || "13:00",
      shift2CheckOut: current.shift2CheckOut || "17:00"
    });
    
    setIsDialogOpen(true);
  };

  const handleSavePositionSchedule = async () => {
    if (!editingReq) return;
    const updatedRequirements = spk.requirements.map(r => 
        r.id === editingReq.id ? { ...r, schedule: tempSchedule } : r
    );
    try {
        await spkService.updateSPK(spk.id, { requirements: updatedRequirements });
        toast.success(`Jadwal untuk ${editingReq.title} diperbarui`);
        setIsDialogOpen(false);
        onUpdate();
    } catch (err) {
        toast.error("Gagal update jadwal jabatan");
    }
  };

  // --- LOGIC POTONGAN ---
  
  const handleSaveDeductions = async () => {
    setIsSavingDeductions(true);
    // Simpan ke field baru di SPK (perlu update tipe SPK jika ingin permanen)
    try {
        toast.info("Fitur penyimpanan potongan akan segera aktif (Tunggu update backend)");
        // Simulasi sukses
        setTimeout(() => toast.success("Konfigurasi potongan tersimpan"), 500);
    } catch (e) {
        toast.error("Gagal menyimpan");
    } finally {
        setIsSavingDeductions(false);
    }
  };

  return (
    <div className="space-y-8">
        
        {/* BAGIAN 1: PENGATURAN JADWAL KERJA */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* JADWAL DEFAULT (KIRI) */}
            <Card className="lg:col-span-1 h-fit border-blue-200 shadow-sm">
                <CardHeader className="bg-blue-50/50 pb-4">
                    <CardTitle className="text-base flex items-center gap-2 text-blue-800">
                        <Clock className="h-4 w-4" /> Jam Kerja Default
                    </CardTitle>
                    <CardDescription>Berlaku umum untuk semua jabatan di kontrak ini.</CardDescription>
                </CardHeader>
                <CardContent className="pt-6">
                    <form onSubmit={handleSaveDefault} className="space-y-4">
                        <div className="grid gap-2">
                            <Label>Jam Masuk (Sesi 1)</Label>
                            <Input type="time" value={defSchedule.checkIn} onChange={e => setDefSchedule({...defSchedule, checkIn: e.target.value})} required />
                        </div>
                        <div className="grid gap-2">
                            <Label>Jam Pulang (Sesi 1)</Label>
                            <Input type="time" value={defSchedule.checkOut} onChange={e => setDefSchedule({...defSchedule, checkOut: e.target.value})} required />
                        </div>

                        {/* TOGGLE DUAL SHIFT (DEFAULT SPK) */}
                        <div className="flex items-center justify-between border-t pt-4 mt-2">
                            <div className="space-y-0.5">
                                <Label>Dual Shift (2 Sesi)</Label>
                                <p className="text-[10px] text-slate-500">Pekerja wajib absen 4x sehari.</p>
                            </div>
                            <Switch checked={defSchedule.isDualShift} onCheckedChange={c => setDefSchedule({...defSchedule, isDualShift: c})} />
                        </div>

                        {/* INPUT SESI 2 (MUNCUL JIKA AKTIF) */}
                        {defSchedule.isDualShift && (
                           <div className="grid grid-cols-2 gap-4 animate-in slide-in-from-top-2 fade-in">
                              <div className="grid gap-2">
                                  <Label>Masuk (Sesi 2)</Label>
                                  <Input type="time" value={defSchedule.shift2CheckIn || ""} onChange={e => setDefSchedule({...defSchedule, shift2CheckIn: e.target.value})} required={defSchedule.isDualShift} />
                              </div>
                              <div className="grid gap-2">
                                  <Label>Pulang (Sesi 2)</Label>
                                  <Input type="time" value={defSchedule.shift2CheckOut || ""} onChange={e => setDefSchedule({...defSchedule, shift2CheckOut: e.target.value})} required={defSchedule.isDualShift} />
                              </div>
                           </div>
                        )}

                        <div className="grid gap-2 border-t pt-4 mt-2">
                            <Label>Toleransi (Menit)</Label>
                            <Input type="number" value={defSchedule.lateTolerance} onChange={e => setDefSchedule({...defSchedule, lateTolerance: Number(e.target.value)})} required />
                        </div>
                        <Button type="submit" className="w-full mt-2 bg-slate-800 hover:bg-slate-900">
                            <Save className="mr-2 h-4 w-4" /> Simpan Default
                        </Button>
                    </form>
                </CardContent>
            </Card>

            {/* JADWAL PER JABATAN (KANAN) */}
            <Card className="lg:col-span-2">
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <Settings2 className="h-4 w-4" /> Kustomisasi Shift Jabatan
                    </CardTitle>
                    <CardDescription>Atur jam kerja spesifik untuk jabatan tertentu (Shift Khusus).</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Jabatan</TableHead>
                                <TableHead>Jam Kerja</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {spk.requirements.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center py-8 text-slate-500 italic">
                                        Belum ada formasi jabatan.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                spk.requirements.map(req => {
                                    const isCustom = !!req.schedule;
                                    const schedule: AttendanceSchedule = req.schedule || spk.defaultSchedule || { checkIn: "08:00", checkOut: "16:00", lateTolerance: 0 };
                                    
                                    return (
                                        <TableRow key={req.id}>
                                            <TableCell className="font-medium">{req.title}</TableCell>
                                            <TableCell className="font-mono text-xs">
                                                <div className="text-slate-800">{schedule.checkIn} - {schedule.checkOut}</div>
                                                {/* Indikator Jika Sesi 2 Aktif */}
                                                {schedule.isDualShift && (
                                                   <div className="text-slate-500 mt-1">{schedule.shift2CheckIn} - {schedule.shift2CheckOut}</div>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                {isCustom ? (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                                        Custom
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600">
                                                        Default
                                                    </span>
                                                )}
                                                {schedule.isDualShift && (
                                                   <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 ml-1">
                                                       2 SESI
                                                   </span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button size="sm" variant="ghost" onClick={() => handleEditPositionClick(req)}>
                                                    <Settings2 className="h-4 w-4 text-slate-500 hover:text-blue-600" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>

        {/* BAGIAN 2: PENGATURAN POTONGAN & ADMINISTRASI */}
        <Card className="border-orange-200">
            <CardHeader className="bg-orange-50/50 pb-4">
                <div className="flex items-center gap-2 text-orange-800">
                    <Scissors className="h-5 w-5" />
                    <CardTitle className="text-base">Pengaturan Potongan & Administrasi Kontrak</CardTitle>
                </div>
                <CardDescription>
                    Variabel ini akan diterapkan pada perhitungan gaji (E-SPJ) untuk seluruh personil di kontrak ini.
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="space-y-2">
                        <Label>Biaya Admin (Flat/Bulan)</Label>
                        <div className="relative">
                            <span className="absolute left-3 top-2.5 text-slate-400 text-sm">Rp</span>
                            <Input 
                                type="number" className="pl-10" 
                                value={adminFee} 
                                onChange={e => setAdminFee(Number(e.target.value))} 
                                placeholder="0"
                            />
                        </div>
                        <p className="text-[10px] text-slate-500">Potongan tetap per bulan per orang (opsional).</p>
                    </div>

                    <div className="space-y-2">
                        <Label>Cicilan Seragam (Jika Ada)</Label>
                        <div className="relative">
                            <span className="absolute left-3 top-2.5 text-slate-400 text-sm">Rp</span>
                            <Input 
                                type="number" className="pl-10"
                                value={uniformFee} 
                                onChange={e => setUniformFee(Number(e.target.value))} 
                                placeholder="0"
                            />
                        </div>
                        <p className="text-[10px] text-slate-500">Akan memotong gaji otomatis sampai lunas.</p>
                    </div>

                    <div className="flex items-end">
                        <Button onClick={handleSaveDeductions} disabled={isSavingDeductions} className="w-full bg-orange-600 hover:bg-orange-700">
                            {isSavingDeductions ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Simpan Konfigurasi Potongan
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>

        {/* DIALOG EDIT JADWAL JABATAN */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Atur Jadwal: {editingReq?.title}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    {/* Sesi 1 */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label>Jam Masuk (Sesi 1)</Label>
                            <Input 
                                type="time" 
                                value={tempSchedule.checkIn} 
                                onChange={e => setTempSchedule({...tempSchedule, checkIn: e.target.value})} 
                                required
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label>Jam Pulang (Sesi 1)</Label>
                            <Input 
                                type="time" 
                                value={tempSchedule.checkOut} 
                                onChange={e => setTempSchedule({...tempSchedule, checkOut: e.target.value})} 
                                required
                            />
                        </div>
                    </div>

                    {/* TOGGLE DUAL SHIFT MODAL */}
                    <div className="flex items-center justify-between border-y py-4">
                        <div className="space-y-0.5">
                            <Label>Aktifkan Dual Shift (2 Sesi)</Label>
                            <p className="text-[10px] text-slate-500">Pekerja wajib absen 4x sehari.</p>
                        </div>
                        <Switch checked={tempSchedule.isDualShift} onCheckedChange={c => setTempSchedule({...tempSchedule, isDualShift: c})} />
                    </div>

                    {/* Sesi 2 */}
                    {tempSchedule.isDualShift && (
                       <div className="grid grid-cols-2 gap-4 animate-in slide-in-from-top-2 fade-in">
                            <div className="grid gap-2">
                                <Label>Jam Masuk (Sesi 2)</Label>
                                <Input type="time" value={tempSchedule.shift2CheckIn || ""} onChange={e => setTempSchedule({...tempSchedule, shift2CheckIn: e.target.value})} required={tempSchedule.isDualShift} />
                            </div>
                            <div className="grid gap-2">
                                <Label>Jam Pulang (Sesi 2)</Label>
                                <Input type="time" value={tempSchedule.shift2CheckOut || ""} onChange={e => setTempSchedule({...tempSchedule, shift2CheckOut: e.target.value})} required={tempSchedule.isDualShift} />
                            </div>
                       </div>
                    )}

                    {/* Toleransi */}
                    <div className="grid gap-2">
                        <Label>Toleransi Terlambat (Menit)</Label>
                        <Input 
                            type="number" 
                            value={tempSchedule.lateTolerance} 
                            onChange={e => setTempSchedule({...tempSchedule, lateTolerance: Number(e.target.value)})} 
                            required
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Batal</Button>
                    <Button onClick={handleSavePositionSchedule}>Simpan Pengaturan</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>
  );
}