import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { PayrollRow } from '@/types/payroll';

// Helper untuk fetch gambar menjadi Blob (Aman dari CORS jika Firebase di-setting benar)
const fetchImageAsBlob = async (url: string): Promise<Blob | null> => {
  try {
    const response = await fetch(url, { mode: 'cors', cache: 'no-cache' });
    if (!response.ok) throw new Error('Network response was not ok');
    return await response.blob();
  } catch (error) {
    console.warn('Gagal memuat gambar:', url);
    return null;
  }
};

// TAMBAHAN: Interface untuk opsi ekspor ZIP
export interface ZipExportOptions {
  includeCheckIn: boolean;
  includeActivity: boolean;
  includeCheckOut: boolean;
}

export const generateDocumentationZIP = async (
  workers: PayrollRow[],
  logs: any[],
  spkName: string,
  periodStr: string,
  options: ZipExportOptions, // Parameter baru disisipkan disini
  onProgress: (progress: number, message: string) => void
) => {
  const zip = new JSZip();
  const rootFolder = zip.folder(`Dokumentasi_${spkName.replace(/\s/g, '_')}_${periodStr.replace(/\s/g, '_')}`);
  
  if (!rootFolder) throw new Error("Gagal membuat struktur ZIP awal");

  let totalImagesToProcess = 0;
  let processedImages = 0;

  // 1. Menghitung total gambar untuk persentase progress yang akurat (Berdasarkan opsi)
  const processableWorkers = workers.filter(w => {
    const workerLogs = logs.filter(l => l.workerId === w.id && l.status === 'present');
    totalImagesToProcess += workerLogs.reduce((acc, log) => {
        let count = 0;
        // Hanya hitung foto yang opsinya dicentang
        if (options.includeCheckIn && log.checkInPhotoUrl) count++;
        if (options.includeActivity && log.activityPhotoUrl) count++;
        if (options.includeCheckOut && log.checkOutPhotoUrl) count++;
        return acc + count;
    }, 0);
    return workerLogs.length > 0;
  });

  if (totalImagesToProcess === 0) {
      throw new Error("Tidak ada foto yang tersedia untuk diexport sesuai filter yang Anda pilih.");
  }

  // 2. Looping per Pekerja dan Membuat Struktur Folder
  for (let i = 0; i < processableWorkers.length; i++) {
    const worker = processableWorkers[i];
    const workerLogs = logs.filter(l => l.workerId === worker.id && l.status === 'present');
    
    // Penamaan Folder: /Nama Unit/Nama Pekerja - NIK/
    const unitFolderName = worker.unit || 'Tanpa Unit';
    const workerFolderName = `${worker.name} (${worker.nik || 'NONIK'})`;
    
    const workerFolder = rootFolder.folder(unitFolderName)?.folder(workerFolderName);
    if (!workerFolder) continue;

    onProgress(
        Math.round((processedImages / totalImagesToProcess) * 100), 
        `Mengunduh foto: ${worker.name}...`
    );

    // 3. Looping Log per hari untuk pekerja tersebut
    for (const log of workerLogs) {
      const logDate = format(new Date(log.date), 'dd-MMM-yyyy', { locale: idLocale });

      // Cek dan download foto Check-In (Jika opsi dicentang)
      if (options.includeCheckIn && log.checkInPhotoUrl) {
        const blob = await fetchImageAsBlob(log.checkInPhotoUrl);
        if (blob) workerFolder.file(`${logDate}_1_Masuk.jpg`, blob);
        processedImages++;
      }

      // Cek dan download foto Aktivitas (Jika opsi dicentang)
      if (options.includeActivity && log.activityPhotoUrl) {
        const blob = await fetchImageAsBlob(log.activityPhotoUrl);
        if (blob) workerFolder.file(`${logDate}_2_Aktivitas.jpg`, blob);
        processedImages++;
      }

      // Cek dan download foto Check-Out (Jika opsi dicentang)
      if (options.includeCheckOut && log.checkOutPhotoUrl) {
        const blob = await fetchImageAsBlob(log.checkOutPhotoUrl);
        if (blob) workerFolder.file(`${logDate}_3_Pulang.jpg`, blob);
        processedImages++;
      }
      
      // Update progress per gambar
      onProgress(
        Math.round((processedImages / totalImagesToProcess) * 100), 
        `Menyusun ZIP: ${worker.name}...`
      );
    }
  }

  // 4. Proses kompresi menjadi file ZIP utuh
  onProgress(99, "Mengompresi file menjadi ZIP (Ini mungkin memakan waktu)...");
  
  const zipBlob = await zip.generateAsync({ 
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: {
          level: 6 // Level kompresi menengah agar tidak terlalu berat di browser
      }
  });

  // 5. Trigger Download ke User
  saveAs(zipBlob, `Dokumentasi_Foto_${spkName.replace(/\s/g, '_')}_${periodStr.replace(/\s/g, '_')}.zip`);
  
  onProgress(100, "Selesai!");
};