import type { NextConfig } from "next";
// @ts-ignore
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  
  // SOLUSI MENU MACET: Matikan cache navigasi frontend
  // Ini membiarkan browser menangani navigasi secara alami di mode Static
  cacheOnFrontEndNav: false, 
  aggressiveFrontEndNavCaching: false,
  
  reloadOnOnline: false,
  
  workboxOptions: {
    disableDevLogs: true,
    cleanupOutdatedCaches: true,
    skipWaiting: true, 
    clientsClaim: true,
    
    runtimeCaching: [
      // 1. Assets Statis (JS/CSS)
      {
        urlPattern: /^https?.*\.(?:js|css|json)$/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'static-assets',
          expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
        },
      },
      // 2. Gambar
      {
        urlPattern: /^https?.*\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'media-assets',
          expiration: { maxEntries: 100, maxAgeSeconds: 30 * 24 * 60 * 60 },
        },
      },
      // 3. Google Fonts
      {
        urlPattern: /^https:\/\/fonts\.(?:gstatic|googleapis)\.com\/.*/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'google-fonts',
          expiration: { maxEntries: 4, maxAgeSeconds: 365 * 24 * 60 * 60 }
        },
      },
      // 4. Firebase Storage
      {
        urlPattern: /^https:\/\/firebasestorage\.googleapis\.com\/.*/i,
        handler: 'StaleWhileRevalidate',
        options: {
          cacheName: 'firebase-storage-images',
          expiration: { maxEntries: 100, maxAgeSeconds: 30 * 24 * 60 * 60 }
        },
      },
      
      // 5. KHUSUS ADMIN -> NETWORK ONLY (Wajib Online & Data Fresh)
      {
        urlPattern: ({ url }) => {
            return url.pathname.startsWith('/workers') || 
                   url.pathname.startsWith('/spk') ||
                   url.pathname.startsWith('/espj') ||
                   url.pathname.startsWith('/legal-documents') ||
                   url.pathname.startsWith('/settings') ||
                   url.pathname.startsWith('/monitoring') ||
                   url.pathname.startsWith('/client');
        },
        handler: 'NetworkOnly', 
        options: {
          networkTimeoutSeconds: 10,
        },
      },

      // 6. KHUSUS PEKERJA (PWA) -> StaleWhileRevalidate
      {
        urlPattern: ({ url }) => {
            return url.pathname.startsWith('/presensi');
        },
        handler: 'StaleWhileRevalidate',
        options: {
          cacheName: 'presensi-app-cache',
          expiration: { maxEntries: 50, maxAgeSeconds: 24 * 60 * 60 },
        },
      },

      // 7. API Firebase -> JANGAN CACHE
      {
        urlPattern: /^https:\/\/(firestore|identitytoolkit)\.googleapis\.com\/.*/i,
        handler: 'NetworkOnly', 
      },
      
      // 8. Fallback Terakhir
      {
        urlPattern: /^https?.*/,
        handler: 'NetworkFirst',
        options: {
          cacheName: 'others',
          expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
          networkTimeoutSeconds: 10
        },
      }
    ]
  },
});

const nextConfig: NextConfig = {
  // PENTING: Gunakan export agar hemat biaya (Static Hosting)
  // Folder 'out' akan dibuat otomatis saat build
  output: "export", 
  
  // Set false agar URL bersih (/workers bukan /workers/)
  trailingSlash: false, 
  
  images: {
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  experimental: {
    turbopackUseSystemTlsCerts: true,
  },
};

export default withPWA(nextConfig);