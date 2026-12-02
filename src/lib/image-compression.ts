import imageCompression from 'browser-image-compression';

export type CompressionType = 'evidence' | 'document' | 'avatar';

export async function compressImage(file: File, type: CompressionType = 'evidence'): Promise<File> {
  
  // Konfigurasi Default (Untuk Bukti Lapangan/Selfie)
  // Target: Hemat kuota & storage maksimal
  let options = {
    maxSizeMB: 0.3, // Maks 300KB
    maxWidthOrHeight: 1280, // Naikkan sedikit ke 1280px (HD 720p level) agar tidak terlalu pecah
    useWebWorker: true,
    fileType: "image/jpeg",
    initialQuality: 0.8
  };

  // Konfigurasi Khusus Dokumen (Surat Dokter/Izin/Struk)
  // Target: Tulisan harus terbaca jelas
  if (type === 'document') {
      options.maxSizeMB = 0.5; // Maks 500KB (sedikit lebih besar demi detail)
      options.maxWidthOrHeight = 1920; // Full HD (1080p level)
      options.initialQuality = 0.9;
  }

  // Konfigurasi Avatar (Foto Profil)
  if (type === 'avatar') {
      options.maxSizeMB = 0.2;
      options.maxWidthOrHeight = 600;
  }

  try {
    // Jangan kompres jika bukan gambar
    if (!file.type.startsWith('image/')) {
      return file;
    }

    // Logika khusus untuk file yang sudah sangat kecil (< 200KB)
    // Tidak perlu dikompres ulang agar tidak buram
    if (file.size < 200 * 1024) {
        return file;
    }

    const compressedFile = await imageCompression(file, options);
    
    // Pastikan nama file tetap atau diberi suffix
    const newFile = new File([compressedFile], file.name, { 
        type: compressedFile.type,
        lastModified: Date.now()
    });

    console.log(`[${type}] Kompresi: ${(file.size / 1024).toFixed(2)} KB -> ${(newFile.size / 1024).toFixed(2)} KB`);
    return newFile;

  } catch (error) {
    console.error("Gagal mengompres gambar:", error);
    // Jika gagal (misal memori HP penuh), kembalikan file asli sebagai fail-safe
    return file;
  }
}