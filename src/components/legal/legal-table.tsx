// LOKASI FILE: src/components/legal/legal-table.tsx
"use client";

import { CompanyDocument, DocumentCategory } from "@/types/company-document";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye, Edit, Trash2, Calendar } from "lucide-react";
import { format, differenceInDays } from "date-fns";
import { id as idLocale } from "date-fns/locale";

interface Props {
  documents: CompanyDocument[];
  onEdit: (doc: CompanyDocument) => void;
  onDelete: (id: string, url: string) => void;
}

export function LegalTable({ documents, onEdit, onDelete }: Props) {
  
  const getCategoryLabel = (cat: DocumentCategory) => {
    switch(cat) {
        case 'legal_basic': return "Legalitas Dasar";
        case 'operational': return "Izin Operasional";
        case 'hr': return "Ketenagakerjaan";
        case 'finance': return "Keuangan & Pajak";
        case 'iso': return "Sertifikasi ISO";
        default: return "Lainnya";
    }
  };

  const getStatusBadge = (doc: CompanyDocument) => {
    if (!doc.hasExpiry) {
        return <Badge variant="secondary" className="bg-blue-100 text-blue-700">Seumur Hidup</Badge>;
    }
    
    if (!doc.expiryDate) return <Badge>Unknown</Badge>;

    const daysLeft = differenceInDays(doc.expiryDate, new Date());

    if (daysLeft < 0) {
        return <Badge variant="destructive">Expired {Math.abs(daysLeft)} hari lalu</Badge>;
    } else if (daysLeft <= 60) {
        return <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-200 border-yellow-300">Exp {daysLeft} hari lagi</Badge>;
    } else {
        return <Badge className="bg-green-100 text-green-700 hover:bg-green-200 border-green-300">Aktif</Badge>;
    }
  };

  return (
    <div className="admin-table-container admin-table-zebra">
        <Table>
                <TableHeader>
                    <TableRow className="bg-slate-50 border-b border-slate-200">
                        <TableHead className="font-bold min-w-[200px]">Nama Dokumen</TableHead>
                        <TableHead className="font-bold">Kategori</TableHead>
                        <TableHead className="font-bold">Masa Berlaku</TableHead>
                        <TableHead className="font-bold">Status</TableHead>
                        <TableHead className="text-right font-bold">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
            <TableBody>
                {documents.length === 0 ? (
                    <TableRow>
                        <TableCell colSpan={5} className="text-center py-10 text-slate-500">
                            Belum ada dokumen yang diupload.
                        </TableCell>
                    </TableRow>
                ) : (
                    documents.map((doc) => (
                        <TableRow key={doc.id} className="hover:bg-slate-50 transition-colors">
                            <TableCell>
                                <div className="font-medium text-slate-800">{doc.title}</div>
                                <div className="text-xs text-slate-500 mt-1">
                                    No: {doc.docNumber} • Penerbit: {doc.issuer}
                                </div>
                            </TableCell>
                            <TableCell>
                                <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-1 rounded">
                                    {getCategoryLabel(doc.category)}
                                </span>
                            </TableCell>
                            <TableCell>
                                <div className="flex flex-col text-xs text-slate-600 gap-1">
                                    <span className="flex items-center gap-1">
                                        <Calendar className="h-3 w-3 text-slate-400" />
                                        Terbit: {format(doc.issueDate, "dd MMM yyyy", { locale: idLocale })}
                                    </span>
                                    {doc.hasExpiry && doc.expiryDate && (
                                        <span className="flex items-center gap-1 font-semibold">
                                            <Calendar className="h-3 w-3 text-red-400" />
                                            Habis: {format(doc.expiryDate, "dd MMM yyyy", { locale: idLocale })}
                                        </span>
                                    )}
                                </div>
                            </TableCell>
                            <TableCell>
                                {getStatusBadge(doc)}
                            </TableCell>
                            <TableCell className="text-right">
                                <div className="flex justify-end gap-2">
                                    <Button size="icon" variant="ghost" asChild className="text-blue-600 hover:bg-blue-50" title="Lihat File">
                                        <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer">
                                            <Eye className="h-4 w-4" />
                                        </a>
                                    </Button>
                                    <Button size="icon" variant="ghost" onClick={() => onEdit(doc)} className="text-slate-500 hover:bg-slate-100" title="Edit Data">
                                        <Edit className="h-4 w-4" />
                                    </Button>
                                    <Button size="icon" variant="ghost" onClick={() => onDelete(doc.id, doc.fileUrl)} className="text-red-400 hover:text-red-600 hover:bg-red-50" title="Hapus">
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </TableCell>
                        </TableRow>
                    ))
                )}
            </TableBody>
        </Table>
    </div>
  );
}