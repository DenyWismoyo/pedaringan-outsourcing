// Filepath: src/types/spk.ts

import { Timestamp } from 'firebase/firestore';

// UPDATE: Menambahkan 'archived' ke dalam status
export type SPKStatus = 'draft' | 'active' | 'completed' | 'cancelled' | 'terminated' | 'archived';

// Interface snapshot unit kerja di dalam SPK
export interface SPKWorkUnitSnapshot {
  unitId: string;
  name: string;
  location: {
     latitude: number;
     longitude: number;
     radius: number;
  };
}

export interface AttendanceSchedule {
  checkIn: string;
  checkOut: string;
  lateTolerance: number;
  
  // --- PENAMBAHAN FIELD DUAL SHIFT ---
  isDualShift?: boolean;     // Flag penanda apakah jabatan/SPK ini pakai 2 shift sehari
  shift2CheckIn?: string;    // Jam masuk sesi 2 (Opsional)
  shift2CheckOut?: string;   // Jam pulang sesi 2 (Opsional)
}

export interface SPKPositionRequirement {
  id: string;
  title: string;
  quota: number;
  filled: number;
  salary: number;
  mealAllowance?: number;
  schedule?: AttendanceSchedule; 
}

export interface SPKDocument {
  id: string;
  name: string;
  url: string;
  type: 'contract' | 'addendum' | 'bast' | 'other';
  uploadedAt: Timestamp | Date;
}

export interface SPK {
  id: string;
  number?: string; // Optional legacy
  spkNumber: string; 
  dinasName: string; 
  picName?: string;
  picPhone?: string;
  contractValue?: number;
  
  title: string;
  description?: string;
  clientName?: string; // Optional legacy
  startDate: Timestamp | Date;
  endDate: Timestamp | Date;
  status: SPKStatus;
  
  assignedWorkers?: string[]; // Optional legacy
  
  schedule?: {
    type: 'fixed' | 'shift';
    checkInTime: string;  
    checkOutTime: string; 
    workDays: number[];   
  };
  
  defaultSchedule?: AttendanceSchedule;

  location?: {
     lat: number;
     lng: number;
     radiusMeter: number;
     address: string;
  };

  workUnits?: SPKWorkUnitSnapshot[]; 

  requirements: SPKPositionRequirement[]; 
  
  documents: SPKDocument[];

  // --- Portal Klien Mandiri (FASE 3) ---
  clientAccessCode?: string;
  clientPortalEnabled?: boolean;

  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}