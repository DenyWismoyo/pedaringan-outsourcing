"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  Users, UserMinus, Trash2, MapPin, 
  Search, Filter, MoreHorizontal, AlertCircle, Briefcase,
  ChevronLeft, ChevronRight, Loader2, RefreshCw
} from "lucide-react";

import { SPK } from "@/types/spk";
import { Worker } from "@/types/worker";
import { spkService } from "@/services/spkService";
import { workerService } from "@/services/workerService";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { QueryDocumentSnapshot } from "firebase/firestore";

// STRICT LIMIT: Hanya 10 Worker per Halaman agar ringan
const LIMIT_PER_PAGE = 10;

interface Props {
  spk: SPK;
}

export function SPKTeamManager({ spk }: Props) {
  // State Data
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  
  // State Pagination Server-Side
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [pageHistory, setPageHistory] = useState<QueryDocumentSnapshot[]>([]); 
  const [currentPageIndex, setCurrentPageIndex] = useState(1);

  // State Filter
  const [unitFilter, setUnitFilter] = useState<string>("all");
  
  // State Selection
  const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>([]);
  const [isUnitDialogOpen, setIsUnitDialogOpen] = useState(false);
  const [batchTargetUnitId, setBatchTargetUnitId] = useState<string>("");
  const [isBatchLoading, setIsBatchLoading] = useState(false);

  // FETCH DATA DENGAN STRICT PAGINATION
  const fetchWorkers = useCallback(async (
    reset: boolean = false, 
    cursorDoc: QueryDocumentSnapshot | null = null
  ) => {
    setLoading(true);
    try {
      // Panggil Service yang sudah mendukung limit & cursor
      const result = await spkService.getWorkersBySPKPaginated(
        spk.id, 
        LIMIT_PER_PAGE, // KUNCI PENGHEMATAN: Limit Ketat
        cursorDoc,
        unitFilter
      );
      
      setWorkers(result.data);
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
      
      if (reset) {
        setPageHistory([]);
        setCurrentPageIndex(1);
      }
      
      setSelectedWorkerIds([]);

    } catch (error) {
      console.error(error);
      toast.error("Gagal memuat data tim");
    } finally {
      setLoading(false);
    }
  }, [spk.id, unitFilter]);

  // Initial Load
  useEffect(() => {
    fetchWorkers(true);
  }, [fetchWorkers]); 

  // Handlers Pagination
  const handleNextPage = () => {
    if (lastDoc) {
      setPageHistory(prev => [...prev, lastDoc]); 
      setCurrentPageIndex(prev => prev + 1);
      fetchWorkers(false, lastDoc);
    }
  };

  const handlePrevPage = () => {
    if (pageHistory.length > 0) {
      const newHistory = [...pageHistory];
      newHistory.pop(); 
      const prevDoc = newHistory.length > 0 ? newHistory[newHistory.length - 1] : null; 
      
      setPageHistory(newHistory);
      setCurrentPageIndex(prev => prev - 1);
      fetchWorkers(false, prevDoc || null); 
    }
  };

  const handleRefresh = () => {
    fetchWorkers(true);
  };

  // --- BATCH ACTIONS (Tetap Sama) ---
  const handleToggleSelect = (id: string) => {
    setSelectedWorkerIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedWorkerIds(workers.map(w => w.id));
    } else {
      setSelectedWorkerIds([]);
    }
  };

  const getPositionNameDisplay = (reqId?: string | null) => {
    const req = (spk.requirements || []).find(r => r.id === reqId);
    return req ? req.title : <span className="text-slate-400 italic">Unassigned</span>;
  };

  const handleBatchUpdateUnit = async () => {
    if (!batchTargetUnitId) {
        toast.error("Pilih unit tujuan");
        return;
    }
    const targetUnit = (spk.workUnits || []).find(u => u.unitId === batchTargetUnitId);
    const unitName = targetUnit ? targetUnit.name : null;

    try {
        setIsBatchLoading(true);
        await workerService.updateWorkersBatch(selectedWorkerIds, {
            assignedUnitId: targetUnit?.unitId,
            assignedUnitName: unitName,
            unit: unitName || ""
        });
        toast.success("Unit kerja diperbarui");
        setIsUnitDialogOpen(false);
        fetchWorkers(false, pageHistory.length > 0 ? pageHistory[pageHistory.length -1] : null); 
    } catch (e) {
        toast.error("Gagal update unit");
    } finally {
        setIsBatchLoading(false);
    }
  };

  const handleBatchRemove = async () => {
    if (!confirm(`Lepas penugasan ${selectedWorkerIds.length} personil?`)) return;
    try {
        setIsBatchLoading(true);
        await spkService.removeWorkersBatch(selectedWorkerIds);
        toast.success("Personil dilepas dari SPK");
        fetchWorkers(true); 
    } catch (e) {
        toast.error("Gagal melepas personil");
    } finally {
        setIsBatchLoading(false);
    }
  };

  const uniqueUnits = (spk.workUnits || []).map(u => ({ id: u.unitId, name: u.name }));

  return (
    <div className="space-y-6">
      
      {/* TOOLBAR */}
      <div className="flex flex-col md:flex-row justify-between gap-4 items-end md:items-center">
        <div className="flex flex-1 items-center gap-2 w-full md:w-auto">
            
            <Select value={unitFilter} onValueChange={setUnitFilter}>
                <SelectTrigger className="w-[200px] bg-white">
                    <div className="flex items-center gap-2 text-slate-600">
                        <Filter className="h-3 w-3" />
                        <SelectValue placeholder="Semua Unit" />
                    </div>
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Semua Unit</SelectItem>
                    {uniqueUnits.map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                    ))}
                </SelectContent>
            </Select>

            <Button variant="ghost" size="icon" onClick={handleRefresh} title="Refresh Data">
                <RefreshCw className={`h-4 w-4 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            </Button>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
            {selectedWorkerIds.length > 0 && (
                <>
                    <Button 
                        variant="outline" 
                        size="sm"
                        className="border-blue-200 bg-blue-50 text-blue-700"
                        onClick={() => setIsUnitDialogOpen(true)}
                    >
                        <MapPin className="mr-2 h-4 w-4" />
                        Atur Unit ({selectedWorkerIds.length})
                    </Button>
                    
                    <Button 
                        variant="destructive"
                        size="sm"
                        disabled={isBatchLoading}
                        onClick={handleBatchRemove}
                    >
                        <UserMinus className="mr-2 h-4 w-4" />
                        Lepas ({selectedWorkerIds.length})
                    </Button>
                </>
            )}
        </div>
      </div>

      {/* TABEL DATA */}
      <Card className="border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="rounded-md flex-1">
            <Table>
                <TableHeader className="bg-slate-50">
                    <TableRow>
                        <TableHead className="w-[50px]">
                            <Checkbox 
                                checked={selectedWorkerIds.length === workers.length && workers.length > 0}
                                onCheckedChange={handleSelectAll}
                            />
                        </TableHead>
                        <TableHead>Nama Personil</TableHead>
                        <TableHead>Jabatan</TableHead>
                        <TableHead>Unit Kerja</TableHead>
                        <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {loading ? (
                        <TableRow>
                            <TableCell colSpan={5} className="h-24 text-center">
                                <div className="flex justify-center items-center gap-2 text-slate-500">
                                    <Loader2 className="h-4 w-4 animate-spin" /> Memuat data...
                                </div>
                            </TableCell>
                        </TableRow>
                    ) : workers.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={5} className="text-center py-12 text-slate-500">
                                <div className="flex flex-col items-center gap-2">
                                    <Users className="h-10 w-10 opacity-20" />
                                    <p>Tidak ada data ditemukan.</p>
                                </div>
                            </TableCell>
                        </TableRow>
                    ) : (
                        workers.map((worker) => (
                            <TableRow key={worker.id} className="hover:bg-slate-50 transition-colors">
                                <TableCell>
                                    <Checkbox 
                                        checked={selectedWorkerIds.includes(worker.id)}
                                        onCheckedChange={() => handleToggleSelect(worker.id)}
                                    />
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-9 w-9 border border-slate-200">
                                            {/* OPTIMISASI: Avatar ini hanya akan diload 10 biji per halaman */}
                                            <AvatarImage src={worker.photoUrl} className="object-cover" />
                                            <AvatarFallback className="bg-slate-100 text-slate-600 font-bold text-xs">
                                                {(worker.fullName || "??").substring(0,2).toUpperCase()}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-medium text-slate-900 text-sm">{worker.fullName || "Tanpa Nama"}</p>
                                            <p className="text-xs text-slate-500 font-mono">{worker.nik || "-"}</p>
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-1.5">
                                        <Briefcase className="h-3 w-3 text-slate-400" />
                                        <span className="text-sm text-slate-700">
                                            {getPositionNameDisplay(worker.currentSpkRequirementId)}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    {worker.assignedUnitName ? (
                                        <div className="flex items-center gap-1.5 text-sm text-slate-700 bg-indigo-50 px-2 py-1 rounded w-fit border border-indigo-100">
                                            <MapPin className="h-3 w-3 text-indigo-500" />
                                            {worker.assignedUnitName}
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1.5 text-xs text-orange-600 bg-orange-50 px-2 py-1 rounded w-fit border border-orange-100">
                                            <AlertCircle className="h-3 w-3" />
                                            Belum ditentukan
                                        </div>
                                    )}
                                </TableCell>
                                <TableCell className="text-right">
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-8 w-8">
                                                <MoreHorizontal className="h-4 w-4 text-slate-500" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem onClick={() => {
                                                setSelectedWorkerIds([worker.id]);
                                                setIsUnitDialogOpen(true);
                                            }}>
                                                <MapPin className="mr-2 h-4 w-4" /> Pindah Unit
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>

        {/* PAGINATION CONTROLS */}
        <div className="border-t p-4 flex items-center justify-between bg-slate-50/50">
            <p className="text-xs text-slate-500">
                Halaman <b>{currentPageIndex}</b> &bull; Menampilkan {workers.length} data
            </p>
            <div className="flex items-center gap-2">
                <Button 
                    variant="outline" size="sm" 
                    onClick={handlePrevPage}
                    disabled={loading || currentPageIndex === 1}
                    className="h-8 w-8 p-0"
                >
                    <ChevronLeft className="h-4 w-4" />
                </Button>
                
                <span className="text-xs font-medium bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
                   {currentPageIndex}
                </span>

                <Button 
                    variant="outline" size="sm" 
                    onClick={handleNextPage}
                    disabled={loading || !hasMore}
                    className="h-8 w-8 p-0"
                >
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>
        </div>
      </Card>

      {/* DIALOG BATCH UNIT */}
      <Dialog open={isUnitDialogOpen} onOpenChange={setIsUnitDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
            <DialogHeader>
                <DialogTitle>Atur Unit Kerja</DialogTitle>
                <DialogDescription>
                    Pindahkan <b>{selectedWorkerIds.length} personil</b> terpilih.
                </DialogDescription>
            </DialogHeader>
            <div className="py-4">
                <Select onValueChange={setBatchTargetUnitId} value={batchTargetUnitId}>
                    <SelectTrigger>
                        <SelectValue placeholder="Pilih unit tujuan..." />
                    </SelectTrigger>
                    <SelectContent>
                        {uniqueUnits.length > 0 ? (
                            uniqueUnits.map(u => (
                                <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                            ))
                        ) : (
                            <div className="p-2 text-center text-xs text-slate-500">
                                Tidak ada unit terdaftar.
                            </div>
                        )}
                    </SelectContent>
                </Select>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsUnitDialogOpen(false)}>Batal</Button>
                <Button onClick={handleBatchUpdateUnit} className="bg-indigo-600 hover:bg-indigo-700">
                    {isBatchLoading ? <Loader2 className="animate-spin h-4 w-4" /> : "Simpan"}
                </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}