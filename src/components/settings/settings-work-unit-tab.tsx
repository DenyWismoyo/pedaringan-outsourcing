"use client";

import { useState, useEffect, useRef } from "react";
import { Plus, Search, MapPin, Pencil, Trash2, Building2, Loader2, QrCode, Copy, Download, Upload, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { WorkUnit } from "@/types/work-unit";
import { workUnitService } from "@/services/workUnitService";
import { LocationPicker } from "@/components/ui/location-picker";
import { UnitQRDialog } from "@/components/settings/unit-qr-dialog";

export function SettingsWorkUnitTab() {
  const [units, setUnits] = useState<WorkUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingUnit, setEditingUnit] = useState<WorkUnit | null>(null);

  // QR Code State
  const [isQrDialogOpen, setIsQrDialogOpen] = useState(false);
  const [qrTargetUnit, setQrTargetUnit] = useState<WorkUnit | null>(null);

  // Import/Export State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    address: "",
    latitude: "",
    longitude: "",
    radius: "100"
  });

  const fetchUnits = async () => {
    try {
      setLoading(true);
      const data = await workUnitService.getWorkUnits();
      setUnits(data);
    } catch (error) {
      console.error(error);
      toast.error("Gagal memuat data unit kerja");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnits();
  }, []);

  const handleOpenDialog = (unit?: WorkUnit) => {
    if (unit) {
      setEditingUnit(unit);
      setFormData({
        name: unit.name || "",
        code: unit.code || "",
        address: unit.address || "",
        latitude: unit.location?.latitude?.toString() || "0",
        longitude: unit.location?.longitude?.toString() || "0",
        radius: unit.radius?.toString() || "100"
      });
    } else {
      setEditingUnit(null);
      setFormData({
        name: "",
        code: "",
        address: "",
        latitude: "", 
        longitude: "",
        radius: "100"
      });
    }
    setIsDialogOpen(true);
  };

  const handleOpenQr = (unit: WorkUnit) => {
    setQrTargetUnit(unit);
    setIsQrDialogOpen(true);
  };

  const handleLocationSelect = (lat: number, lng: number) => {
    setFormData(prev => ({
        ...prev,
        latitude: lat.toString(),
        longitude: lng.toString()
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.latitude || !formData.longitude) {
      toast.error("Nama dan Koordinat wajib diisi");
      return;
    }
    try {
      setIsSubmitting(true);
      const payload = {
        name: formData.name,
        code: formData.code,
        address: formData.address,
        location: {
          latitude: parseFloat(formData.latitude),
          longitude: parseFloat(formData.longitude)
        },
        radius: parseInt(formData.radius) || 100
      };
      if (editingUnit) {
        await workUnitService.updateWorkUnit(editingUnit.id, payload);
        toast.success("Unit kerja berhasil diperbarui");
      } else {
        await workUnitService.createWorkUnit(payload);
        toast.success("Unit kerja berhasil ditambahkan");
      }
      setIsDialogOpen(false);
      fetchUnits();
    } catch (error) {
      console.error(error);
      toast.error("Gagal menyimpan unit kerja");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (typeof window !== 'undefined' && window.confirm("Apakah Anda yakin ingin menghapus unit kerja ini?")) {
      try {
        await workUnitService.deleteWorkUnit(id);
        toast.success("Unit kerja dihapus");
        fetchUnits();
      } catch (error) {
        console.error(error);
        toast.error("Gagal menghapus");
      }
    }
  };

  // --- FITUR EXPORT (CSV) ---
  const handleExport = () => {
    if (units.length === 0) {
      toast.error("Tidak ada data untuk diexport");
      return;
    }

    // Header CSV
    const headers = ["Nama Unit,Kode Unit,Alamat,Latitude,Longitude,Radius (Meter)"];
    
    // Data Rows
    const rows = units.map(u => {
      // Escape koma dalam teks agar tidak merusak format CSV
      const safeName = `"${(u.name || "").replace(/"/g, '""')}"`;
      const safeAddr = `"${(u.address || "").replace(/"/g, '""')}"`;
      const safeCode = `"${(u.code || "").replace(/"/g, '""')}"`;
      
      return `${safeName},${safeCode},${safeAddr},${u.location?.latitude || 0},${u.location?.longitude || 0},${u.radius || 100}`;
    });

    const csvContent = [headers, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `data_unit_kerja_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- FITUR IMPORT (CSV) ---
  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const processImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) throw new Error("File kosong");

        // Parse CSV manual (Simple split)
        const lines = text.split("\n");
        const dataToImport: any[] = [];
        
        // Skip header (baris pertama) -> Mulai index 1
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;

          // Split by comma, handling quotes sederhana
          // Note: Untuk production massal disarankan pakai library papaparse, 
          // tapi ini cukup untuk format simple "Nama,Kode,Alamat,Lat,Lng,Radius"
          // Kita asumsikan user menggunakan format template dari Export
          
          // Regex match csv columns: menangani koma di dalam tanda kutip
          const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
          
          // Fallback simple split jika regex fail atau format simple
          const cols = matches ? matches.map(s => s.replace(/^"|"$/g, '')) : line.split(",");

          if (cols.length >= 1) { // Minimal ada nama
             const name = cols[0]?.trim();
             const code = cols[1]?.trim() || "";
             const address = cols[2]?.trim() || "";
             const lat = parseFloat(cols[3]) || 0;
             const lng = parseFloat(cols[4]) || 0;
             const rad = parseInt(cols[5]) || 100;

             if (name) {
                dataToImport.push({
                    name, code, address, latitude: lat, longitude: lng, radius: rad
                });
             }
          }
        }

        if (dataToImport.length > 0) {
            const count = await workUnitService.importWorkUnitsBatch(dataToImport);
            toast.success(`Berhasil mengimport ${count} unit kerja!`);
            fetchUnits();
        } else {
            toast.warning("Tidak ada data valid yang ditemukan dalam file.");
        }

      } catch (err) {
        console.error("Import error:", err);
        toast.error("Gagal memproses file. Pastikan format CSV benar.");
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = ""; // Reset input
      }
    };

    reader.readAsText(file);
  };

  const filteredUnits = units.filter(unit => 
    (unit.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (unit.code || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-4">
      {/* Hidden File Input for Import */}
      <input 
        type="file" 
        accept=".csv" 
        ref={fileInputRef} 
        className="hidden" 
        onChange={processImportFile}
      />

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <CardTitle>Unit Kerja & Lokasi</CardTitle>
              <CardDescription>
                Kelola daftar lokasi kantor, pabrik, atau site project untuk validasi presensi.
              </CardDescription>
            </div>
            
            {/* ACTION BUTTONS */}
            <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleExport} disabled={loading}>
                    <Download className="mr-2 h-4 w-4" /> 
                    Export Data
                </Button>
                <Button variant="outline" size="sm" onClick={handleImportClick} disabled={isImporting}>
                    {isImporting ? <Loader2 className="animate-spin mr-2 h-4 w-4"/> : <Upload className="mr-2 h-4 w-4" />}
                    Import Excel/CSV
                </Button>
                <Button onClick={() => handleOpenDialog()}>
                    <Plus className="mr-2 h-4 w-4" /> Tambah Unit
                </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2 mb-4">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Cari nama atau kode unit..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="max-w-sm"
            />
          </div>

          <div className="admin-table-container">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Unit</TableHead>
                  <TableHead>Kode</TableHead>
                  <TableHead>Alamat & Lokasi</TableHead>
                  <TableHead>Radius</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Memuat data...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredUnits.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      Belum ada unit kerja. Silakan tambah baru atau Import data.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredUnits.map((unit) => (
                    <TableRow key={unit.id}>
                      <TableCell className="font-medium align-top">
                        <div className="flex items-start gap-3">
                          <div className="mt-1 p-1.5 bg-blue-50 rounded text-blue-600">
                             <Building2 className="h-4 w-4" />
                          </div>
                          <div>
                             <div className="font-bold text-slate-800">{unit.name}</div>
                             
                             {/* ID UNIT (BISA DICOPY) */}
                             <div 
                                className="flex items-center gap-1 text-[10px] text-slate-400 font-mono mt-1 cursor-pointer hover:text-blue-600 hover:bg-slate-50 w-fit px-1.5 py-0.5 rounded -ml-1.5 transition-colors border border-transparent hover:border-slate-200"
                                onClick={() => {
                                    navigator.clipboard.writeText(unit.id);
                                    toast.success(`ID Unit disalin: ${unit.id}`);
                                }}
                                title="Klik untuk menyalin ID Unit (Untuk Login Monitoring)"
                             >
                                <span>ID: {unit.id}</span>
                                <Copy className="h-3 w-3" />
                             </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="align-top pt-4">
                        {unit.code ? <span className="font-mono bg-slate-100 px-2 py-1 rounded text-xs">{unit.code}</span> : "-"}
                      </TableCell>
                      <TableCell className="align-top pt-4">
                        <div className="text-sm line-clamp-1 max-w-[200px]" title={unit.address}>{unit.address}</div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <MapPin className="h-3 w-3" />
                          {unit.location?.latitude?.toFixed(5)}, {unit.location?.longitude?.toFixed(5)}
                        </div>
                      </TableCell>
                      <TableCell className="align-top pt-4 text-slate-600">{unit.radius} meter</TableCell>
                      <TableCell className="text-right align-top pt-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="outline" size="icon" className="h-8 w-8 text-indigo-600 border-indigo-200 bg-indigo-50 hover:bg-indigo-100" onClick={() => handleOpenQr(unit)} title="Lihat QR Code">
                             <QrCode className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenDialog(unit)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => handleDelete(unit.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* DIALOG FORM INPUT UNIT */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingUnit ? "Edit Unit Kerja" : "Tambah Unit Kerja Baru"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nama Unit *</Label>
                <Input 
                  id="name" 
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="Contoh: Gudang Pusat"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="code">Kode Unit</Label>
                <Input 
                  id="code" 
                  value={formData.code}
                  onChange={(e) => setFormData({...formData, code: e.target.value})}
                  placeholder="Contoh: WH-01"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Alamat Lengkap</Label>
              <Input 
                id="address" 
                value={formData.address}
                onChange={(e) => setFormData({...formData, address: e.target.value})}
                placeholder="Jl. Raya No. 123..."
              />
            </div>

            <div className="space-y-2">
               <Label>Titik Koordinat *</Label>
               <LocationPicker 
                  lat={parseFloat(formData.latitude) || 0}
                  lng={parseFloat(formData.longitude) || 0}
                  radius={parseInt(formData.radius) || 100}
                  onLocationSelect={handleLocationSelect}
               />
               <div className="grid grid-cols-3 gap-4 pt-2">
                <div className="space-y-1">
                   <Label className="text-xs">Latitude</Label>
                   <Input 
                      value={formData.latitude}
                      onChange={(e) => setFormData({...formData, latitude: e.target.value})}
                      type="number" step="any" required placeholder="-6.xxx"
                   />
                </div>
                <div className="space-y-1">
                   <Label className="text-xs">Longitude</Label>
                   <Input 
                      value={formData.longitude}
                      onChange={(e) => setFormData({...formData, longitude: e.target.value})}
                      type="number" step="any" required placeholder="106.xxx"
                   />
                </div>
                <div className="space-y-1">
                   <Label className="text-xs">Radius (M)</Label>
                   <Input 
                      id="radius" 
                      type="number" 
                      value={formData.radius}
                      onChange={(e) => setFormData({...formData, radius: e.target.value})}
                      min="10"
                   />
                </div>
              </div>
              <div className="pt-1.5 space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-semibold text-slate-600">Preset Radius Cepat</Label>
                  <span className="text-[10px] text-slate-400">Rekomendasi area gedung: 150m - 300m</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "100m", val: "100" },
                    { label: "150m (Standar)", val: "150" },
                    { label: "300m (Gedung/Kawasan)", val: "300" },
                    { label: "500m (Proyek Luas)", val: "500" }
                  ].map((preset) => (
                    <Button
                      key={preset.val}
                      type="button"
                      size="sm"
                      variant={formData.radius === preset.val ? "default" : "outline"}
                      className={`h-6 px-2 text-[11px] rounded-lg transition-all ${
                        formData.radius === preset.val
                          ? "bg-blue-600 text-white font-bold"
                          : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                      onClick={() => setFormData({ ...formData, radius: preset.val })}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Menyimpan..." : "Simpan Unit Kerja"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG CETAK QR */}
      <UnitQRDialog 
        open={isQrDialogOpen} 
        onOpenChange={setIsQrDialogOpen} 
        unit={qrTargetUnit} 
      />
    </div>
  );
}