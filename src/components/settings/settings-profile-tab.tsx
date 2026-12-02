"use client";

import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { CompanyProfile, settingsService } from "@/services/settingsService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, Save, Building2, Upload, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";

interface Props {
  initialData: CompanyProfile;
}

export function SettingsProfileTab({ initialData }: Props) {
  const [isSaving, setIsSaving] = useState(false);
  const [previewLogo, setPreviewLogo] = useState<string>(initialData.logoUrl || "");
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const { register, handleSubmit, setValue } = useForm<CompanyProfile>({
    defaultValues: initialData
  });

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error("Ukuran file maksimal 2MB");
        return;
      }
      
      // Preview lokal
      const reader = new FileReader();
      reader.onloadend = () => setPreviewLogo(reader.result as string);
      reader.readAsDataURL(file);

      // Upload langsung (opsional: bisa juga upload saat klik Simpan)
      try {
        const url = await settingsService.uploadLogo(file);
        setValue("logoUrl", url);
        toast.success("Logo berhasil diunggah");
      } catch (err) {
        toast.error("Gagal mengunggah logo");
      }
    }
  };

  const onSubmit = async (data: CompanyProfile) => {
    setIsSaving(true);
    try {
      await settingsService.saveSettings({
        companyName: data.companyName,
        companyAddress: data.companyAddress,
        city: data.city,
        directorName: data.directorName,
        directorNIP: data.directorNIP,
        financeName: data.financeName,
        logoUrl: data.logoUrl
      });
      toast.success("Profil perusahaan berhasil disimpan!");
    } catch (error) {
      toast.error("Gagal menyimpan profil");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid gap-6 md:grid-cols-3">
        {/* KOLOM KIRI: LOGO */}
        <Card className="md:col-span-1 h-fit">
            <CardHeader>
                <CardTitle className="text-sm">Logo Perusahaan</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4">
                <div 
                    className="w-32 h-32 border-2 border-dashed border-slate-200 rounded-lg flex items-center justify-center bg-slate-50 overflow-hidden cursor-pointer hover:bg-slate-100 transition-colors relative group"
                    onClick={() => fileInputRef.current?.click()}
                >
                    {previewLogo ? (
                        <img src={previewLogo} alt="Logo" className="w-full h-full object-contain p-2" />
                    ) : (
                        <div className="text-slate-400 flex flex-col items-center">
                            <ImageIcon className="h-8 w-8 mb-1" />
                            <span className="text-xs">Upload Logo</span>
                        </div>
                    )}
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Upload className="h-6 w-6 text-white" />
                    </div>
                </div>
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept="image/*"
                    onChange={handleLogoChange}
                />
                <p className="text-[10px] text-slate-500 text-center">
                    Klik kotak untuk mengganti logo.<br/>Format: PNG/JPG, Max 2MB.
                </p>
            </CardContent>
        </Card>

        {/* KOLOM KANAN: FORM IDENTITAS */}
        <Card className="md:col-span-2">
            <CardHeader>
            <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                    <Building2 className="h-5 w-5" />
                </div>
                <div>
                    <CardTitle>Identitas Perusahaan</CardTitle>
                    <CardDescription>Informasi ini akan muncul di Kop Surat laporan.</CardDescription>
                </div>
            </div>
            </CardHeader>
            <CardContent className="space-y-4">
            <div className="grid gap-2">
                <Label>Nama Perusahaan / Instansi</Label>
                <Input placeholder="Contoh: Perumda PAU Pedaringan Kota Surakarta" {...register("companyName")} />
            </div>
            <div className="grid gap-2">
                <Label>Alamat Lengkap</Label>
                <Input placeholder="Jl. Kentingan No. 1, Jebres, Kota Surakarta, Jawa Tengah 57126" {...register("companyAddress")} />
            </div>
            <div className="grid gap-2">
                <Label>Kota Domisili (Untuk Tanggal Surat)</Label>
                <Input placeholder="Surakarta" {...register("city")} />
            </div>
            </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pejabat Penandatangan</CardTitle>
          <CardDescription>Nama yang muncul di kolom tanda tangan bawah dokumen.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4 border border-slate-200/90 p-5 rounded-xl bg-slate-50/50 shadow-xs transition-colors hover:border-slate-300">
              <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <h3 className="font-semibold text-sm text-slate-800">Pimpinan / Direktur</h3>
              </div>
              <div className="grid gap-2">
                  <Label className="text-xs text-slate-600 font-medium">Nama Lengkap & Gelar</Label>
                  <Input placeholder="H. Budi Santoso, S.E." {...register("directorName")} className="bg-white" />
              </div>
              <div className="grid gap-2">
                  <Label className="text-xs text-slate-600 font-medium">NIP / NIK (Opsional)</Label>
                  <Input placeholder="-" {...register("directorNIP")} className="bg-white" />
              </div>
          </div>

          <div className="space-y-4 border border-slate-200/90 p-5 rounded-xl bg-slate-50/50 shadow-xs transition-colors hover:border-slate-300">
              <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <h3 className="font-semibold text-sm text-slate-800">Bagian Keuangan / Admin</h3>
              </div>
              <div className="grid gap-2">
                  <Label className="text-xs text-slate-600 font-medium">Nama Lengkap</Label>
                  <Input placeholder="Siti Aminah" {...register("financeName")} className="bg-white" />
              </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
          <Button type="submit" size="lg" className="bg-blue-600 hover:bg-blue-700" disabled={isSaving}>
              {isSaving ? <Loader2 className="animate-spin mr-2" /> : <Save className="mr-2 h-4 w-4" />}
              Simpan Profil
          </Button>
      </div>
    </form>
  );
}