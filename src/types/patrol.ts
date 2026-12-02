// LOKASI FILE: src/types/patrol.ts

export type PatrolCategory = "security" | "cleaning" | "maintenance";
export type PatrolCondition = "aman" | "perlu_tindak_lanjut";

export interface PatrolLog {
  id: string;
  workerId: string;
  workerName: string;
  spkId: string;
  spkTitle: string;
  unitName: string;
  checkpointName: string;
  category: PatrolCategory;
  condition: PatrolCondition;
  notes: string;
  photoUrl?: string;
  coordinate?: { lat: number; lng: number };
  dateKey: string; // yyyy-MM-dd
  createdAt: Date;
}
