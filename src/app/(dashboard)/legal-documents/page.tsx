// LOKASI FILE: src/app/(dashboard)/legal-documents/page.tsx
"use client";

import { useState, useEffect } from "react";
import { CompanyDocument } from "@/types/company-document";
import { documentService } from "@/services/documentService";
import { LegalStats } from "@/components/legal/legal-stats";
import { LegalTable } from "@/components/legal/legal-table";
import { LegalFormDialog } from "@/components/legal/legal-form-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";

export default function LegalDocumentsPage() {
  const [documents, setDocuments] = useState<CompanyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  // State Dialog Edit
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<CompanyDocument | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const data = await documentService.getDocuments();
      setDocuments(data);
    } catch (error) {
      toast.error("Gagal memuat dokumen");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filter Logic
  const filteredDocs = documents.filter(doc => {
    const matchesSearch = 
        doc.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
        doc.docNumber.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === "all" || doc.category === selectedCategory;
    
    return matchesSearch && matchesCategory;
  });

  // Handlers
  const handleAddSuccess = async (data: any, file: File | undefined) => {
    if (!file) return;
    await documentService.addDocument(data, file);
    toast.success("Dokumen berhasil ditambahkan");
    fetchData();
  };

  const handleEditSuccess = async (data: any, file: File | undefined) => {
    if (!editingDoc) return;
    await documentService.updateDocument(editingDoc.id, data, file);
    toast.success("Dokumen diperbarui");
    setIsEditDialogOpen(false);
    fetchData();
  };

  const handleDelete = async (id: string, url: string) => {
    if (!confirm("Yakin ingin menghapus dokumen ini? Tindakan ini tidak bisa dibatalkan.")) return;
    try {
        await documentService.deleteDocument(id, url);
        toast.success("Dokumen dihapus");
        fetchData();
    } catch (e) {
        toast.error("Gagal menghapus dokumen");
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Manajemen Legalitas Perumda</h1>
          <p className="admin-page-subtitle">Database aset dokumen legalitas Perumda PAU Pedaringan & monitoring masa berlaku izin operasional.</p>
        </div>
        <LegalFormDialog onSuccess={handleAddSuccess} />
      </div>

      <LegalStats documents={documents} />

      {/* FILTER BAR */}
      <div className="admin-filter-bar">
        <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
          <div className="relative w-full md:w-96">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input 
                  placeholder="Cari nama dokumen atau nomor..." 
                  className="admin-search-box pl-9.5 text-xs sm:text-sm font-medium"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
              />
          </div>
          <div className="flex gap-2 w-full md:w-auto overflow-x-auto scrollbar-none pb-1 md:pb-0">
              {['all', 'legal_basic', 'operational', 'hr', 'finance'].map(cat => (
                  <Button 
                      key={cat}
                      variant={selectedCategory === cat ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedCategory(cat)}
                      className={`h-9 px-3.5 rounded-xl font-semibold text-xs whitespace-nowrap shadow-xs ${
                        selectedCategory === cat 
                          ? 'bg-slate-900 text-white' 
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                      {cat === 'all' ? 'Semua' : 
                       cat === 'legal_basic' ? 'Legalitas' :
                       cat === 'operational' ? 'Izin Ops' :
                       cat === 'hr' ? 'HR/BPJS' : 'Keuangan'}
                  </Button>
              ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
            <Loader2 className="animate-spin text-blue-600 h-8 w-8" />
        </div>
      ) : (
        <LegalTable 
            documents={filteredDocs} 
            onEdit={(doc) => { setEditingDoc(doc); setIsEditDialogOpen(true); }}
            onDelete={handleDelete}
        />
      )}

      {/* EDIT DIALOG */}
      <LegalFormDialog 
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        onSuccess={handleEditSuccess}
        docToEdit={editingDoc}
      />
    </div>
  );
}