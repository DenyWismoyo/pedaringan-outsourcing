// LOKASI FILE: src/components/espj/espj-stats.tsx
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SPK } from "@/types/spk";
import { Users, Banknote, CalendarCheck } from "lucide-react";

interface Props {
  spk: SPK;
  totalPersonil: number;
  totalNet: number;
  unitName?: string; // Tambahkan prop ini (optional agar backward compatible)
}

export function ESPJStats({ spk, totalPersonil, totalNet, unitName }: Props) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Informasi SPK</CardTitle>
          <CalendarCheck className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold truncate" title={spk.dinasName}>{spk.dinasName}</div>
          <p className="text-xs text-muted-foreground truncate">{spk.title}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Personil</CardTitle>
          <Users className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{totalPersonil}</div>
          <p className="text-xs text-muted-foreground">
            {unitName && unitName !== 'all' ? `Unit: ${unitName}` : 'Semua Unit'}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Honorarium</CardTitle>
          <Banknote className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            Rp {totalNet.toLocaleString("id-ID")}
          </div>
          <p className="text-xs text-muted-foreground">
             Estimasi Realisasi Bulan Ini
          </p>
        </CardContent>
      </Card>
    </div>
  );
}