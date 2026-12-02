// LOKASI FILE: src/app/(dashboard)/workers/page.tsx
"use client";

import { useState, useMemo } from "react";
import { useWorkers } from "@/hooks/useWorkers";
import { useSPK } from "@/hooks/useSPK"; 
import { useQueryParams } from "@/hooks/use-query-params";

// Import Komponen Dialog
import { WorkerFormDialog } from "@/components/workers/worker-form-dialog";
import { WorkerImportDialog } from "@/components/workers/worker-import-dialog"; 
import { WorkerBulkEditDialog } from "@/components/workers/worker-bulk-edit-dialog"; 
import { WorkerExportDialog } from "@/components/workers/worker-export-dialog"; 
import { WorkerDetailDialog } from "@/components/workers/worker-detail-dialog"; 
import { WorkerStatusDialog } from "@/components/workers/worker-status-dialog"; 
import { WorkerCard } from "@/components/workers/worker-card"; 
// Import Filter Baru
import { WorkerFilterSheet, FilterState, DEFAULT_FILTERS } from "@/components/workers/worker-filter-sheet";

// UI Components
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox"; 
import { toast } from "sonner";
import { differenceInMonths } from "date-fns";

// Icons & Services
import { Trash2, Pencil, MapPin, Loader2, Search, RefreshCw, Filter, Briefcase, X, Download, ArrowUpDown, Eye, SlidersHorizontal } from "lucide-react"; 
import { Worker } from "@/types/worker";
import { workerService } from "@/services/workerService";

