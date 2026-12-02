// LOKASI FILE: src/app/espj/page.tsx ATAU src/app/(dashboard)/espj/page.tsx

"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { spkService } from "@/services/spkService";
import { attendanceService } from "@/services/attendanceService";
import { workerService } from "@/services/workerService";
import { payrollService } from "@/services/payrollService"; 
import { settingsService, CompanyProfile } from "@/services/settingsService"; 
import { payrollArchiveService } from "@/services/payrollArchiveService";

import { SPK } from "@/types/spk";
import { PayrollRow } from "@/types/payroll";
import { ExportConfig, ReportType } from "@/components/espj/espj-export-dialog"; 

import { startOfMonth, endOfMonth, eachDayOfInterval, getDate, format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";
import { Loader2, Lock, Image as ImageIcon, AlertCircle, FileSpreadsheet, Archive } from "lucide-react"; 

import { Button } from "@/components/ui/button"; 
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

import { ESPJFilter } from "@/components/espj/espj-filter";
import { ESPJStats } from "@/components/espj/espj-stats";
import { ESPJTables } from "@/components/espj/espj-tables";
import { ESPJPrintManager } from "@/components/espj/espj-print-manager";
import { ESPJAutopilotPanel } from "@/components/espj/espj-autopilot-panel";
import { ESPJAdjustmentDialog } from "@/components/espj/espj-adjustment-dialog";
import { ESPJImportExcelDialog } from "@/components/espj/espj-import-excel-dialog";
import { ESPJArchiveTab } from "@/components/espj/espj-archive-tab";

import { exportToExcel } from "@/lib/excel-export"; 
import * as ReportGenerator from "@/components/espj/espj-report-generator";
import { generateDocumentationDOCX } from "@/lib/docx-export";
import { generateDocumentationZIP } from "@/lib/zip-export"; 

export default function ESPJPage() {
  const [loading, setLoading] = useState(false);
  const [spkList, setSpkList] = useState<SPK[]>([]);
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().getMonth().toString());
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
  const [selectedSpkId, setSelectedSpkId] = useState<string>("");
  const [selectedUnit, setSelectedUnit] = useState<string>("all");

  const [allWorkersInSpk, setAllWorkersInSpk] = useState<any[]>([]); 
  const [matrixData, setMatrixData] = useState<PayrollRow[]>([]); 
  const [daysInMonth, setDaysInMonth] = useState<Date[]>([]);
  const [currentSpk, setCurrentSpk] = useState<SPK | null>(null);
  const [rawLogs, setRawLogs] = useState<any[]>([]);
  const [summary, setSummary] = useState({ totalGaji: 0, totalPotongan: 0, totalNet: 0 });

  // STATE FINALISASI
  const [isFinalized, setIsFinalized] = useState(false);
  const [finalizedDate, setFinalizedDate] = useState<Date | null>(null);

  const [adjustDialogOpen, setAdjustDialogOpen] = useState(false);
  const [selectedWorkerForAdjust, setSelectedWorkerForAdjust] = useState<PayrollRow | null>(null);

  const [isPublishing, setIsPublishing] = useState(false);
  const [printStatus, setPrintStatus] = useState<{ isPrinting: boolean; progress: number; message: string }>({
    isPrinting: false, progress: 0, message: ""
  });
  
  const [excelImportDialogOpen, setExcelImportDialogOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Inisialisasi awal
  useEffect(() => {
    const init = async () => {
      const spks = await spkService.getSPK();
      setSpkList(spks.filter(s => s.status === 'active'));
      try {
        const settings = await settingsService.getSettings();
        setCompanyProfile(settings);
      } catch (e) {
        console.error("Gagal memuat pengaturan");
      }
    };
    init();
    return () => { if (abortControllerRef.current) abortControllerRef.current.abort(); };
  }, []);

  const availableUnits = useMemo(() => {
    if (allWorkersInSpk.length === 0) return [];
    const units = new Set(allWorkersInSpk.map(w => w.unit || "Tanpa Unit"));
    return Array.from(units).sort();
  }, [allWorkersInSpk]);

  const handleSpkChange = async (spkId: string) => {
    setSelectedSpkId(spkId);
    setSelectedUnit("all"); 
    const workers = await workerService.getWorkers(); 
    const targetWorkers = workers.filter(w => w.currentSpkId === spkId);
    setAllWorkersInSpk(targetWorkers);
  };

  const handleGenerate = async () => {
    if (!selectedSpkId) {
      toast.error("Mohon pilih Lokasi / SPK terlebih dahulu.");
      return;
    }
    setLoading(true);
    try {
      const year = parseInt(selectedYear);
      const month = parseInt(selectedMonth);
      const startDate = startOfMonth(new Date(year, month));
      const endDate = endOfMonth(new Date(year, month));
      const days = eachDayOfInterval({ start: startDate, end: endDate });
      setDaysInMonth(days);

      const spkDetail = await spkService.getSPKById(selectedSpkId);
      if (!spkDetail) throw "SPK tidak ditemukan";
      setCurrentSpk(spkDetail);

      // 1. CEK DATA FINALISASI
      const publishedData = await payrollService.getPublishedPayrollBySpkAndPeriod(selectedSpkId, startDate);

      if (publishedData && publishedData.length > 0) {
        setIsFinalized(true);
        setFinalizedDate(publishedData[0].generatedAt);
        
        const mappedHistory: PayrollRow[] = publishedData.map(pub => {
            const workerInfo = allWorkersInSpk.find(w => w.id === pub.workerId);
            return {
                id: pub.workerId,
                nik: workerInfo?.nik || "-",
                name: pub.workerName,
                position: workerInfo?.position || "-",
                unit: workerInfo?.assignedUnitName || workerInfo?.unit || "-",
                bankAccount: workerInfo?.bankAccount || "-",
                attendance: pub.attendanceSnapshot || {},
                totalHadir: pub.totalPresent,
                salarySource: pub.baseSalary,
                insentif: pub.insentif || 0,
                bpjsKes: pub.deductions?.bpjs ? Math.round(pub.deductions.bpjs / 3) : 0, 
                bpjsTk: pub.deductions?.bpjs ? Math.round((pub.deductions.bpjs / 3) * 2) : 0,
                totalPotonganWajib: pub.deductions?.bpjs || 0,
                adjustments: {
                    kasbon: pub.deductions?.kasbon || 0,
                    angsuran: pub.deductions?.angsuran || 0,
                    denda: 0, 
                    lainnya: pub.deductions?.others || 0,
                    keterangan: pub.deductions?.description || ""
                },
                totalPendapatan: pub.baseSalary + (pub.insentif || 0),
                totalPotonganVariabel: (pub.deductions?.kasbon || 0) + (pub.deductions?.angsuran || 0) + (pub.deductions?.others || 0),
                netSalary: pub.netSalary
            };
        });

        let finalMatrix = mappedHistory;
        if (selectedUnit !== "all") {
            finalMatrix = mappedHistory.filter(w => w.unit === selectedUnit);
        }

        finalMatrix.sort((a, b) => a.name.localeCompare(b.name));
        setMatrixData(finalMatrix);
        
        const grandTotal = finalMatrix.reduce((acc, curr) => acc + curr.netSalary, 0);
        setSummary({ totalGaji: 0, totalPotongan: 0, totalNet: grandTotal });
        toast.info("Menampilkan data yang sudah difinalisasi (Arsip).");

      } else {
        // MODE: DRAFT
        setIsFinalized(false);
        setFinalizedDate(null);

        const monthlyLogs = await attendanceService.getMonthlyReport(startDate, endDate, selectedSpkId);
        setRawLogs(monthlyLogs);

        let workersToProcess = allWorkersInSpk;
        if (selectedUnit !== "all") {
          workersToProcess = allWorkersInSpk.filter(w => (w.unit || "Tanpa Unit") === selectedUnit);
        }

        calculatePayroll(workersToProcess, monthlyLogs, spkDetail);
        toast.success(`Data berhasil dihitung untuk ${workersToProcess.length} personil.`);
      }
    } catch (error) {
      console.error(error);
      toast.error("Gagal memproses data.");
    } finally {
      setLoading(false);
    }
  };

  const calculatePayroll = (workers: any[], logs: any[], spk: SPK) => {
      let grandTotalNet = 0;
      
      const processed: PayrollRow[] = workers.map(worker => {
        const workerLogs = logs.filter(l => l.workerId === worker.id);
        const attendanceMap: Record<number, string> = {};
        
        let countHadir = 0;
        let countSakit = 0;
        let countIzin = 0;
        
        workerLogs.forEach(log => {
          if (!log.date) return;
          const day = getDate(log.date);
          
          if (log.status === 'present' && log.isValid !== false) {
             attendanceMap[day] = "H"; countHadir++;
          } else if (log.status === 'sick' && log.approvalStatus === 'approved') {
             attendanceMap[day] = "S"; countSakit++; 
          } else if (log.status === 'permission' && log.approvalStatus === 'approved') {
             attendanceMap[day] = "I"; countIzin++; 
          } else {
             attendanceMap[day] = "A";
          }
        });

        let baseSalary = 0;
        let positionReq = spk.requirements.find(r => r.id === worker.currentSpkRequirementId) || 
                          spk.requirements.find(r => r.title.toLowerCase().trim() === worker.position.toLowerCase().trim());
        if (positionReq) baseSalary = positionReq.salary;

        const netSalary = baseSalary; 
        grandTotalNet += netSalary;

        return {
          id: worker.id,
          nik: worker.nik,
          name: worker.fullName,
          position: worker.position,
          unit: worker.unit || "-",
          bankAccount: worker.bankAccount,
          attendance: attendanceMap,
          totalHadir: countHadir,
          salarySource: baseSalary,
          insentif: 0,
          bpjsKes: 0, 
          bpjsTk: 0,
          totalPotonganWajib: 0,
          adjustments: { kasbon: 0, denda: 0, angsuran: 0, lainnya: 0, keterangan: "" },
          totalPendapatan: baseSalary,
          totalPotonganVariabel: 0,
          netSalary: netSalary 
        };
      });

      processed.sort((a, b) => a.name.localeCompare(b.name));
      setMatrixData(processed);
      setSummary({ totalGaji: grandTotalNet, totalPotongan: 0, totalNet: grandTotalNet });
  };

  const handleAdjustmentClick = (worker: PayrollRow) => {
    setSelectedWorkerForAdjust(worker);
    setAdjustDialogOpen(true);
  };

  const handleSaveAdjustment = (workerId: string, adj: any) => {
    const updatedData = matrixData.map(row => {
        if (row.id === workerId) {
            const bpjsKes = adj.bpjsKes !== undefined ? adj.bpjsKes : row.bpjsKes;
            const bpjsTk = adj.bpjsTk !== undefined ? adj.bpjsTk : row.bpjsTk;
            const totalPendapatan = row.salarySource + row.insentif;
            const totalPotongan = (adj.kasbon || 0) + (adj.denda || 0) + (adj.angsuran || 0) + (adj.lainnya || 0) + bpjsKes + bpjsTk;
            const newNet = totalPendapatan - totalPotongan;
            return {
                ...row, bpjsKes, bpjsTk, adjustments: adj,
                totalPotonganVariabel: totalPotongan, netSalary: newNet
            };
        }
        return row;
    });
    setMatrixData(updatedData);
    const newTotalNet = updatedData.reduce((acc, curr) => acc + curr.netSalary, 0);
    setSummary({ ...summary, totalNet: newTotalNet });
  };

  const handleExcelDataImported = (importedData: any[], importMonth: string, importYear: string) => {
    if (importMonth !== selectedMonth || importYear !== selectedYear) {
        toast.error("Gagal: Periode import berbeda dari filter saat ini.");
        return;
    }

    let matchCount = 0;
    const updatedMatrix = matrixData.map(row => {
        const match = importedData.find(d => 
            (d.nik && String(d.nik).trim() === String(row.nik).trim()) || 
            (d.name && String(d.name).toLowerCase().trim() === String(row.name).toLowerCase().trim())
        );
        
        if (match) {
            matchCount++;
            const salarySource = match.salarySource > 0 ? match.salarySource : row.salarySource;
            const insentif = match.insentif > 0 ? match.insentif : row.insentif;
            const bpjsKes = match.bpjsKes > 0 ? match.bpjsKes : row.bpjsKes;
            const bpjsTk = match.bpjsTk > 0 ? match.bpjsTk : row.bpjsTk;
            const angsuran = match.angsuran !== undefined ? match.angsuran : row.adjustments.angsuran;
            
            const totalPendapatan = salarySource + insentif;
            const totalPotongan = angsuran + bpjsKes + bpjsTk;
            const newNet = match.netSalary > 0 ? match.netSalary : (totalPendapatan - totalPotongan);
            
            return {
                ...row, salarySource, insentif, bpjsKes, bpjsTk,
                adjustments: { ...row.adjustments, angsuran },
                totalPendapatan, totalPotonganVariabel: totalPotongan, netSalary: newNet
            };
        }
        return row;
    });
    
    if (matchCount > 0) {
        setMatrixData(updatedMatrix);
        setSummary({ ...summary, totalNet: updatedMatrix.reduce((acc, curr) => acc + curr.netSalary, 0) });
        toast.success(`Sinkronisasi Excel berhasil! ${matchCount} data diperbarui.`);
    } else {
        toast.error("Gagal sinkronisasi. Tidak ada NIK/Nama yang cocok.");
    }
  };

  const handlePublish = () => {
    if (!currentSpk || matrixData.length === 0) return;
    setPublishConfirmOpen(true);
  };

  const executePublish = async () => {
    if (!currentSpk || matrixData.length === 0) return;
    setIsPublishing(true);
    try {
        const periodDate = new Date(parseInt(selectedYear), parseInt(selectedMonth), 1);
        await payrollService.publishPayroll(currentSpk, periodDate, matrixData);
        setIsFinalized(true);
        setFinalizedDate(new Date());
        setPublishConfirmOpen(false);
        toast.success("Berhasil! Data telah difinalisasi dan slip gaji diterbitkan.");
    } catch (e) {
        toast.error("Gagal menerbitkan slip gaji.");
    } finally {
        setIsPublishing(false);
    }
  };

  const handleArchiveAndDownloadBlob = async (blob: Blob, reportType: ReportType, unitName: string, periodName: string) => {
      try {
          const fileName = `${reportType.toUpperCase()}_${unitName.replace(/\s/g, "_")}_${periodName.replace(/\s/g, "_")}.pdf`;
          
          setPrintStatus(prev => ({ ...prev, progress: 90, message: "Menyimpan ke server Arsip..." }));
          
          await payrollArchiveService.uploadGeneratedArchive(
              blob,
              fileName,
              currentSpk!.id,
              selectedUnit,
              unitName,
              parseInt(selectedMonth),
              parseInt(selectedYear),
              reportType
          );

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          URL.revokeObjectURL(url);

          toast.success("Dokumen berhasil diunduh dan disimpan ke Arsip!");
      } catch (error) {
          toast.error("Gagal menyimpan dokumen ke arsip.");
      }
  };

  const handleExportProcess = async (config: ExportConfig) => {
    if (matrixData.length === 0) return toast.error("Tidak ada data untuk dieksport");
    
    const profile = companyProfile || {
        companyName: "PERUMDA PAU PEDARINGAN KOTA SURAKARTA", companyAddress: "Jl. Kentingan No. 1, Jebres, Kota Surakarta, Jawa Tengah 57126", city: "Surakarta",
        directorName: "-", directorNIP: "-", financeName: "-"
    };

    const startDate = config.dateRange.start;
    startDate.setHours(0,0,0,0);
    const endDate = config.dateRange.end;
    endDate.setHours(23,59,59,999);

    const filteredDays = daysInMonth.filter(d => d.getTime() >= startDate.getTime() && d.getTime() <= endDate.getTime());
    const filteredLogs = rawLogs.filter(l => {
        const logDate = new Date(l.date);
        return logDate >= startDate && logDate <= endDate;
    });

    const tempMatrixData = matrixData.map(row => {
        const rowLogs = filteredLogs.filter(l => l.workerId === row.id && l.status === 'present');
        return { ...row, totalHadir: isFinalized ? row.totalHadir : rowLogs.length };
    });

    const periodName = `${format(startDate, 'dd MMM', {locale: idLocale})} - ${format(endDate, 'dd MMM yyyy', {locale: idLocale})}`;
    const unitName = selectedUnit === 'all' ? 'Semua Unit' : selectedUnit;
    const spkName = currentSpk?.dinasName || "SPK";

    const isArchive = (config.options as any).saveToArchive === true;
    if (isArchive && config.format !== 'pdf') {
        toast.error("Fitur arsip hanya didukung untuk format PDF.");
        return;
    }

    const reportOptions = { ...config.options, returnBlob: isArchive };

    abortControllerRef.current = new AbortController();
    setPrintStatus({ isPrinting: true, progress: 10, message: "Mempersiapkan dokumen..." });

    try {
        let generatedBlob: Blob | void | undefined;

        if (config.type === 'payroll') {
            if (config.format === 'excel') {
                exportToExcel.payroll(tempMatrixData, unitName, periodName);
                toast.success("Excel Gaji berhasil diunduh");
            } else {
                generatedBlob = await ReportGenerator.generatePayrollPDF(tempMatrixData, spkName, unitName, periodName, profile, reportOptions);
            }
        }
        else if (config.type === 'attendance') {
            if (config.format === 'excel') {
                let unitLogs = filteredLogs;
                if (selectedUnit !== 'all') {
                    const validIds = new Set(tempMatrixData.map(w => w.id));
                    unitLogs = filteredLogs.filter(log => validIds.has(log.workerId));
                }
                exportToExcel.attendance(tempMatrixData, unitLogs, filteredDays, unitName, periodName);
                toast.success("Excel Presensi berhasil diunduh");
            } else {
                generatedBlob = await ReportGenerator.generateAttendanceMatrixPDF(tempMatrixData, filteredDays, spkName, unitName, periodName, profile, reportOptions);
            }
        }
        else if (config.type === 'activity') {
            let unitLogs = filteredLogs;
            if (selectedUnit !== 'all') {
                 const validIds = new Set(tempMatrixData.map(w => w.id));
                 unitLogs = filteredLogs.filter(log => validIds.has(log.workerId));
            }
            if (unitLogs.length === 0) throw new Error("Tidak ada log aktivitas pada tanggal yang dipilih");

            if (config.format === 'excel') {
                exportToExcel.activities(unitLogs, unitName, periodName);
                toast.success("Excel Laporan berhasil diunduh");
            } else {
                generatedBlob = await ReportGenerator.generateActivityPDF(unitLogs, spkName, unitName, periodName, profile, reportOptions);
            }
        }
        else if (config.type === 'documentation') {
            if (config.format === 'docx') {
                await generateDocumentationDOCX(
                    tempMatrixData, filteredLogs, spkName, unitName, periodName, profile,
                    (p, m) => setPrintStatus(prev => ({ ...prev, progress: p, message: m }))
                );
                toast.success("Dokumen Word berhasil diunduh");
            } else if (config.format === 'zip') {
                // TAMBAHAN: Meneruskan opsi zip dari config ke fungsi
                const zipOpts = config.options.zipOptions || { includeCheckIn: true, includeActivity: true, includeCheckOut: true };
                
                if (!zipOpts.includeCheckIn && !zipOpts.includeActivity && !zipOpts.includeCheckOut) {
                    throw new Error("Pilih minimal satu jenis foto untuk diekspor ke ZIP.");
                }

                await generateDocumentationZIP(
                    tempMatrixData, filteredLogs, spkName, periodName,
                    zipOpts,
                    (p, m) => setPrintStatus(prev => ({ ...prev, progress: p, message: m }))
                );
                toast.success("File ZIP Arsip Foto berhasil diunduh");
            } else {
                generatedBlob = await ReportGenerator.generateDocumentationPDF(
                    tempMatrixData, filteredLogs, spkName, unitName, periodName, profile, reportOptions,
                    (p, m) => setPrintStatus(prev => ({ ...prev, progress: p, message: m })),
                    abortControllerRef.current.signal
                );
            }
        }
        else if (config.type === 'leave_report') {
            let unitLogs = filteredLogs;
            if (selectedUnit !== 'all') {
                 const validIds = new Set(tempMatrixData.map(w => w.id));
                 unitLogs = filteredLogs.filter(log => validIds.has(log.workerId));
            }
            generatedBlob = await ReportGenerator.generateLeaveReportPDF(
                unitLogs, spkName, unitName, periodName, profile, reportOptions,
                (p, m) => setPrintStatus(prev => ({ ...prev, progress: p, message: m })),
                abortControllerRef.current.signal
            );
        }

        if (isArchive && generatedBlob instanceof Blob) {
            await handleArchiveAndDownloadBlob(generatedBlob, config.type, unitName, periodName);
        } 
        else if (!isArchive && config.format === 'pdf' && config.type !== 'documentation' && config.type !== 'leave_report') {
            toast.success("PDF berhasil diunduh");
        }

    } catch (e: any) {
        if (e.message !== "Dibatalkan User") toast.error(e.message || "Gagal memproses laporan.");
    } finally {
        setPrintStatus({ isPrinting: false, progress: 0, message: "" });
        abortControllerRef.current = null;
    }
  };

  const handleCancelPrint = () => { if (abortControllerRef.current) abortControllerRef.current.abort(); };

  return (
    <div className="space-y-6 pb-20 relative">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">E-SPJ & Honorarium</h1>
          <p className="admin-page-subtitle">Rekapitulasi honorarium, potongan BPJS, perhitungan THP, dan arsip dokumen kegiatan.</p>
        </div>
      </div>

      <ESPJFilter 
        spkList={spkList} month={selectedMonth} year={selectedYear}
        spkId={selectedSpkId} unit={selectedUnit} availableUnits={availableUnits} loading={loading}
        onMonthChange={setSelectedMonth} onYearChange={setSelectedYear}
        onSpkChange={handleSpkChange} onUnitChange={setSelectedUnit} onGenerate={handleGenerate}
      />

      {matrixData.length > 0 && currentSpk && (
        <Tabs defaultValue="rekap" className="w-full mt-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4 mb-6">
                <TabsList className="admin-tabs-scrollable">
                    <TabsTrigger value="rekap" className="admin-tab-trigger">
                        <FileSpreadsheet className="w-4 h-4 mr-2 text-indigo-600" /> Data E-SPJ & Kalkulasi
                    </TabsTrigger>
                    <TabsTrigger value="arsip" className="admin-tab-trigger">
                        <Archive className="w-4 h-4 mr-2 text-indigo-600" /> Galeri Arsip
                    </TabsTrigger>
                </TabsList>

                <div className={`flex flex-wrap items-center gap-2 p-1.5 px-3.5 rounded-xl border shadow-xs ${isFinalized ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200'}`}>
                    {isFinalized ? (
                        <div className="flex items-center gap-2 font-semibold text-xs text-emerald-800">
                            <Lock className="h-3.5 w-3.5 text-emerald-600" /> Data Dikunci {finalizedDate && `(${format(finalizedDate, 'dd MMM')})`}
                        </div>
                    ) : (
                        <>
                            <Button variant="outline" size="sm" className="h-8 rounded-lg border-emerald-300 text-emerald-700 hover:bg-emerald-50 bg-white font-semibold text-xs" onClick={() => setExcelImportDialogOpen(true)}>
                                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> Import Excel
                            </Button>
                            <Button size="sm" onClick={handlePublish} disabled={isPublishing} className="h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-xs">
                                {isPublishing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Lock className="mr-1.5 h-3.5 w-3.5" />} Finalisasi
                            </Button>
                        </>
                    )}
                </div>
            </div>

            <TabsContent value="rekap" className="space-y-6">
                <ESPJStats spk={currentSpk} totalPersonil={matrixData.length} totalNet={summary.totalNet} />
                
                <ESPJTables 
                   data={matrixData} 
                   daysInMonth={daysInMonth} 
                   onAdjustClick={handleAdjustmentClick} 
                   isFinalized={isFinalized}
                />
                
                <div className="pt-8 border-t border-slate-200/80 mt-8">
                    <h3 className="admin-section-title text-base font-bold text-slate-800 mb-4">Export & Cetak Laporan Resmi</h3>
                    <ESPJPrintManager 
                       activeMonth={parseInt(selectedMonth)}
                       activeYear={parseInt(selectedYear)}
                       onExportProcess={handleExportProcess}
                    />
                </div>

                <ESPJAutopilotPanel
                   spk={currentSpk}
                   rows={matrixData}
                   month={parseInt(selectedMonth)}
                   year={parseInt(selectedYear)}
                   periodLabel={format(new Date(parseInt(selectedYear), parseInt(selectedMonth) - 1, 1), "MMMM yyyy", { locale: idLocale })}
                   profile={companyProfile}
                />
            </TabsContent>

            <TabsContent value="arsip" className="pt-4">
                <ESPJArchiveTab 
                    spkId={selectedSpkId} 
                    month={parseInt(selectedMonth)} 
                    year={parseInt(selectedYear)} 
                />
            </TabsContent>
        </Tabs>
      )}

      {printStatus.isPrinting && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <Card className="w-full max-w-md shadow-2xl border-blue-500 border-2">
                <CardContent className="pt-6 pb-6 text-center space-y-4">
                    <div className="mx-auto bg-blue-100 p-4 rounded-full w-fit animate-pulse">
                        <ImageIcon className="h-8 w-8 text-blue-600" />
                    </div>
                    <div>
                        <h3 className="font-bold text-lg text-slate-800">Sedang Memproses...</h3>
                        <p className="text-sm text-slate-500">{printStatus.message}</p>
                    </div>
                    <div className="space-y-1">
                        <Progress value={printStatus.progress} className="h-3" />
                        <div className="flex justify-between text-xs text-slate-400">
                            <span>0%</span>
                            <span>{printStatus.progress}%</span>
                            <span>100%</span>
                        </div>
                    </div>
                    <div className="pt-2">
                        <Button variant="destructive" size="sm" onClick={handleCancelPrint}>
                            Batalkan Proses
                        </Button>
                    </div>
                    <div className="bg-yellow-50 p-2 rounded text-xs text-yellow-700 flex items-start gap-2 text-left mt-2">
                         <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                         <p>Jangan tutup tab ini selama proses berlangsung.</p>
                    </div>
                </CardContent>
            </Card>
        </div>
      )}

      <ESPJAdjustmentDialog 
        open={adjustDialogOpen} onOpenChange={setAdjustDialogOpen}
        worker={selectedWorkerForAdjust} onSave={handleSaveAdjustment}
      />

      <ESPJImportExcelDialog 
          open={excelImportDialogOpen}
          onOpenChange={setExcelImportDialogOpen}
          onSuccess={handleExcelDataImported}
          activeMonth={selectedMonth}
          activeYear={selectedYear}
          exportData={matrixData}        
          spkId={selectedSpkId}          
          unit={selectedUnit}            
      />

      <Dialog open={publishConfirmOpen} onOpenChange={setPublishConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-indigo-900 flex items-center gap-2">
              <Lock className="h-5 w-5 text-indigo-600" /> Finalisasi & Rilis Slip Gaji
            </DialogTitle>
          </DialogHeader>
          <div className="py-3 space-y-3 text-sm text-slate-600">
            <p>Apakah Anda yakin ingin melakukan <strong>Finalisasi Periode</strong> ini untuk <strong>{currentSpk?.title}</strong>?</p>
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-xs space-y-1.5 text-amber-900">
              <p className="font-semibold flex items-center gap-1.5 text-amber-800">
                <AlertCircle className="h-4 w-4 text-amber-600" /> Informasi Penting:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-700">
                <li>Sistem akan mengunci snapshot kehadiran dan kalkulasi gaji {matrixData.length} personil.</li>
                <li>Slip gaji akan langsung diterbitkan dan dapat diakses oleh pekerja di portal presensi.</li>
                <li>Jika periode ini pernah difinalisasi sebelumnya, sistem akan memperbarui (overwrite) snapshot lama tanpa membuat slip ganda.</li>
              </ul>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPublishConfirmOpen(false)}>Batal</Button>
            <Button className="bg-indigo-600 hover:bg-indigo-700 text-white" onClick={executePublish} disabled={isPublishing}>
              {isPublishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Ya, Finalisasi Sekarang"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}