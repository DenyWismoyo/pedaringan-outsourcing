"use client";

import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useQueryParams } from "@/hooks/use-query-params";

interface Props {
  totalPages: number;
  totalData: number;
}

export function PaginationControls({ totalPages, totalData }: Props) {
  const { page, setQuery } = useQueryParams();

  // Jangan tampilkan jika tidak ada data atau cuma 1 halaman
  if (totalPages <= 1) return null;

  const handlePrev = () => {
    if (page > 1) setQuery("page", page - 1);
  };

  const handleNext = () => {
    if (page < totalPages) setQuery("page", page + 1);
  };

  return (
    <div className="flex items-center justify-between px-2 py-4 border-t">
      <div className="text-sm text-slate-500">
        Total {totalData} data • Halaman {page} dari {totalPages}
      </div>
      
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handlePrev}
          disabled={page <= 1}
          className="h-8 w-8 p-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        
        <div className="flex items-center gap-1">
            {/* Tampilkan Page 1 jika jauh */}
            {page > 2 && (
                <>
                    <Button variant="ghost" size="sm" className="h-8 w-8" onClick={() => setQuery("page", 1)}>1</Button>
                    {page > 3 && <span className="text-xs text-slate-400">...</span>}
                </>
            )}

            {/* Halaman Aktif */}
            <Button variant="default" size="sm" className="h-8 w-8 bg-blue-600 pointer-events-none">
                {page}
            </Button>

            {/* Tampilkan Page Terakhir jika jauh */}
            {page < totalPages - 1 && (
                <>
                    {page < totalPages - 2 && <span className="text-xs text-slate-400">...</span>}
                    <Button variant="ghost" size="sm" className="h-8 w-8" onClick={() => setQuery("page", totalPages)}>{totalPages}</Button>
                </>
            )}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleNext}
          disabled={page >= totalPages}
          className="h-8 w-8 p-0"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}