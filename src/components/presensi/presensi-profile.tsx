"use client";

import { Worker } from "@/types/worker";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { LogOut, User, Phone, MapPin, CreditCard } from "lucide-react";

interface Props {
  worker: Worker;
  onLogout: () => void;
}

export function PresensiProfile({ worker, onLogout }: Props) {
  return (
    <div className="space-y-6 pb-20">
      {/* Header Profil */}
      <div className="bg-white p-6 rounded-xl border border-slate-200/90 shadow-xs flex flex-col items-center text-center">
        <Avatar className="h-24 w-24 mb-4 border-4 border-blue-50">
            <AvatarFallback className="bg-blue-600 text-white text-3xl font-bold">
                {worker.fullName.substring(0, 2).toUpperCase()}
            </AvatarFallback>
        </Avatar>
        <h2 className="text-xl font-bold text-slate-800">{worker.fullName}</h2>
        <p className="text-slate-500 text-sm">{worker.position} • {worker.unit}</p>
        <p className="text-xs text-blue-600 bg-blue-50 px-3 py-1 rounded-full mt-2 font-mono">
            NIK: {worker.nik}
        </p>
      </div>

      {/* Info Detail */}
      <Card>
        <CardHeader>
            <CardTitle className="text-base">Informasi Pribadi</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                <Phone className="h-5 w-5 text-slate-400" />
                <div>
                    <p className="text-xs text-slate-500">Nomor Telepon</p>
                    <p className="font-medium">{worker.phone}</p>
                </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                <MapPin className="h-5 w-5 text-slate-400" />
                <div>
                    <p className="text-xs text-slate-500">Alamat Domisili</p>
                    <p className="font-medium line-clamp-1">{worker.address}</p>
                </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                <CreditCard className="h-5 w-5 text-slate-400" />
                <div>
                    <p className="text-xs text-slate-500">Rekening Bank</p>
                    <p className="font-medium">{worker.bankAccount || "-"}</p>
                </div>
            </div>
        </CardContent>
      </Card>

      <Button variant="destructive" className="w-full" onClick={onLogout}>
        <LogOut className="mr-2 h-4 w-4" /> Keluar Aplikasi
      </Button>
      
      <p className="text-center text-xs text-slate-300">
        Versi Aplikasi 2.0.0
      </p>
    </div>
  );
}