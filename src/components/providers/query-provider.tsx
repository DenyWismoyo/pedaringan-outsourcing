'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

export default function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        // Data dianggap fresh selama 1 menit
        staleTime: 60 * 1000, 
        
        // PENTING UNTUK MEMORI: 
        // Hapus cache yang tidak terpakai setelah 5 menit (Default 5 menit, tapi pastikan diset).
        // Jangan set ini terlalu lama (misal 30 menit) jika server memory terbatas.
        gcTime: 1000 * 60 * 5, 
        
        // Matikan refetch otomatis yang agresif untuk menghemat request
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  }));

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}