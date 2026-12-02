"use client";

import { useEffect, useState } from "react";
import { payrollService } from "@/services/payrollService";
import { PayrollHistory } from "@/types/payroll";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Banknote, Calendar, ChevronRight, FileText } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { SalaryDetailDialog } from "./salary-detail-dialog";

interface Props {
  workerId: string;
}

export function PresensiSalary({ workerId }: Props) {
  const [data, setData] = useState<PayrollHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlip, setSelectedSlip] = useState<PayrollHistory | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const fetch = async () => {
        try {
            const result = await payrollService.getWorkerPayrolls(workerId);
            setData(result);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };
    fetch();
  }, [workerId]);

  const handleOpenDetail = (item: PayrollHistory) => {
    setSelectedSlip(item);
    setIsOpen(true);
  };

  if (loading) return <div className="p-10 flex justify-center"><Loader2 className="animate-spin text-emerald-600" /></div>;

  return (
    <div className="space-y-4 px-6 pb-24">
        <div className="flex items-center gap-3 mb-6 mt-4">
            <div className="p-3 bg-green-100 rounded-full text-green-600">
                <Banknote className="h-6 w-6" />
            </div>
            <div>
                <h2 className="text-xl font-bold text-slate-800">Slip Gaji</h2>
                <p className="text-xs text-slate-500">Riwayat penerimaan gaji anda.</p>
            </div>
        </div>

        {data.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed rounded-xl bg-slate-50">
                <FileText className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                <p className="text-slate-500 text-sm">Belum ada data slip gaji.</p>
                <p className="text-[10px] text-slate-400 mt-1">Slip gaji akan muncul setelah periode penggajian ditutup.</p>
            </div>
        ) : (
            <div className="space-y-3">
                {data.map((item) => (
                    <Card 
                        key={item.id} 
                        className="active:scale-95 transition-transform cursor-pointer border-l-4 border-l-green-500 shadow-sm hover:shadow-md"
                        onClick={() => handleOpenDetail(item)}
                    >
                        <CardContent className="p-4 flex items-center justify-between">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                    <Calendar className="h-3 w-3 text-slate-400" />
                                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                        {format(item.period, "MMMM yyyy", { locale: idLocale })}
                                    </span>
                                </div>
                                <h3 className="font-bold text-lg text-slate-800">
                                    Rp {item.netSalary.toLocaleString("id-ID")}
                                </h3>
                                <p className="text-[10px] text-slate-400 truncate max-w-[150px]">
                                    {item.spkTitle}
                                </p>
                            </div>
                            <div className="text-right">
                                <Badge className="bg-green-100 text-green-700 hover:bg-green-200 border-none mb-2 block w-fit ml-auto">
                                    Lunas
                                </Badge>
                                <ChevronRight className="h-5 w-5 text-slate-300 ml-auto" />
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>
        )}

        <SalaryDetailDialog 
            open={isOpen} 
            onOpenChange={setIsOpen} 
            data={selectedSlip} 
        />
    </div>
  );
}