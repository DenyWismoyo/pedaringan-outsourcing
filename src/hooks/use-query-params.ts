"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

export function useQueryParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Helper untuk membuat Query String baru
  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      
      if (value === "" || value === null) {
        params.delete(name);
      } else {
        params.set(name, value);
      }
 
      return params.toString();
    },
    [searchParams]
  );

  // Fungsi untuk set URL param (misal: setQuery("page", "2"))
  const setQuery = (name: string, value: string | number) => {
    const queryString = createQueryString(name, String(value));
    router.push(pathname + "?" + queryString);
  };

  // Fungsi khusus untuk Pagination (reset ke page 1 jika filter berubah)
  const setFilter = (name: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    
    if (value) {
        params.set(name, value);
    } else {
        params.delete(name);
    }
    
    // Reset page ke 1 setiap kali filter (search) berubah
    params.set("page", "1");
    
    router.push(pathname + "?" + params.toString());
  };

  return {
    router,
    pathname,
    searchParams,
    createQueryString,
    setQuery,
    setFilter,
    // Helper baca value
    get: (key: string) => searchParams.get(key),
    page: Number(searchParams.get("page")) || 1,
  };
}