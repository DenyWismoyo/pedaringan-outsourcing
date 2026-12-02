"use client";

import { useState } from "react";
import { useWorkerAuth } from "@/components/providers/worker-auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

export default function PresensiLoginPage() {
  const [nik, setNik] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useWorkerAuth();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nik) return;
    
    setIsSubmitting(true);
    await login(nik);
    setIsSubmitting(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <Card className="w-full max-w-sm shadow-lg border-emerald-100">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto mb-2 flex justify-center">
            <img
              src="/logo.png"
              alt="Logo Perumda PAU Pedaringan"
              className="h-16 w-16 rounded-full object-contain shadow-sm ring-2 ring-emerald-100 bg-white"
            />
          </div>
          <CardTitle className="text-xl text-[#0c5437]">Presensi Pedaringan</CardTitle>
          <CardDescription>Perumda PAU Pedaringan Kota Surakarta — Masukkan NIK Anda untuk memulai presensi</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Input 
                placeholder="Contoh: 337205xxxx" 
                value={nik} 
                onChange={(e) => setNik(e.target.value)}
                className="text-center text-lg tracking-wider"
                type="number"
                inputMode="numeric"
                autoFocus
              />
            </div>
            <Button className="w-full bg-[#127a50] hover:bg-[#0c5437] text-white" size="lg" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : "Masuk Aplikasi"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}