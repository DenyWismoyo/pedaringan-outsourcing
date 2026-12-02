// LOKASI FILE: src/lib/attendance-lateness.ts
// Utilitas terpusat untuk menghitung keterlambatan presensi (Sesi 1 / Sesi 2 / Shift lintas hari).
// Dipakai oleh UI pekerja (presensi-home), service check-in (berbasis jam server), dan revisi admin.

import type { AttendanceSchedule, SPK } from "@/types/spk";

export interface LatenessResult {
  isLate: boolean;
  lateMinutes: number;
  /** Waktu jadwal masuk yang dijadikan acuan (sudah disesuaikan tanggalnya) */
  scheduledAt: Date | null;
}

export interface SessionScheduleRef {
  /** Jam masuk sesi dalam format "HH:mm" */
  time: string;
  /** Toleransi keterlambatan dalam menit */
  tolerance: number;
}

const NOT_LATE: LatenessResult = { isLate: false, lateMinutes: 0, scheduledAt: null };

/** Parse "HH:mm" (atau "HH.mm") menjadi jam & menit. Return null jika format tidak valid. */
export function parseScheduleTime(timeStr?: string | null): { h: number; m: number } | null {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return { h, m };
}

/**
 * Hitung status terlambat berdasarkan waktu check-in AKTUAL vs jadwal.
 *
 * Aturan:
 * 1. Anchor tanggal jadwal = kemunculan jadwal (kemarin / hari ini / besok) yang PALING DEKAT
 *    dengan waktu check-in. Dengan begitu:
 *    - Masuk lebih awal sebelum jam 12 untuk jadwal siang (mis. 11:50 → jadwal 13:00) = tepat waktu.
 *    - Shift malam lintas hari (mis. absen 23:50 → jadwal 00:00) = tepat waktu.
 *    - Absen 01:00 untuk jadwal 19:00 kemarin = terlambat 6 jam (tetap terdeteksi).
 * 2. Granularitas menit: detik diabaikan agar konsisten dengan tampilan "HH:mm"
 *    (absen 08:15:40 dengan jadwal 08:00 + toleransi 15 = tepat waktu).
 * 3. Terlambat jika selisih menit > toleransi. `lateMinutes` dihitung dari jam jadwal.
 */
export function calculateLateness(
  checkIn: Date | null | undefined,
  scheduleTime?: string | null,
  tolerance?: number | string | null
): LatenessResult {
  const parsed = parseScheduleTime(scheduleTime);
  if (!checkIn || !(checkIn instanceof Date) || isNaN(checkIn.getTime()) || !parsed) {
    return NOT_LATE;
  }

  const tol = Math.max(0, Number(tolerance) || 0);

  const checkInMinute = new Date(checkIn);
  checkInMinute.setSeconds(0, 0);

  let anchor: Date | null = null;
  let bestDiff = Infinity;
  for (const dayOffset of [-1, 0, 1]) {
    const candidate = new Date(checkInMinute);
    candidate.setDate(candidate.getDate() + dayOffset);
    candidate.setHours(parsed.h, parsed.m, 0, 0);
    const diff = Math.abs(checkInMinute.getTime() - candidate.getTime());
    if (diff < bestDiff) {
      bestDiff = diff;
      anchor = candidate;
    }
  }

  if (!anchor) return NOT_LATE;

  const diffMinutes = Math.round((checkInMinute.getTime() - anchor.getTime()) / 60000);
  const isLate = diffMinutes > tol;

  return { isLate, lateMinutes: isLate ? diffMinutes : 0, scheduledAt: anchor };
}

/** Ambil referensi jadwal (jam masuk + toleransi) untuk sesi tertentu. */
export function getSessionScheduleRef(
  schedule: AttendanceSchedule | null | undefined,
  session: 1 | 2
): SessionScheduleRef | null {
  if (!schedule) return null;
  const time = session === 2 ? (schedule.shift2CheckIn || "13:00") : schedule.checkIn;
  if (!parseScheduleTime(time)) return null;
  return { time, tolerance: Math.max(0, Number(schedule.lateTolerance) || 0) };
}

/** Resolve jadwal efektif pekerja: jadwal jabatan (requirement) menimpa jadwal default SPK. */
export function resolveWorkerSchedule(
  spk: Pick<SPK, "defaultSchedule" | "requirements"> | null | undefined,
  requirementId?: string | null
): AttendanceSchedule | null {
  if (!spk) return null;
  let schedule: AttendanceSchedule | null = spk.defaultSchedule || null;
  if (requirementId) {
    const req = spk.requirements?.find((r) => r.id === requirementId);
    if (req?.schedule) schedule = req.schedule;
  }
  return schedule;
}
