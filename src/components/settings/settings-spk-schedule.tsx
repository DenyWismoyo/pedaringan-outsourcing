"use client";

import { useState, useEffect } from "react";
import { SPK, SPKPositionRequirement, AttendanceSchedule } from "@/types/spk";
import { spkService } from "@/services/spkService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch"; // KOMPONEN BARU
import { Save, Clock, Briefcase, Settings2, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function SettingsSPKSchedule() {
  const [loading, setLoading] = useState(true);
  const [spkList, setSpkList] = useState<SPK[]>([]);
  const [selectedSpkId, setSelectedSpkId] = useState<string>("");
  const [selectedSpk, setSelectedSpk] = useState<SPK | null>(null);

  // State untuk Pengaturan Jadwal Default
  const [defSchedule, setDefSchedule] = useState<AttendanceSchedule>({
    checkIn: "08:00", checkOut: "16:00", lateTolerance: 15, isDualShift: false, shift2CheckIn: "13:00", shift2CheckOut: "17:00"
  });

  // Dialog State untuk Edit Jadwal Jabatan
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<SPKPositionRequirement | null>(null);
  const [tempSchedule, setTempSchedule] = useState<AttendanceSchedule>({
    checkIn: "08:00", checkOut: "16:00", lateTolerance: 15, isDualShift: false, shift2CheckIn: "13:00", shift2CheckOut: "17:00"
  });

  // Load Daftar SPK (Hanya yang AKTIF)
  useEffect(() => {
    const fetchSpks = async () => {
      setLoading(true);
      try {
        const data = await spkService.getActiveSPK();
        setSpkList(data);
      } catch (error) {
        toast.error("Gagal memuat daftar proyek");
      } finally {
        setLoading(false);
      }
    };
    fetchSpks();
  }, []);

  // Load Detail SPK saat dipilih & Set State Form Default
  useEffect(() => {
    if (selectedSpkId) {
      const fetchDetail = async () => {
        const detail = await spkService.getSPKById(selectedSpkId);
        setSelectedSpk(detail);
        
        // Inisialisasi state default schedule untuk form kiri
        if (detail?.defaultSchedule) {
           setDefSchedule({
             ...detail.defaultSchedule,
             isDualShift: detail.defaultSchedule.isDualShift || false,
             shift2CheckIn: detail.defaultSchedule.shift2CheckIn || "13:00",
             shift2CheckOut: detail.defaultSchedule.shift2CheckOut || "17:00"
           });
        }
      };
      fetchDetail();
    } else {
        setSelectedSpk(null);
    }
  }, [selectedSpkId]);

  // Handler: Simpan Jadwal Default SPK
  const handleSaveDefault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSpk) return;

    try {
        await spkService.updateSPK(selectedSpk.id, { defaultSchedule: defSchedule });
        toast.success("Jadwal default proyek disimpan");
        setSelectedSpk({ ...selectedSpk, defaultSchedule: defSchedule });
    } catch (err) {
        toast.error("Gagal menyimpan");
    }
  };

  // Handler: Buka Dialog Edit Jabatan
  const handleEditPositionClick = (req: SPKPositionRequirement) => {
    setEditingReq(req);
    const current = req.schedule || selectedSpk?.defaultSchedule || { checkIn: "08:00", checkOut: "16:00", lateTolerance: 15 };
    
    // Pastikan fallback value untuk Shift 2 ada agar input terkontrol
    setTempSchedule({
      ...current,
      isDualShift: current.isDualShift || false,
      shift2CheckIn: current.shift2CheckIn || "13:00",
      shift2CheckOut: current.shift2CheckOut || "17:00"
    });
    
    setIsDialogOpen(true);
  };

  // Handler: Simpan Jadwal Jabatan
  const handleSavePositionSchedule = async () => {
    if (!selectedSpk || !editingReq) return;

    const updatedRequirements = selectedSpk.requirements.map(r => 
        r.id === editingReq.id ? { ...r, schedule: tempSchedule } : r
    );

    try {
        await spkService.updateSPK(selectedSpk.id, { requirements: updatedRequirements });
        toast.success(`Jadwal untuk ${editingReq.title} diperbarui`);
        setSelectedSpk({ ...selectedSpk, requirements: updatedRequirements });
        setIsDialogOpen(false);
    } catch (err) {
        toast.error("Gagal update jadwal jabatan");
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. PILIH PROYEK */}
      <Card className="bg-slate-50 border-slate-200">
        <CardContent className="p-4 flex items-center gap-4">
            <div className="p-2 bg-white rounded-md shadow-xs text-blue-600">
                <Briefcase className="h-6 w-6" />
            </div>
            <div className="flex-1">
                <Label className="mb-1 block text-slate-500 text-xs uppercase font-bold">Pilih Proyek Aktif</Label>
                <Select value={selectedSpkId} onValueChange={setSelectedSpkId} disabled={loading}>
                    <SelectTrigger className="bg-white">
                        <SelectValue placeholder={loading ? "Memuat data..." : "Pilih lokasi untuk konfigurasi..."} />
                    </SelectTrigger>
                    <SelectContent>
                        {spkList.length === 0 && !loading ? (
                             <SelectItem value="none" disabled>Tidak ada proyek aktif</SelectItem>
                        ) : (
                            spkList.map(s => (
                                <SelectItem key={s.id} value={s.id}>{s.dinasName} - {s.title}</SelectItem>
                            ))
                        )}
                    </SelectContent>
                </Select>
            </div>
            {loading && <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
        </CardContent>
      </Card>

      {selectedSpk && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4">
            
            {/* 2. JADWAL DEFAULT PROYEK (KIRI) */}
            <Card className="lg:col-span-1 h-fit">
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <Settings2 className="h-4 w-4" /> Pengaturan Umum Proyek
                    </CardTitle>
                    <CardDescription>Berlaku untuk semua personil di lokasi ini kecuali diatur khusus.</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSaveDefault} className="space-y-4">
                        <div className="grid gap-2">
                            <Label>Jam Masuk (Sesi 1)</Label>
                            <Input type="time" value={defSchedule.checkIn} onChange={e => setDefSchedule({...defSchedule, checkIn: e.target.value})} required />
                        </div>
                        <div className="grid gap-2">
                            <Label>Jam Pulang (Sesi 1)</Label>
                            <Input type="time" value={defSchedule.checkOut} onChange={e => setDefSchedule({...defSchedule, checkOut: e.target.value})} required />
                        </div>

                        {/* TOGGLE DUAL SHIFT */}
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

            {/* 3. LIST JABATAN (KANAN) */}
            <Card className="lg:col-span-2">
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                        <Clock className="h-4 w-4" /> Jadwal Per Jabatan (Shift)
                    </CardTitle>
                    <CardDescription>Kustomisasi jam kerja untuk posisi tertentu (misal: Kebersihan datang lebih pagi).</CardDescription>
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
                            {selectedSpk.requirements.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center py-8 text-slate-500 italic">
                                        Belum ada formasi jabatan di proyek ini.
                                        <br/>
                                        <span className="text-xs">Tambahkan lewat menu Manajemen SPK.</span>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                selectedSpk.requirements.map(req => {
                                    const isCustom = !!req.schedule;
                                    const schedule: AttendanceSchedule = req.schedule || selectedSpk.defaultSchedule || { checkIn: "08:00", checkOut: "16:00", lateTolerance: 0 };
                                    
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
      )}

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
                        <Input type="time" value={tempSchedule.checkIn} onChange={e => setTempSchedule({...tempSchedule, checkIn: e.target.value})} required />
                    </div>
                    <div className="grid gap-2">
                        <Label>Jam Pulang (Sesi 1)</Label>
                        <Input type="time" value={tempSchedule.checkOut} onChange={e => setTempSchedule({...tempSchedule, checkOut: e.target.value})} required />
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
                    <Input type="number" value={tempSchedule.lateTolerance} onChange={e => setTempSchedule({...tempSchedule, lateTolerance: Number(e.target.value)})} required />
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