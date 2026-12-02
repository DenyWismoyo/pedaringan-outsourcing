"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  collection, query, where, orderBy, getDocs, limit, startAfter, getDoc, doc, QueryDocumentSnapshot 
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Worker } from "@/types/worker";
import { SPK } from "@/types/spk"; 
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2, AlertTriangle, MessageCircle, Filter, ChevronDown, UserX, LayoutGrid, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { attendanceService } from "@/services/attendanceService";

interface Props {
  // Opsional: bisa pass spkId dari luar, atau pilih sendiri di dalam
}

const DISPLAY_LIMIT = 20; // Jumlah kartu yang ingin ditampilkan per "halaman"
// OPTIMASI: Dinaikkan ke 100 agar mengurangi round-trip network jika banyak karyawan sudah hadir
const FETCH_BATCH_SIZE = 100; 

export function AttendanceMissingMonitor({ }: Props) {
  const [spkList, setSpkList] = useState<SPK[]>([]);
  const [selectedSpkId, setSelectedSpkId] = useState<string>("");
  const [selectedUnit, setSelectedUnit] = useState<string>("all");
  
  const [missingWorkers, setMissingWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMoreWorkersInDb, setHasMoreWorkersInDb] = useState(true);
  
  // Cache ID pekerja yang sudah absen hari ini
  const [presentWorkerIds, setPresentWorkerIds] = useState<Set<string>>(new Set());
  const [isPresentIdsLoaded, setIsPresentIdsLoaded] = useState(false);

  // 1. Load SPK List
  useEffect(() => {
    const loadSpk = async () => {
        const q = query(collection(db, "spk"), orderBy("createdAt", "desc"));
        const snap = await getDocs(q);
        setSpkList(snap.docs.map(d => ({ id: d.id, ...d.data() } as SPK)));
    };
    loadSpk();
  }, []);

  // 2. Saat SPK Berubah: Reset & Ambil Daftar Hadir
  useEffect(() => {
    if (!selectedSpkId) return;

    const initMonitor = async () => {
        setLoading(true);
        setMissingWorkers([]);
        setLastDoc(null);
        setHasMoreWorkersInDb(true);
        setIsPresentIdsLoaded(false);

        // Ambil SEMUA ID yang hadir hari ini untuk SPK ini
        // Ini efisien karena hanya mengambil ID, bukan seluruh data log yang berat
        const presentIds = await attendanceService.getPresentWorkerIds(selectedSpkId, new Date());
        setPresentWorkerIds(presentIds);
        setIsPresentIdsLoaded(true); // Trigger fetch workers selanjutnya
    };

    initMonitor();
  }, [selectedSpkId]);

  // 3. Fungsi Inti: Fetch Workers secara Rekursif sampai kuota tampilan terpenuhi
  const fetchNextBatchOfMissing = useCallback(async (isInitialLoad: boolean = false) => {
    if (!selectedSpkId) return;
    
    // Tentukan loading state mana yang aktif
    if (isInitialLoad) setLoading(true);
    else setIsLoadingMore(true);

    try {
        let accumulatedMissing: Worker[] = [];
        let currentLastDoc = isInitialLoad ? null : lastDoc;
        let dbHasMore = true;
        
        // LOOP: Terus ambil batch dari DB sampai kita punya cukup data 'missing' untuk ditampilkan
        // atau sampai data di DB habis.
        while (accumulatedMissing.length < DISPLAY_LIMIT && dbHasMore) {
            
            // Query Worker Batch
            const constraints: any[] = [
                where("currentSpkId", "==", selectedSpkId),
                orderBy("fullName", "asc"),
                limit(FETCH_BATCH_SIZE) // Ambil 100 sekaligus
            ];
            
            if (selectedUnit !== "all") {
                constraints.push(where("unit", "==", selectedUnit));
            }
            
            if (currentLastDoc) {
                constraints.push(startAfter(currentLastDoc));
            }

            const q = query(collection(db, "workers"), ...constraints);
            const snapshot = await getDocs(q);
            
            if (snapshot.empty) {
                dbHasMore = false;
                break;
            }

            // Update kursor untuk batch berikutnya
            currentLastDoc = snapshot.docs[snapshot.docs.length - 1];

            // Filter: Hanya ambil yang BELUM ada di presentWorkerIds
            const fetchedWorkers = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Worker));
            const missingChunk = fetchedWorkers.filter(w => !presentWorkerIds.has(w.id));
            
            accumulatedMissing = [...accumulatedMissing, ...missingChunk];
        }

        // Update State Akhir
        setLastDoc(currentLastDoc);
        setHasMoreWorkersInDb(dbHasMore);
        
        if (isInitialLoad) {
            setMissingWorkers(accumulatedMissing);
        } else {
            setMissingWorkers(prev => [...prev, ...accumulatedMissing]);
        }

    } catch (error) {
        console.error("Error fetching missing:", error);
        toast.error("Gagal memuat data pekerja");
    } finally {
        setLoading(false);
        setIsLoadingMore(false);
    }
  }, [selectedSpkId, selectedUnit, lastDoc, presentWorkerIds]);

  // Trigger fetch workers pertama kali setelah list hadir siap
  useEffect(() => {
    if (isPresentIdsLoaded) {
        fetchNextBatchOfMissing(true);
    }
  }, [isPresentIdsLoaded, selectedUnit]); // Refetch jika Unit berubah

  const handleWhatsAppReminder = (worker: Worker) => {
      // Perbaikan: Menggunakan field 'phone' sesuai types/worker.ts
      if (!worker.phone) { toast.error("No HP tidak tersedia"); return; }
      
      // Format nomor HP (ganti 08 ke 628)
      let phone = worker.phone.replace(/\D/g, '');
      if (phone.startsWith('0')) {
        phone = '62' + phone.substring(1);
      }

      // Format NIK untuk display
      const nikDisplay = worker.nik ? `*${worker.nik}*` : "(Hubungi Admin)";

      // Template Pesan WA
      const message = `Halo *${worker.fullName}*,%0AIni pengingat dari Manajemen Pedaringan Kota Surakarta untuk melakukan *Presensi Harian*.%0A%0A*Langkah Mudah:*%0A1. Buka: https://pedaringan-outsourcing.web.app/presensi%0A2. Login NIK: ${nikDisplay}%0A3. Klik Masuk%0A%0AMohon segera Check-in & Laporan.%0ATerima kasih.`;
      
      const url = `https://wa.me/${phone}?text=${message}`;
      window.open(url, '_blank');
  };

  return (
    <div className="space-y-6">
        {/* CONTROLS */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
                {/* PILIH SPK */}
                <div className="w-full md:w-[300px]">
                     <Select value={selectedSpkId} onValueChange={setSelectedSpkId}>
                        <SelectTrigger className="bg-white border-blue-200">
                            <Filter className="mr-2 h-4 w-4 text-blue-600" />
                            <SelectValue placeholder="Pilih Lokasi Proyek (SPK)" />
                        </SelectTrigger>
                        <SelectContent>
                            {spkList.map(spk => <SelectItem key={spk.id} value={spk.id}>{spk.dinasName}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                
                {/* PILIH UNIT (Muncul jika SPK dipilih) */}
                {selectedSpkId && (
                     <div className="w-full md:w-[200px]">
                        <Select value={selectedUnit} onValueChange={setSelectedUnit}>
                            <SelectTrigger className="bg-slate-50 border-slate-200">
                                <SelectValue placeholder="Semua Unit" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Unit</SelectItem>
                                {spkList.find(s => s.id === selectedSpkId)?.workUnits?.map((u: any) => (
                                    <SelectItem key={u.unitId} value={u.name}>{u.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
            </div>

            {selectedSpkId && (
                <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 px-3 py-1.5 rounded-full border border-red-100">
                    <UserX className="h-4 w-4" />
                    <span className="font-bold">{missingWorkers.length}</span> Terpantau Belum Absen
                </div>
            )}
        </div>

        {/* CONTENT */}
        {!selectedSpkId ? (
             <div className="text-center py-20 bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl">
                <LayoutGrid className="h-10 w-10 mx-auto mb-2 text-slate-300" />
                <h3 className="text-lg font-semibold text-slate-600">Pilih Lokasi Proyek</h3>
                <p className="text-slate-400 text-sm">Silakan pilih SPK untuk memantau personil yang belum absen.</p>
            </div>
        ) : (
            <>
                {loading ? (
                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[1,2,3,4,5,6,7,8].map(i => <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />)}
                    </div>
                ) : missingWorkers.length === 0 ? (
                    <div className="text-center py-20 bg-green-50 border-2 border-dashed border-green-200 rounded-xl">
                        <div className="bg-white p-4 rounded-full shadow-sm inline-block mb-3">
                            <CheckCircle2 className="h-8 w-8 text-green-600" />
                        </div>
                        <h3 className="text-lg font-bold text-green-800">Luar Biasa!</h3>
                        <p className="text-green-600 text-sm">Semua personil di unit ini sudah melakukan presensi hari ini.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-in fade-in">
                        {missingWorkers.map(worker => (
                            <Card key={worker.id} className="border-l-4 border-l-red-400 bg-white hover:shadow-md transition-shadow">
                                <CardContent className="p-4 flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3 overflow-hidden">
                                        <Avatar className="h-10 w-10 border border-slate-200 bg-slate-50">
                                            <AvatarImage src={worker.photoUrl} className="object-cover" />
                                            <AvatarFallback className="text-xs font-bold text-slate-400">
                                                {worker.fullName.substring(0,2).toUpperCase()}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="font-bold text-slate-800 truncate text-sm" title={worker.fullName}>
                                                {worker.fullName}
                                            </p>
                                            <p className="text-xs text-slate-500 truncate">{worker.unit || "Umum"}</p>
                                            <p className="text-[10px] text-red-500 font-medium flex items-center gap-1 mt-1">
                                                <AlertTriangle className="h-3 w-3" /> Belum Presensi
                                            </p>
                                        </div>
                                    </div>
                                    <Button 
                                        size="icon" 
                                        variant="outline" 
                                        className="h-8 w-8 text-green-600 hover:bg-green-50 border-green-200 shrink-0"
                                        onClick={() => handleWhatsAppReminder(worker)}
                                        title="Ingatkan via WhatsApp"
                                    >
                                        <MessageCircle className="h-4 w-4" />
                                    </Button>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}

                {/* LOAD MORE BUTTON */}
                {!loading && hasMoreWorkersInDb && (
                    <div className="flex justify-center pt-6 pb-10">
                        <Button 
                            variant="outline" 
                            onClick={() => fetchNextBatchOfMissing(false)} 
                            disabled={isLoadingMore}
                            className="w-full md:w-auto min-w-[200px] border-slate-300 text-slate-600"
                        >
                            {isLoadingMore ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ChevronDown className="mr-2 h-4 w-4" />}
                            {isLoadingMore ? "Memuat data..." : "Muat Lebih Banyak Personil"}
                        </Button>
                    </div>
                )}
            </>
        )}
    </div>
  );
}