"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Calendar, MapPin, Phone, CreditCard, Briefcase, User, Clock, ShieldAlert, History } from "lucide-react";
import { Worker, WorkerHistory } from "@/types/worker";
import { workerService } from "@/services/workerService";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  worker: Worker | null;
}

export function WorkerDetailDialog({ open, onOpenChange, worker }: Props) {
  const [history, setHistory] = useState<WorkerHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    if (open && worker) {
        const fetchHistory = async () => {
            setLoadingHistory(true);
            try {
                const data = await workerService.getWorkerHistory(worker.id);
                setHistory(data);
            } catch (e) {
                console.error(e);
            } finally {
                setLoadingHistory(false);
            }
        };
        fetchHistory();
    }
  }, [open, worker]);

  if (!worker) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        
        {/* HEADER */}
        <div className="bg-slate-50 p-6 border-b flex items-start gap-4">
            <Avatar className="h-20 w-20 border-2 border-white shadow-sm">
                <AvatarImage src={worker.photoUrl} />
                <AvatarFallback className="bg-blue-600 text-white text-xl font-bold">
                    {worker.fullName.substring(0,2).toUpperCase()}
                </AvatarFallback>
            </Avatar>
            <div className="flex-1 space-y-1">
                <div className="flex justify-between items-start">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900">{worker.fullName}</h2>
                        <p className="text-slate-500 font-medium">{worker.position}</p>
                    </div>
                    <Badge className={`px-3 py-1 ${worker.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {worker.status.toUpperCase()}
                    </Badge>
                </div>
                <div className="flex items-center gap-4 text-sm text-slate-500 mt-2">
                    <span className="flex items-center gap-1"><CreditCard className="h-3 w-3" /> {worker.nik}</span>
                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {worker.unit || "Tanpa Unit"}</span>
                    {worker.joinDate && (
                         <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" /> Gabung: {format(new Date(worker.joinDate), "dd MMM yyyy", {locale: idLocale})}
                         </span>
                    )}
                </div>
            </div>
        </div>

        <Tabs defaultValue="profile" className="flex-1 flex flex-col overflow-hidden">
            <div className="px-6 border-b bg-white">
                <TabsList className="bg-transparent h-12 w-full justify-start gap-6 p-0">
                    <TabsTrigger value="profile" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none px-0 pb-3 h-full font-medium text-slate-500 data-[state=active]:text-blue-600">
                        Profil Lengkap
                    </TabsTrigger>
                    <TabsTrigger value="history" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-blue-600 rounded-none px-0 pb-3 h-full font-medium text-slate-500 data-[state=active]:text-blue-600">
                        Riwayat & Log
                    </TabsTrigger>
                </TabsList>
            </div>

            <TabsContent value="profile" className="flex-1 overflow-y-auto p-6 bg-slate-50/30">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Data Pribadi */}
                    <div className="space-y-4">
                        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b pb-2">
                            <User className="h-4 w-4" /> Data Pribadi
                        </h3>
                        <div className="grid grid-cols-2 gap-y-4 text-sm">
                            <div>
                                <p className="text-slate-500 text-xs">Alamat Domisili</p>
                                <p className="font-medium">{worker.address}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 text-xs">No. Telepon</p>
                                <p className="font-medium">{worker.phone}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 text-xs">Ukuran Baju / Sepatu</p>
                                <p className="font-medium">{worker.shirtSize || "-"} / {worker.shoeSize || "-"}</p>
                            </div>
                            <div>
                                <p className="text-slate-500 text-xs">Keahlian (Skills)</p>
                                <p className="font-medium">{worker.skills?.join(", ") || "-"}</p>
                            </div>
                        </div>
                    </div>

                    {/* Administrasi */}
                    <div className="space-y-4">
                        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b pb-2">
                            <Briefcase className="h-4 w-4" /> Administrasi & Bank
                        </h3>
                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                                <span className="text-slate-500">Bank & Rekening</span>
                                <span className="font-medium">{worker.bankAccount || "-"}</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                                <span className="text-slate-500">BPJS Kesehatan</span>
                                <span className="font-medium">{worker.bpjsKesehatan || "-"}</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                                <span className="text-slate-500">BPJS Ketenagakerjaan</span>
                                <span className="font-medium">{worker.bpjsKetenagakerjaan || "-"}</span>
                            </div>
                        </div>
                    </div>

                    {/* Kontak Darurat */}
                    <div className="space-y-4 md:col-span-2">
                        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b pb-2">
                            <ShieldAlert className="h-4 w-4" /> Kontak Darurat
                        </h3>
                        <div className="bg-red-50 p-3 rounded-lg border border-red-100 flex items-center gap-4 text-sm">
                            <div>
                                <p className="text-xs text-red-500 uppercase font-bold">Nama Kerabat</p>
                                <p className="font-medium text-red-900">{worker.emergencyContact?.name || "-"}</p>
                            </div>
                            <div>
                                <p className="text-xs text-red-500 uppercase font-bold">Hubungan</p>
                                <p className="font-medium text-red-900">{worker.emergencyContact?.relationship || "-"}</p>
                            </div>
                            <div>
                                <p className="text-xs text-red-500 uppercase font-bold">Telepon</p>
                                <p className="font-medium text-red-900">{worker.emergencyContact?.phone || "-"}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </TabsContent>

            <TabsContent value="history" className="flex-1 overflow-hidden flex flex-col">
                <ScrollArea className="flex-1 p-6">
                    {loadingHistory ? (
                        <div className="flex justify-center py-10"><Loader2 className="animate-spin text-slate-400" /></div>
                    ) : history.length === 0 ? (
                        <div className="text-center py-10 text-slate-400 italic">Belum ada riwayat tercatat.</div>
                    ) : (
                        <div className="relative border-l-2 border-slate-200 ml-3 space-y-8 pb-10">
                            {history.map((log) => (
                                <div key={log.id} className="relative pl-8">
                                    <div className={`absolute -left-[9px] top-0 h-4 w-4 rounded-full border-2 border-white shadow-sm ${
                                        log.action === 'status_change' || log.action === 'termination' ? 'bg-orange-500' :
                                        log.action === 'created' ? 'bg-green-500' : 'bg-blue-500'
                                    }`}></div>
                                    <div className="space-y-1">
                                        <p className="text-xs text-slate-500 flex items-center gap-2">
                                            <Clock className="h-3 w-3" />
                                            {format(new Date(log.date), "dd MMM yyyy, HH:mm", {locale: idLocale})}
                                        </p>
                                        <p className="text-sm font-bold text-slate-800">{log.title}</p>
                                        <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                                            {log.description}
                                        </p>
                                        <p className="text-[10px] text-slate-400">Oleh: {log.performedBy}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </ScrollArea>
            </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}