"use client";

import { useState, useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { SPK, SPKWorkUnitSnapshot } from "@/types/spk";
import { spkService } from "@/services/spkService";
import { workUnitService } from "@/services/workUnitService"; // Import Service Unit
import { WorkUnit } from "@/types/work-unit";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox"; 
import { Loader2, Save, MapPin, Building2, ExternalLink, Search, Filter, CheckSquare, XSquare, Square } from "lucide-react";
import { toast } from "sonner";
import { LocationPicker } from "@/components/ui/location-picker"; 
import { Badge } from "@/components/ui/badge";

interface Props {
  spk: SPK;
  onUpdate: () => void;
}

export function SPKOverviewTab({ spk, onUpdate }: Props) {
  const [isSaving, setIsSaving] = useState(false);
  
  // State untuk Master Unit
  const [masterUnits, setMasterUnits] = useState<WorkUnit[]>([]);
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);
  const [isLoadingUnits, setIsLoadingUnits] = useState(false);
  
  // --- STATE BARU UNTUK UI SEARCH & FILTER ---
  const [unitSearch, setUnitSearch] = useState("");
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);

  const { register, handleSubmit, setValue, watch } = useForm({
    defaultValues: {
      contractValue: spk.contractValue || 0,
      picName: spk.picName || "",
      picPhone: spk.picPhone || "",
      description: spk.description || "",
      spkNumber: spk.spkNumber,
      title: spk.title,
      // Default Values untuk Lokasi (Flat structure untuk form)
      lat: spk.location?.lat || -6.200000,
      lng: spk.location?.lng || 106.816666,
      radiusMeter: spk.location?.radiusMeter || 50,
      address: spk.location?.address || ""
    }
  });

  // Watch nilai lat/lng/radius agar peta realtime update saat input manual
  const currentLat = watch("lat");
  const currentLng = watch("lng");
  const currentRadius = watch("radiusMeter");

  // 1. Fetch Master Units & Init Selected
  useEffect(() => {
    const loadUnits = async () => {
        setIsLoadingUnits(true);
        try {
            const units = await workUnitService.getWorkUnits();
            setMasterUnits(units);
            
            // Pre-select units yang sudah ada di SPK
            if (spk.workUnits) {
                setSelectedUnitIds(spk.workUnits.map(u => u.unitId));
            }
        } catch (e) {
            console.error("Gagal load unit", e);
        } finally {
            setIsLoadingUnits(false);
        }
    };
    loadUnits();
  }, [spk.id]); 

  // --- LOGIC FILTERING UNIT KERJA ---
  const filteredUnits = useMemo(() => {
    return masterUnits.filter(unit => {
        // 1. Filter Search (Nama atau Kode)
        const searchLower = unitSearch.toLowerCase();
        const matchSearch = unit.name.toLowerCase().includes(searchLower) || 
                            (unit.code || "").toLowerCase().includes(searchLower);
        
        // 2. Filter "Show Selected Only"
        if (showSelectedOnly) {
            return matchSearch && selectedUnitIds.includes(unit.id);
        }
        
        return matchSearch;
    });
  }, [masterUnits, unitSearch, showSelectedOnly, selectedUnitIds]);

  // Handle Toggle Unit Checkbox
  const handleToggleUnit = (unitId: string) => {
    setSelectedUnitIds(prev => 
        prev.includes(unitId) 
        ? prev.filter(id => id !== unitId) 
        : [...prev, unitId]
    );
  };

  // Handle Select All Filtered (Pilih semua yang tampil saat ini)
  const handleSelectAllVisible = () => {
    const visibleIds = filteredUnits.map(u => u.id);
    const newSelection = [...new Set([...selectedUnitIds, ...visibleIds])];
    setSelectedUnitIds(newSelection);
    toast.info(`${visibleIds.length} unit terpilih ditambahkan.`);
  };

  // Handle Clear Selection (Hapus semua pilihan)
  const handleClearSelection = () => {
    if (confirm("Kosongkan semua pilihan unit kerja?")) {
        setSelectedUnitIds([]);
    }
  };

  // Handle Map Select
  const handleMapSelect = (lat: number, lng: number) => {
    setValue("lat", lat);
    setValue("lng", lng);
  };

  const onSubmit = async (data: any) => {
    setIsSaving(true);
    try {
      // 1. Prepare Snapshot Unit Kerja Terpilih
      const selectedSnapshots: SPKWorkUnitSnapshot[] = masterUnits
        .filter(u => selectedUnitIds.includes(u.id))
        .map(u => ({
            unitId: u.id,
            name: u.name,
            location: {
                latitude: u.location.latitude,
                longitude: u.location.longitude,
                radius: u.radius
            }
        }));

      // 2. Prepare Update Payload
      const updatePayload = {
        spkNumber: data.spkNumber,
        title: data.title,
        description: data.description,
        contractValue: Number(data.contractValue),
        picName: data.picName,
        picPhone: data.picPhone,
        // Update Work Units
        workUnits: selectedSnapshots,
        // Legacy Location (Tetap disimpan sebagai backup/pusat)
        location: {
            lat: Number(data.lat),
            lng: Number(data.lng),
            radiusMeter: Number(data.radiusMeter),
            address: data.address
        }
      };

      await spkService.updateSPK(spk.id, updatePayload);
      toast.success("Informasi & Unit Kerja berhasil disimpan");
      onUpdate();
    } catch (error) {
      toast.error("Gagal menyimpan data");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-6">
        <Card>
            <CardHeader>
            <CardTitle>Data Kontrak</CardTitle>
            <CardDescription>Informasi dasar mengenai kontrak kerjasama.</CardDescription>
            </CardHeader>
            <CardContent>
            <form id="spk-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid gap-2">
                <Label>Nomor SPK</Label>
                <Input {...register("spkNumber")} />
                </div>
                <div className="grid gap-2">
                <Label>Judul Pekerjaan</Label>
                <Input {...register("title")} />
                </div>
                <div className="grid gap-2">
                <Label className="text-green-700 font-semibold">Nilai Kontrak (Rp)</Label>
                <Input type="number" {...register("contractValue")} className="text-lg font-medium" />
                </div>
                <div className="grid gap-2">
                <Label>Keterangan Tambahan</Label>
                <Textarea {...register("description")} placeholder="Catatan khusus kontrak..." />
                </div>
            </form>
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
            <CardTitle>Kontak PIC (Dinas)</CardTitle>
            <CardDescription>Penanggung jawab di lokasi.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid gap-2">
                <Label>Nama PIC / PPTK</Label>
                <Input form="spk-form" {...register("picName")} placeholder="Contoh: Bp. Hartono" />
                </div>
                <div className="grid gap-2">
                <Label>Nomor Telepon / WA</Label>
                <Input form="spk-form" {...register("picPhone")} placeholder="081xxxxx" />
                </div>
            </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        
        {/* SECTION UNIT KERJA (UPDATED LAYOUT) */}
        <Card className="border-indigo-200 bg-white shadow-sm overflow-hidden flex flex-col h-[500px]">
            <CardHeader className="bg-indigo-50/50 pb-3 border-b border-indigo-100">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-indigo-100 rounded text-indigo-600">
                            <Building2 className="h-4 w-4" />
                        </div>
                        <div>
                            <CardTitle className="text-sm font-bold text-indigo-900">Unit Kerja Operasional</CardTitle>
                            <CardDescription className="text-xs">Lokasi/Pos jaga aktif kontrak ini.</CardDescription>
                        </div>
                    </div>
                    <Badge variant="outline" className="bg-white text-indigo-700 border-indigo-200">
                        {selectedUnitIds.length} Dipilih
                    </Badge>
                </div>

                {/* TOOLBAR SEARCH & FILTER */}
                <div className="mt-3 space-y-2">
                    <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <Input 
                            placeholder="Cari nama unit atau kode..." 
                            className="pl-8 h-9 text-sm bg-white"
                            value={unitSearch}
                            onChange={(e) => setUnitSearch(e.target.value)}
                        />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <Button 
                            variant={showSelectedOnly ? "secondary" : "ghost"} 
                            size="sm" 
                            className={`h-7 text-xs ${showSelectedOnly ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200' : 'text-slate-500'}`}
                            onClick={() => setShowSelectedOnly(!showSelectedOnly)}
                        >
                            <Filter className="h-3 w-3 mr-1.5" />
                            {showSelectedOnly ? "Tampil Terpilih Saja" : "Tampil Semua"}
                        </Button>

                        <div className="flex items-center gap-1">
                             <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-7 w-7 p-0 text-slate-400 hover:text-indigo-600"
                                title="Pilih Semua yang Tampil"
                                onClick={handleSelectAllVisible}
                            >
                                <CheckSquare className="h-4 w-4" />
                            </Button>
                            <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-7 w-7 p-0 text-slate-400 hover:text-red-600"
                                title="Hapus Semua Pilihan"
                                onClick={handleClearSelection}
                            >
                                <XSquare className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="p-0 flex-1 overflow-y-auto bg-slate-50/30">
                {isLoadingUnits ? (
                    <div className="flex flex-col items-center justify-center h-full py-8 text-slate-400">
                        <Loader2 className="animate-spin h-6 w-6 mb-2" />
                        <span className="text-xs">Memuat data unit...</span>
                    </div>
                ) : masterUnits.length === 0 ? (
                    <div className="p-6 text-center">
                         <p className="text-sm text-slate-500 italic">Belum ada Master Unit Kerja.</p>
                         <p className="text-xs text-slate-400 mt-1">Silakan buat di menu Settings.</p>
                    </div>
                ) : filteredUnits.length === 0 ? (
                    <div className="p-8 text-center text-slate-400">
                        <Search className="h-8 w-8 mx-auto mb-2 opacity-20" />
                        <p className="text-sm">Tidak ditemukan unit dengan kata kunci "{unitSearch}"</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {filteredUnits.map(unit => {
                            const isSelected = selectedUnitIds.includes(unit.id);
                            return (
                                <div 
                                    key={unit.id} 
                                    className={`
                                        flex items-start space-x-3 p-3 transition cursor-pointer select-none group
                                        ${isSelected ? 'bg-indigo-50/60 hover:bg-indigo-50' : 'hover:bg-white bg-white'}
                                    `}
                                    onClick={() => handleToggleUnit(unit.id)}
                                >
                                    <div className="pt-0.5">
                                        <Checkbox 
                                            id={`unit-${unit.id}`} 
                                            checked={isSelected}
                                            onCheckedChange={() => handleToggleUnit(unit.id)}
                                            className="data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600"
                                        />
                                    </div>
                                    <div className="grid gap-0.5 leading-none flex-1">
                                        <label
                                            htmlFor={`unit-${unit.id}`}
                                            className={`text-sm font-medium cursor-pointer ${isSelected ? 'text-indigo-900' : 'text-slate-700'}`}
                                        >
                                            {unit.name} 
                                            {unit.code && <span className="ml-2 text-xs text-slate-400 font-normal bg-slate-100 px-1 rounded">#{unit.code}</span>}
                                        </label>
                                        <div className="flex items-center gap-1 text-[11px] text-slate-500">
                                            <MapPin className="h-3 w-3 opacity-50" />
                                            <span className="line-clamp-1">{unit.address || "Alamat belum diatur"}</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </CardContent>
            
            <div className="p-2 bg-white border-t border-slate-100 text-[10px] text-slate-400 text-center">
                Menampilkan {filteredUnits.length} dari {masterUnits.length} Unit
            </div>
        </Card>

        {/* SECTION LEGACY: PENGATURAN LOKASI PUSAT / DEFAULT */}
        <Card className="border-slate-200">
            <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                    <div className="p-2 bg-slate-100 rounded text-slate-600">
                        <MapPin className="h-5 w-5" />
                    </div>
                    <div>
                        <CardTitle className="text-base">Titik Pusat / Default (Legacy)</CardTitle>
                        <CardDescription>Digunakan jika pekerja tidak di-assign ke unit spesifik.</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {/* PETA DI SINI */}
                <div className="mb-4">
                    <LocationPicker 
                        lat={Number(currentLat)}
                        lng={Number(currentLng)}
                        radius={Number(currentRadius)}
                        onLocationSelect={handleMapSelect}
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label>Latitude</Label>
                        <Input form="spk-form" {...register("lat")} placeholder="-6.xxxxx" />
                    </div>
                    <div className="grid gap-2">
                        <Label>Longitude</Label>
                        <Input form="spk-form" {...register("lng")} placeholder="106.xxxxx" />
                    </div>
                </div>
                
                <div className="grid gap-2">
                    <div className="flex items-center justify-between">
                        <Label className="text-slate-700 font-medium">Radius Toleransi (Meter)</Label>
                        <span className="text-xs text-slate-500">Rekomendasi area indoor/luas: 150m - 300m</span>
                    </div>
                    <Input form="spk-form" type="number" {...register("radiusMeter")} placeholder="150" />
                    <div className="flex flex-wrap gap-1.5 pt-1">
                        {[
                            { label: "100m", val: 100 },
                            { label: "150m (Standar)", val: 150 },
                            { label: "300m (Kawasan)", val: 300 },
                            { label: "500m (Proyek Luas)", val: 500 }
                        ].map((preset) => (
                            <Button
                                key={preset.val}
                                type="button"
                                size="sm"
                                variant={Number(currentRadius) === preset.val ? "default" : "outline"}
                                className={`h-7 px-2.5 text-xs rounded-lg transition-all ${
                                    Number(currentRadius) === preset.val
                                        ? "bg-blue-600 text-white font-bold"
                                        : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                                }`}
                                onClick={() => setValue("radiusMeter", preset.val, { shouldDirty: true })}
                            >
                                {preset.label}
                            </Button>
                        ))}
                    </div>
                </div>
                
                <div className="grid gap-2">
                    <Label>Alamat Lengkap</Label>
                    <Textarea form="spk-form" {...register("address")} placeholder="Alamat titik pusat..." className="bg-white h-20" />
                </div>

                <div className="pt-2 text-right">
                    <a 
                        href="https://www.google.com/maps" 
                        target="_blank" 
                        className="text-xs text-blue-600 underline hover:text-blue-800 flex items-center justify-end gap-1"
                    >
                        Buka Google Maps <ExternalLink className="h-3 w-3" />
                    </a>
                </div>
            </CardContent>
        </Card>

        <div className="flex justify-end sticky bottom-4 z-10">
             <Button form="spk-form" type="submit" disabled={isSaving} size="lg" className="bg-blue-600 hover:bg-blue-700 w-full md:w-auto shadow-lg">
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Simpan Semua Perubahan
            </Button>
        </div>
      </div>
    </div>
  );
}