// Simple in-memory cache untuk menyimpan status "Viewed" foto
// Data akan hilang saat browser di-refresh (sesi berakhir), yang mana bagus untuk privasi & memori
const revealedCache = new Set<string>();

export const imageCache = {
  // Cek apakah url sudah pernah dilihat
  has: (src?: string | null) => {
    if (!src) return false;
    return revealedCache.has(src);
  },

  // Tandai url sebagai sudah dilihat
  add: (src?: string | null) => {
    if (src) revealedCache.add(src);
  },

  // Bersihkan cache (opsional, misal saat logout)
  clear: () => revealedCache.clear()
};