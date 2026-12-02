// LOKASI FILE: src/components/legal/legal-stats.tsx
"use client";

import { Card, CardContent } from "@/components/ui/card";
import { CompanyDocument } from "@/types/company-document";
import { ShieldCheck, AlertTriangle, XCircle, FileText } from "lucide-react";

interface Props {
  documents: CompanyDocument[];
}

export function LegalStats({ documents }: Props) {
  const total = documents.length;
  const expired = documents.filter(d => d.status === 'expired').length;
  const warning = documents.filter(d => d.status === 'warning').length;
  const active = documents.filter(d => d.status === 'active').length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      
      {/* Total Aset */}
      <Card className="bg-white border-l-4 border-l-blue-500 shadow-sm">
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Total Dokumen</p>
            <h3 className="text-2xl font-bold text-slate-800">{total}</h3>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-full">
            <FileText className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>

      {/* Dokumen Aktif */}
      <Card className="bg-white border-l-4 border-l-green-500 shadow-sm">
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Status Aman</p>
            <h3 className="text-2xl font-bold text-green-700">{active}</h3>
          </div>
          <div className="p-3 bg-green-50 text-green-600 rounded-full">
            <ShieldCheck className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>

      {/* Warning (Masa Tenggang) */}
      <Card className="bg-white border-l-4 border-l-yellow-500 shadow-sm">
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Segera Habis</p>
            <h3 className="text-2xl font-bold text-yellow-600">{warning}</h3>
            <p className="text-[10px] text-slate-400">Kurang dari 60 hari</p>
          </div>
          <div className="p-3 bg-yellow-50 text-yellow-600 rounded-full animate-pulse">
            <AlertTriangle className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>

      {/* Expired */}
      <Card className="bg-white border-l-4 border-l-red-500 shadow-sm">
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase">Kadaluarsa</p>
            <h3 className="text-2xl font-bold text-red-600">{expired}</h3>
            <p className="text-[10px] text-slate-400">Perlu tindakan!</p>
          </div>
          <div className="p-3 bg-red-50 text-red-600 rounded-full">
            <XCircle className="h-6 w-6" />
          </div>
        </CardContent>
      </Card>

    </div>
  );
}