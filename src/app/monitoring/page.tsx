"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { monitoringService } from "@/services/monitoringService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, ShieldCheck, Building2 } from "lucide-react";
import { toast } from "sonner";

export default function MonitoringLoginPage() {
  const [unitId, setUnitId] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitId.trim()) return;

    setLoading(true);
    try {
      const result = await monitoringService.verifyUnitAccess(unitId.trim());
      
      if (result.valid) {
        // Simpan sesi di sessionStorage (hilang saat browser ditutup) agar aman
        sessionStorage.setItem("monitoring_session_id", unitId.trim());
        sessionStorage.setItem("monitoring_session_name", result.name || "");
        
        toast.success(`Akses diberikan: ${result.name}`);
        router.push("/monitoring/dashboard");
      } else {
        toast.error("ID Unit tidak ditemukan atau akses ditolak.");
      }
    } catch (error) {
      toast.error("Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-full items-center justify-center p-4 bg-slate-100">
      <Card className="w-full max-w-md shadow-xl border-slate-200">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center mb-2">
            <Building2 className="text-white h-6 w-6" />
          </div>
          <CardTitle className="text-xl font-bold text-slate-800">Unit Monitoring System</CardTitle>
          <CardDescription>
            Masukkan ID Unit Kerja untuk mengakses dashboard monitoring personil realtime.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Input
                placeholder="Masukkan ID Unit (Contoh: xK9d...)"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="text-center font-mono text-lg tracking-wide h-12 border-slate-300 focus:border-blue-500 focus:ring-blue-500"
                autoFocus
                type="password" // Opsional: gunakan password type agar tidak diintip orang lewat
              />
              <p className="text-[10px] text-center text-slate-400">
                ID Unit dapat diminta kepada Admin Pusat.
              </p>
            </div>
            
            <Button 
                type="submit" 
                className="w-full h-12 bg-blue-700 hover:bg-blue-800 font-semibold"
                disabled={loading || !unitId}
            >
              {loading ? <Loader2 className="animate-spin mr-2" /> : <ShieldCheck className="mr-2 h-5 w-5" />}
              Buka Dashboard
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}