export default function WorkersPage() {
  // 1. Hooks Data
  const { workers, loading, addWorker, updateWorker, deleteWorker, refresh } = useWorkers();
  const { dataSPK } = useSPK(); 
  const { page, get, setFilter } = useQueryParams();
  
  // 2. State untuk Modal/Dialog
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null);
  
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [workerForDetail, setWorkerForDetail] = useState<Worker | null>(null);
  const [workerForStatus, setWorkerForStatus] = useState<Worker | null>(null);
  
  // Filter Sheet State
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState<FilterState>(DEFAULT_FILTERS);
  
  // 3. State untuk Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkEditDialogOpen, setIsBulkEditDialogOpen] = useState(false);
  const [isDeletingBatch, setIsDeletingBatch] = useState(false);

  // 4. State Filter Dasar & Sorting
  const searchQuery = get("q") || "";
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [spkFilter, setSpkFilter] = useState<string>("all"); 
  const [unitFilter, setUnitFilter] = useState<string>("all"); // State Filter Unit
  const [itemsPerPage, setItemsPerPage] = useState<string>("10"); 

  const [sortConfig, setSortConfig] = useState<{ key: keyof Worker; direction: "asc" | "desc" }>({
    key: "fullName",
    direction: "asc"
  });

  // --- DERIVED DATA: POSISI & UNIT UNIK ---
  const uniquePositions = useMemo(() => {
    return Array.from(new Set(workers.map(w => w.position).filter(Boolean))).sort();
  }, [workers]);

  // Unit yang muncul hanya yang relevan dengan SPK yang dipilih
  const uniqueUnits = useMemo(() => {
    let sourceWorkers = workers;
    
    // Jika SPK dipilih, filter workers dulu
    if (spkFilter !== "all" && spkFilter !== "unassigned") {
        sourceWorkers = workers.filter(w => w.currentSpkId === spkFilter);
    } else if (spkFilter === "unassigned") {
        sourceWorkers = workers.filter(w => !w.currentSpkId);
    }

    // Ambil unit unik dari workers yang sudah difilter
    return Array.from(new Set(sourceWorkers.map(w => w.unit).filter(Boolean))).sort();
  }, [workers, spkFilter]);

  // Handler Ganti SPK (Reset Unit)
  const handleSpkFilterChange = (val: string) => {
    setSpkFilter(val);
    setUnitFilter("all"); 
  };

  // --- LOGIKA FILTER UTAMA (Cascading + Advanced) ---
  const filteredWorkers = useMemo(() => {
    return workers.filter(worker => {
        // 1. Filter Dasar (Search, Status, SPK, Unit)
        const matchesSearch = 
            worker.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            worker.nik.includes(searchQuery) ||
            (worker.position && worker.position.toLowerCase().includes(searchQuery.toLowerCase()));

        const matchesStatus = statusFilter === "all" || worker.status === statusFilter;
        
        const matchesSpk = spkFilter === "all" ? true : spkFilter === "unassigned" ? !worker.currentSpkId : worker.currentSpkId === spkFilter;

        const matchesUnit = unitFilter === "all" ? true : unitFilter === "unassigned" ? !worker.unit : worker.unit === unitFilter;

        if (!matchesSearch || !matchesStatus || !matchesSpk || !matchesUnit) return false;

        // 2. Filter Lanjutan (Advanced)
        
        // Audit Data
        if (advancedFilters.missingPhoto && worker.photoUrl) return false;
        if (advancedFilters.missingBpjs && (worker.bpjsKesehatan || worker.bpjsKetenagakerjaan)) return false;
        if (advancedFilters.missingBank && worker.bankAccount) return false;
        if (advancedFilters.missingNik && worker.nik) return false;

        // Job Positions
        if (advancedFilters.jobPositions.length > 0 && !advancedFilters.jobPositions.includes(worker.position)) {
            return false;
        }

        // Tenure (Masa Kerja)
        if (advancedFilters.tenure !== "all") {
            const joinDate = worker.joinDate ? new Date(worker.joinDate) : new Date();
            const months = differenceInMonths(new Date(), joinDate);
            if (advancedFilters.tenure === "new_hired" && months >= 3) return false;
            if (advancedFilters.tenure === "senior" && months < 12) return false;
        }

        // Ukuran
        if (advancedFilters.shirtSize !== "all" && worker.shirtSize !== advancedFilters.shirtSize) return false;
        
        const shoeSize = Number(worker.shoeSize || 0);
        if (advancedFilters.shoeSizeMin && shoeSize < Number(advancedFilters.shoeSizeMin)) return false;
        if (advancedFilters.shoeSizeMax && shoeSize > Number(advancedFilters.shoeSizeMax)) return false;

        return true;
    });
  }, [workers, searchQuery, statusFilter, spkFilter, unitFilter, advancedFilters]);

  // Hitung Jumlah Filter Aktif untuk Badge UI
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (advancedFilters.missingPhoto) count++;
    if (advancedFilters.missingBpjs) count++;
    if (advancedFilters.missingBank) count++;
    if (advancedFilters.missingNik) count++;
    if (advancedFilters.jobPositions.length > 0) count++;
    if (advancedFilters.tenure !== "all") count++;
    if (advancedFilters.shirtSize !== "all") count++;
    if (advancedFilters.shoeSizeMin || advancedFilters.shoeSizeMax) count++;
    return count;
  }, [advancedFilters]);

  // --- LOGIKA SORTING ---
  const sortedWorkers = useMemo(() => {
    const sorted = [...filteredWorkers];
    sorted.sort((a, b) => {
      let aValue = a[sortConfig.key];
      let bValue = b[sortConfig.key];
      
      // Handle null safety
      aValue = aValue ?? "";
      bValue = bValue ?? "";
      
      if (typeof aValue === 'string') aValue = aValue.toLowerCase();
      if (typeof bValue === 'string') bValue = bValue.toLowerCase();
      
      if (aValue < bValue) return sortConfig.direction === "asc" ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [filteredWorkers, sortConfig]);

  // --- PAGINATION ---
  const limit = parseInt(itemsPerPage);
  const totalPages = Math.ceil(sortedWorkers.length / limit);
  const startIndex = (page - 1) * limit;
  const endIndex = startIndex + limit;
  const currentWorkers = sortedWorkers.slice(startIndex, endIndex);

  // --- HANDLERS ---
  const requestSort = (key: keyof Worker) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig.key === key && sortConfig.direction === "asc") direction = "desc";
    setSortConfig({ key, direction });
  };

  const handleSelectAll = () => {
    if (selectedIds.length === currentWorkers.length) setSelectedIds([]);
    else setSelectedIds(currentWorkers.map(w => w.id));
  };

  const handleSelectOne = (id: string) => {
    if (selectedIds.includes(id)) setSelectedIds(prev => prev.filter(item => item !== id));
    else setSelectedIds(prev => [...prev, id]);
  };

  const handleBulkDelete = async () => {
    if (!confirm(`HAPUS PERMANEN ${selectedIds.length} data pekerja?`)) return;
    setIsDeletingBatch(true);
    try {
        await workerService.deleteWorkersBatch(selectedIds);
        toast.success("Data berhasil dihapus");
        setSelectedIds([]);
        refresh();
    } catch (e) { toast.error("Gagal menghapus data"); } 
    finally { setIsDeletingBatch(false); }
  };

  const handleEditClick = (worker: Worker) => {
    setSelectedWorker(worker);
    setIsEditDialogOpen(true);
  };

  const handleEditSave = async (data: any) => {
    if (selectedWorker) return await updateWorker(selectedWorker.id, data);
    return false;
  };

  const handleOpenDetail = (worker: Worker) => {
    setWorkerForDetail(worker);
    setIsDetailOpen(true);
  };

  const handleOpenStatus = (worker: Worker, e: React.MouseEvent) => {
    e.stopPropagation();
    setWorkerForStatus(worker);
    setIsStatusOpen(true);
  };

  const resetFilters = () => {
    setFilter("q", "");
    setStatusFilter("all");
    setSpkFilter("all");
    setUnitFilter("all");
    setAdvancedFilters(DEFAULT_FILTERS);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* HEADER PAGE */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Data Pekerja</h1>
          <p className="admin-page-subtitle">Kelola database tenaga kerja outsourcing, penempatan unit, dan riwayat karir.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tombol Export */}
          <WorkerExportDialog 
             trigger={
                <Button variant="outline" className="rounded-xl border-slate-200/80 text-slate-700 hover:bg-slate-50 font-semibold shadow-xs h-9">
                    <Download className="mr-2 h-4 w-4 text-slate-500" /> Export
                </Button>
             }
          />
          {/* Tombol Import */}
          <div className="hidden md:block">
             <WorkerImportDialog onSuccess={refresh} />
          </div>
          {/* Tombol Refresh */}
          <Button variant="outline" size="icon" onClick={() => refresh()} title="Refresh Data" className="rounded-xl border-slate-200/80 h-9 w-9 shadow-xs hover:bg-slate-50">
             <RefreshCw className={`h-4 w-4 text-slate-600 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </Button>
          {/* Tombol Tambah */}
          <WorkerFormDialog onSuccess={addWorker} />
        </div>
      </div>

      {/* --- SEMUA MODAL/DIALOG DI RENDER DI SINI --- */}
      <WorkerFormDialog 
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        workerToEdit={selectedWorker}
        onSuccess={handleEditSave}
      />

      <WorkerBulkEditDialog 
        open={isBulkEditDialogOpen}
        onOpenChange={setIsBulkEditDialogOpen}
        selectedIds={selectedIds}
        onSuccess={() => { refresh(); setSelectedIds([]); }}
      />

      <WorkerDetailDialog 
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        worker={workerForDetail}
      />

      <WorkerStatusDialog
        open={isStatusOpen}
        onOpenChange={setIsStatusOpen}
        worker={workerForStatus}
        onSuccess={refresh}
      />

      <WorkerFilterSheet 
        open={isFilterOpen} 
        onOpenChange={setIsFilterOpen}
        onApply={setAdvancedFilters}
        currentFilters={advancedFilters}
        availablePositions={uniquePositions}
      />

      {/* --- BULK ACTION FLOATING BAR --- */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-4 animate-in slide-in-from-bottom-10 fade-in duration-300 border border-slate-700 w-[90%] md:w-auto">
            <div className="flex items-center gap-2 border-r border-slate-700 pr-4">
                <span className="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                    {selectedIds.length}
                </span>
                <span className="text-sm font-medium">Terpilih</span>
            </div>
            
            <div className="flex items-center gap-2">
                <Button 
                    size="sm" variant="ghost" className="text-slate-300 hover:text-white hover:bg-slate-800"
                    onClick={() => setIsBulkEditDialogOpen(true)}
                >
                    <Pencil className="h-4 w-4 mr-2" /> Aksi Massal
                </Button>
                <Button 
                    size="sm" variant="ghost" className="text-red-400 hover:text-red-300 hover:bg-red-900/30"
                    onClick={handleBulkDelete}
                    disabled={isDeletingBatch}
                >
                    {isDeletingBatch ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />} 
                    Hapus
                </Button>
            </div>
            <button onClick={() => setSelectedIds([])} className="ml-auto md:ml-2 text-slate-500 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
      )}

      {/* --- FILTER SECTION --- */}
      <div className="admin-filter-bar w-full max-w-full min-w-0">
          <div className="flex flex-col lg:flex-row flex-wrap gap-3.5 justify-between min-w-0">
              {/* Search */}
              <div className="relative w-full lg:w-80 min-w-0">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input 
                  placeholder="Cari nama pekerja, NIK..." 
                  className="admin-search-box pl-9.5 text-xs sm:text-sm font-medium w-full" 
                  value={searchQuery} 
                  onChange={(e) => setFilter("q", e.target.value)} 
                />
              </div>
              
              {/* Filters Dropdown & Advanced Toggle */}
              <div className="flex flex-wrap gap-2 items-center w-full lg:w-auto min-w-0">
                  <Select value={spkFilter} onValueChange={handleSpkFilterChange}>
                      <SelectTrigger className="w-full sm:w-[170px] h-10 rounded-xl bg-slate-50/80 border-slate-200/80 text-xs font-semibold text-slate-700">
                          <Briefcase className="mr-2 h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <SelectValue placeholder="Lokasi SPK" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl shadow-lg border-slate-200">
                          <SelectItem value="all">Semua Lokasi</SelectItem>
                          <SelectItem value="unassigned" className="text-amber-600 font-medium">Belum Penempatan</SelectItem>
                          {dataSPK.map((spk) => <SelectItem key={spk.id} value={spk.id}>{spk.dinasName}</SelectItem>)}
                      </SelectContent>
                  </Select>

                  {/* Filter Unit Kerja */}
                  <Select value={unitFilter} onValueChange={setUnitFilter} disabled={uniqueUnits.length === 0}>
                      <SelectTrigger className="w-full sm:w-[160px] h-10 rounded-xl bg-slate-50/80 border-slate-200/80 text-xs font-semibold text-slate-700">
                          <MapPin className="mr-2 h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <SelectValue placeholder="Semua Unit" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl shadow-lg border-slate-200">
                          <SelectItem value="all">Semua Unit</SelectItem>
                          {spkFilter === 'all' && <SelectItem value="unassigned" className="text-amber-600 font-medium">Belum Ada Unit</SelectItem>}
                          {uniqueUnits.map((unit) => (
                              <SelectItem key={unit} value={unit}>{unit}</SelectItem>
                          ))}
                      </SelectContent>
                  </Select>
                  
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-full sm:w-[140px] h-10 rounded-xl bg-slate-50/80 border-slate-200/80 text-xs font-semibold text-slate-700">
                          <SelectValue placeholder="Status Pegawai" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl shadow-lg border-slate-200">
                          <SelectItem value="all">Semua Status</SelectItem>
                          <SelectItem value="active">Aktif</SelectItem>
                          <SelectItem value="inactive">Non-Aktif</SelectItem>
                          <SelectItem value="blacklisted">Blacklist</SelectItem>
                      </SelectContent>
                  </Select>

                  {/* Tombol Filter Lanjutan */}
                  <Button 
                    variant={activeFilterCount > 0 ? "secondary" : "outline"} 
                    size="sm" 
                    className={`h-10 px-3.5 rounded-xl font-semibold text-xs shadow-xs ${activeFilterCount > 0 ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-white text-slate-700 border-slate-200/80 hover:bg-slate-50'}`}
                    onClick={() => setIsFilterOpen(true)}
                  >
                      <SlidersHorizontal className="h-4 w-4 mr-2" />
                      Filter
                      {activeFilterCount > 0 && (
                        <Badge className="ml-2 bg-indigo-600 text-white h-5 w-5 p-0 flex items-center justify-center rounded-full text-[10px]">
                            {activeFilterCount}
                        </Badge>
                      )}
                  </Button>

                  {/* Reset Button */}
                  {(activeFilterCount > 0 || searchQuery || statusFilter !== 'all' || spkFilter !== 'all' || unitFilter !== 'all') && (
                      <Button variant="ghost" size="sm" onClick={resetFilters} className="h-10 px-3 rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50" title="Reset Semua">
                          <X className="h-4 w-4" />
                      </Button>
                  )}
              </div>
          </div>
      </div>

      {/* --- DATA DISPLAY SECTION --- */}
      <div>
          {loading ? (
            <div className="text-center py-20 text-slate-500 flex flex-col justify-center items-center gap-2">
                <Loader2 className="animate-spin h-8 w-8 text-indigo-500" /> <p>Mengambil data...</p>
            </div>
          ) : filteredWorkers.length === 0 ? (
            <div className="text-center py-20 text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">
              <Filter className="h-10 w-10 mx-auto mb-2 opacity-20" />
              <p>Tidak ada data yang cocok dengan kriteria filter.</p>
              <Button variant="link" onClick={resetFilters}>Reset Filter</Button>
            </div>
          ) : (
            <>
                {/* 1. TAMPILAN DESKTOP (TABLE) */}
                <div className="hidden md:block admin-table-container admin-table-zebra">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50 border-b border-slate-200">
                                <TableHead className="w-[45px]"><Checkbox checked={selectedIds.length > 0 && selectedIds.length === currentWorkers.length} onCheckedChange={handleSelectAll} /></TableHead>
                                <TableHead className="w-[50px] text-center font-bold">No</TableHead>
                                
                                {/* SORTABLE HEADERS */}
                                <TableHead className="cursor-pointer hover:bg-slate-100 transition-colors select-none font-bold" onClick={() => requestSort('fullName')}>
                                    <div className="flex items-center gap-2">Nama & NIK <ArrowUpDown className={`h-3 w-3 ${sortConfig.key === 'fullName' ? 'text-indigo-600' : 'text-slate-400'}`} /></div>
                                </TableHead>
                                <TableHead className="cursor-pointer hover:bg-slate-100 font-bold" onClick={() => requestSort('position')}>
                                    <div className="flex items-center gap-2">Posisi & Unit {sortConfig.key === 'position' && <ArrowUpDown className="h-3 w-3 text-indigo-600" />}</div>
                                </TableHead>
                                
                                <TableHead className="font-bold">Kontak</TableHead>
                                <TableHead className="font-bold">Ukuran</TableHead>
                                
                                <TableHead className="cursor-pointer hover:bg-slate-100 font-bold" onClick={() => requestSort('status')}>
                                    <div className="flex items-center gap-2">Status {sortConfig.key === 'status' && <ArrowUpDown className="h-3 w-3 text-indigo-600" />}</div>
                                </TableHead>
                                <TableHead className="text-right font-bold">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {currentWorkers.map((worker, index) => (
                            <TableRow key={worker.id} className={`transition-colors ${worker.status === 'inactive' ? 'bg-slate-50/60 opacity-70' : 'hover:bg-slate-50/70'}`}>
                                <TableCell><Checkbox checked={selectedIds.includes(worker.id)} onCheckedChange={() => handleSelectOne(worker.id)} /></TableCell>
                                <TableCell className="text-center text-xs text-slate-500 font-mono">{startIndex + index + 1}</TableCell>
                                <TableCell>
                                    <div 
                                        className="group cursor-pointer"
                                        onClick={() => handleOpenDetail(worker)}
                                    >
                                        <div className="font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">{worker.fullName}</div>
                                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">{worker.nik}</div>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className="text-sm font-semibold text-slate-700">{worker.position}</div>
                                    {worker.unit ? (
                                        <div className="text-xs text-indigo-600 font-medium flex items-center gap-1 mt-0.5"><MapPin className="h-3 w-3 shrink-0" /> {worker.unit}</div>
                                    ) : <span className="text-xs text-amber-600 font-medium italic">Belum ada unit</span>}
                                </TableCell>
                                <TableCell>
                                    <div className="text-xs font-mono text-slate-600">{worker.phone || "-"}</div>
                                </TableCell>
                                <TableCell>
                                    <div className="text-[11px] flex flex-wrap gap-1.5">
                                        <span className="px-2 py-0.5 bg-slate-100 rounded-md text-slate-700 font-medium border border-slate-200/50">Baju: <b>{worker.shirtSize || "-"}</b></span>
                                        <span className="px-2 py-0.5 bg-slate-100 rounded-md text-slate-700 font-medium border border-slate-200/50">Sepatu: <b>{worker.shoeSize || "-"}</b></span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className="cursor-pointer select-none" onClick={(e) => handleOpenStatus(worker, e)}>
                                        <span className={`status-pill text-[11px] ${
                                            worker.status === 'active' 
                                                ? 'status-pill-present' 
                                                : worker.status === 'blacklisted' 
                                                ? 'bg-rose-900 text-white border-rose-950 font-bold' 
                                                : 'status-pill-alpha'
                                        }`}>
                                            {worker.status === 'active' ? 'Aktif' : worker.status === 'blacklisted' ? 'Blacklist' : 'Non-Aktif'}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex justify-end gap-1">
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg" onClick={() => handleOpenDetail(worker)} title="Lihat Profil">
                                            <Eye className="h-4 w-4" />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg" onClick={() => handleEditClick(worker)} title="Edit">
                                            <Pencil className="h-4 w-4" />
                                        </Button>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg" onClick={() => deleteWorker(worker.id)} title="Hapus">
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                            ))}
                        </TableBody>
                        </Table>
                </div>

                {/* 2. TAMPILAN MOBILE (CARDS) */}
                <div className="md:hidden space-y-3.5">
                    <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs">
                        <Checkbox checked={selectedIds.length > 0 && selectedIds.length === currentWorkers.length} onCheckedChange={handleSelectAll} />
                        <span className="text-xs font-semibold text-slate-700">Pilih Semua ({currentWorkers.length})</span>
                    </div>
                    {currentWorkers.map((worker) => (
                        <div key={worker.id} className="relative" onClick={() => handleOpenDetail(worker)}>
                            <div className="absolute top-4 right-4 z-10" onClick={e => e.stopPropagation()}>
                                <Checkbox checked={selectedIds.includes(worker.id)} onCheckedChange={() => handleSelectOne(worker.id)} className="h-5 w-5 rounded-md border-2 data-[state=checked]:bg-indigo-600" />
                            </div>
                            <WorkerCard worker={worker} onEdit={handleEditClick} onDelete={deleteWorker} />
                        </div>
                    ))}
                </div>

                {/* 3. PAGINATION CONTROLS */}
                <div className="mt-5 admin-card p-3 flex flex-col sm:flex-row justify-between items-center gap-3">
                    <div className="flex items-center gap-2 pl-1">
                        <span className="text-xs font-medium text-slate-500">Baris per halaman:</span>
                        <Select value={itemsPerPage} onValueChange={(v) => { setItemsPerPage(v); setFilter("page", "1"); }}>
                            <SelectTrigger className="h-8.5 w-[75px] text-xs rounded-lg bg-slate-50 border-slate-200 font-semibold"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-xl shadow-lg border-slate-200">
                                <SelectItem value="10">10</SelectItem>
                                <SelectItem value="20">20</SelectItem>
                                <SelectItem value="50">50</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex-1 w-full sm:w-auto">
                        <PaginationControls totalPages={totalPages} totalData={sortedWorkers.length} />
                    </div>
                </div>
            </>
          )}
      </div>
    </div>
  );
}