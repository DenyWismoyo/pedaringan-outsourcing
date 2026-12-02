/**
 * Cloud Functions v2 — Perumda PAU Pedaringan Kota Surakarta
 * Codebase: pedaringan | Firestore Database: pedaringan | Region: asia-southeast2
 */
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");
const { getFirestore } = require("firebase-admin/firestore");

admin.initializeApp();
const db = getFirestore(admin.app(), "pedaringan");

const REGION = "asia-southeast2";
const TIMEZONE = "Asia/Jakarta";
const PORTAL_URL = "https://pedaringan-outsourcing.web.app/presensi";

// ==========================================
// HELPERS WAKTU & WHATSAPP GATEWAY
// ==========================================
const getJakartaNow = () => {
  const now = new Date();
  return new Date(now.toLocaleString("en-US", { timeZone: TIMEZONE }));
};

const getTodayKey = () => {
  const d = getJakartaNow();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const getTodayRange = () => {
  const jakartaDate = getJakartaNow();
  const startOfDay = new Date(jakartaDate);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(jakartaDate);
  endOfDay.setHours(23, 59, 59, 999);
  return { startOfDay, endOfDay, jakartaDate };
};

const normalizePhone = (phone) => {
  let clean = String(phone || "").replace(/\D/g, "");
  if (clean.startsWith("0")) clean = "62" + clean.substring(1);
  return clean;
};

const getAutomationConfig = async () => {
  const snap = await db.collection("settings").doc("automation_config").get();
  if (!snap.exists) return null;
  return snap.data();
};

const sendWhatsAppMessage = async (config, rawPhone, message) => {
  const phone = normalizePhone(rawPhone);
  if (!phone || phone.length < 9) {
    throw new Error("Nomor WhatsApp tidak valid");
  }
  if (!config || !config.waApiToken) {
    throw new Error("API Token WhatsApp Gateway belum diisi di Pengaturan > Autopilot & WA Bot");
  }

  const provider = config.waProvider || "fonnte";
  const url = config.waApiUrl || (provider === "fonnte" ? "https://api.fonnte.com/send" : "");
  if (!url) throw new Error("API Endpoint WhatsApp Gateway belum diatur");

  let response;
  if (provider === "fonnte") {
    const form = new URLSearchParams();
    form.append("target", phone);
    form.append("message", message);
    form.append("countryCode", "62");
    response = await fetch(url, {
      method: "POST",
      headers: { Authorization: config.waApiToken },
      body: form,
    });
  } else if (provider === "wablas") {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: config.waApiToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ phone, message }),
    });
  } else {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.waApiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ phone, target: phone, message }),
    });
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`WA Gateway HTTP ${response.status}: ${text.slice(0, 150)}`);
  }
  return text;
};

const writeAutomationLog = async ({
  docId,
  dateKey,
  type,
  targetPhone,
  targetName,
  workerId,
  spkId,
  status,
  messagePreview,
  error,
}) => {
  const payload = {
    dateKey: dateKey || getTodayKey(),
    type,
    targetPhone: targetPhone || "-",
    targetName: targetName || "-",
    workerId: workerId || null,
    spkId: spkId || null,
    status,
    messagePreview: String(messagePreview || "").slice(0, 180),
    error: error || null,
    createdAt: admin.firestore.Timestamp.now(),
  };

  if (docId) {
    await db.collection("automation_logs").doc(docId).set(payload, { merge: true });
  } else {
    await db.collection("automation_logs").add(payload);
  }
};

// ==========================================
// 1. HTTPS ENDPOINT: KIRIM WA DARI DASHBOARD ADMIN
// Dipakai oleh Test WA, Exception Queue, & Broadcast Slip Gaji
// ==========================================
exports.pedaringanSendWhatsApp = onRequest(
  { region: REGION, cors: true, timeoutSeconds: 120 },
  async (req, res) => {
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method Not Allowed" });
    }

    // Verifikasi Firebase Auth Admin Token
    const authHeader = req.headers.authorization || "";
    const match = authHeader.match(/^Bearer (.+)$/);
    if (!match) {
      return res.status(401).json({ error: "Unauthorized: Token tidak ditemukan" });
    }

    try {
      await admin.auth().verifyIdToken(match[1]);
    } catch (err) {
      return res.status(401).json({ error: "Unauthorized: Token tidak valid" });
    }

    try {
      const config = await getAutomationConfig();
      if (!config || !config.waApiToken) {
        return res.status(400).json({
          error: "WhatsApp Gateway belum dikonfigurasi. Isi API Token di menu Pengaturan > Autopilot & WA Bot.",
        });
      }

      const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
      if (recipients.length === 0) {
        return res.status(400).json({ error: "Daftar penerima (recipients) kosong." });
      }

      let sent = 0;
      let failed = 0;
      const errors = [];
      const dateKey = getTodayKey();

      for (const item of recipients) {
        try {
          await sendWhatsAppMessage(config, item.phone, item.message);
          sent++;
          await writeAutomationLog({
            dateKey,
            type: item.type || "manual_reminder",
            targetPhone: item.phone,
            targetName: item.targetName || "-",
            workerId: item.workerId,
            spkId: item.spkId,
            status: "sent",
            messagePreview: item.message,
          });
        } catch (err) {
          failed++;
          const msg = `${item.targetName || item.phone}: ${err.message}`;
          errors.push(msg);
          await writeAutomationLog({
            dateKey,
            type: item.type || "manual_reminder",
            targetPhone: item.phone,
            targetName: item.targetName || "-",
            workerId: item.workerId,
            spkId: item.spkId,
            status: "failed",
            messagePreview: item.message,
            error: err.message,
          });
        }
      }

      return res.status(200).json({ sent, failed, errors });
    } catch (error) {
      logger.error("Error pedaringanSendWhatsApp:", error);
      return res.status(500).json({ error: error.message || "Internal server error" });
    }
  }
);

// ==========================================
// 2. AUTOPILOT WA BOT HARIAN (REMINDER & ESKALASI)
// Berjalan tiap 30 menit antara jam 07:00 - 18:00 WIB
// ==========================================
exports.pedaringanAutoAttendanceBot = onSchedule(
  {
    region: REGION,
    schedule: "0,30 7-18 * * *",
    timeZone: TIMEZONE,
    retryCount: 1,
  },
  async () => {
    const config = await getAutomationConfig();
    if (!config || !config.enabled || !config.waApiToken) {
      logger.info("Autopilot WA Bot nonaktif atau token kosong. Lewati.");
      return;
    }

    const { startOfDay, jakartaDate } = getTodayRange();
    const dateKey = getTodayKey();
    const currentMin = jakartaDate.getHours() * 60 + jakartaDate.getMinutes();

    const parseHHMM = (str, fallbackMin) => {
      const parts = String(str || "").split(":");
      if (parts.length !== 2) return fallbackMin;
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      return Number.isNaN(h) || Number.isNaN(m) ? fallbackMin : h * 60 + m;
    };

    const reminderMin = parseHHMM(config.checkInReminderTime, 7 * 60 + 30);
    const escalationMin = reminderMin + (Number(config.escalationDelayMinutes) || 30);
    const checkoutMin = parseHHMM(config.checkoutReminderTime, 16 * 60 + 30);
    const portalUrl = config.portalUrl || PORTAL_URL;

    try {
      const [workersSnap, logsSnap] = await Promise.all([
        db.collection("workers").where("status", "==", "active").get(),
        db
          .collection("attendance_logs")
          .where("date", ">=", admin.firestore.Timestamp.fromDate(startOfDay))
          .get(),
      ]);

      const activeWorkers = workersSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((w) => Boolean(w.currentSpkId));

      const todayLogsByWorker = new Map();
      logsSnap.forEach((doc) => {
        todayLogsByWorker.set(doc.data().workerId, { id: doc.id, ...doc.data() });
      });

      // A. Pengingat Check-In otomatis
      if (currentMin >= reminderMin && currentMin < reminderMin + 60) {
        for (const w of activeWorkers) {
          if (todayLogsByWorker.has(w.id) || !w.phone) continue;
          const logId = `${dateKey}_checkin_${w.id}`;
          const already = await db.collection("automation_logs").doc(logId).get();
          if (already.exists) continue;

          const msg = `Halo *${w.fullName}*,\nPengingat otomatis *Perumda PAU Pedaringan Kota Surakarta* untuk melakukan *Presensi Masuk*.\n\n1. Buka: ${portalUrl}\n2. Login NIK: *${w.nik || "-"}*\n3. Lakukan Check-In & foto lokasi.\n\nTerima kasih.`;
          try {
            await sendWhatsAppMessage(config, w.phone, msg);
            await writeAutomationLog({
              docId: logId,
              dateKey,
              type: "checkin_reminder",
              targetPhone: w.phone,
              targetName: w.fullName,
              workerId: w.id,
              spkId: w.currentSpkId,
              status: "sent",
              messagePreview: msg,
            });
          } catch (err) {
            await writeAutomationLog({
              docId: logId,
              dateKey,
              type: "checkin_reminder",
              targetPhone: w.phone,
              targetName: w.fullName,
              workerId: w.id,
              spkId: w.currentSpkId,
              status: "failed",
              messagePreview: msg,
              error: err.message,
            });
          }
        }
      }

      // B. Eskalasi otomatis ke Koordinator Lapangan
      if (
        currentMin >= escalationMin &&
        currentMin < escalationMin + 60 &&
        Array.isArray(config.coordinatorPhones) &&
        config.coordinatorPhones.length > 0
      ) {
        const missingWorkers = activeWorkers.filter((w) => !todayLogsByWorker.has(w.id));
        if (missingWorkers.length > 0) {
          for (const coordPhone of config.coordinatorPhones) {
            const escDocId = `${dateKey}_escalation_${normalizePhone(coordPhone)}`;
            const already = await db.collection("automation_logs").doc(escDocId).get();
            if (already.exists) continue;

            const topList = missingWorkers
              .slice(0, 15)
              .map((w, idx) => `${idx + 1}. ${w.fullName} (${w.assignedUnitName || w.unit || "-"})`)
              .join("\n");
            const extra = missingWorkers.length > 15 ? `\n...dan ${missingWorkers.length - 15} personil lainnya.` : "";
            const msg = `⚠️ *ESKALASI PRESENSI — PAU PEDARINGAN*\nTanggal: ${dateKey}\nTotal belum check-in: *${missingWorkers.length} personil*\n\n${topList}${extra}\n\nMohon pengecekan lapangan / dashboard: https://pedaringan-outsourcing.web.app/attendance`;

            try {
              await sendWhatsAppMessage(config, coordPhone, msg);
              await writeAutomationLog({
                docId: escDocId,
                dateKey,
                type: "escalation",
                targetPhone: coordPhone,
                targetName: "Koordinator Lapangan",
                status: "sent",
                messagePreview: msg,
              });
            } catch (err) {
              await writeAutomationLog({
                docId: escDocId,
                dateKey,
                type: "escalation",
                targetPhone: coordPhone,
                targetName: "Koordinator Lapangan",
                status: "failed",
                messagePreview: msg,
                error: err.message,
              });
            }
          }
        }
      }

      // C. Pengingat Check-Out & Laporan Kegiatan otomatis
      if (currentMin >= checkoutMin && currentMin < checkoutMin + 60) {
        for (const w of activeWorkers) {
          const log = todayLogsByWorker.get(w.id);
          if (!log || log.status !== "present" || log.checkOutTime || !w.phone) continue;

          const coDocId = `${dateKey}_checkout_${w.id}`;
          const already = await db.collection("automation_logs").doc(coDocId).get();
          if (already.exists) continue;

          const missingActivity = !log.activityLog || log.activityLog === "-" || !log.activityPhotoUrl;
          const msg = missingActivity
            ? `Halo *${w.fullName}*,\nJangan lupa unggah *Laporan & Foto Kegiatan* lalu lakukan *Check-Out* sebelum pulang.\nLink: ${portalUrl}`
            : `Halo *${w.fullName}*,\nWaktunya pulang! Jangan lupa lakukan *Check-Out* di aplikasi Presensi PAU Pedaringan.\nLink: ${portalUrl}`;

          try {
            await sendWhatsAppMessage(config, w.phone, msg);
            await writeAutomationLog({
              docId: coDocId,
              dateKey,
              type: "checkout_reminder",
              targetPhone: w.phone,
              targetName: w.fullName,
              workerId: w.id,
              spkId: w.currentSpkId,
              status: "sent",
              messagePreview: msg,
            });
          } catch (err) {
            await writeAutomationLog({
              docId: coDocId,
              dateKey,
              type: "checkout_reminder",
              targetPhone: w.phone,
              targetName: w.fullName,
              workerId: w.id,
              spkId: w.currentSpkId,
              status: "failed",
              messagePreview: msg,
              error: err.message,
            });
          }
        }
      }
    } catch (error) {
      logger.error("Error di pedaringanAutoAttendanceBot:", error);
    }
  }
);

// ==========================================
// 3. AUTO-CLOSE SESI LUPA CHECKOUT (02:15 WIB)
// Menandai sesi gantung (>16 jam) agar masuk Antrean Anomali
// ==========================================
exports.pedaringanAutoCloseSessions = onSchedule(
  {
    region: REGION,
    schedule: "15 2 * * *",
    timeZone: TIMEZONE,
    retryCount: 2,
  },
  async () => {
    const config = await getAutomationConfig();
    const maxHours = Number(config?.autoCloseAfterHours) || 16;
    const nowMs = Date.now();
    const cutoffLookback = new Date(nowMs - 48 * 60 * 60 * 1000);
    const thresholdMs = maxHours * 60 * 60 * 1000;

    try {
      const snap = await db
        .collection("attendance_logs")
        .where("date", ">=", admin.firestore.Timestamp.fromDate(cutoffLookback))
        .get();

      let closedCount = 0;
      const batch = db.batch();

      snap.forEach((docSnap) => {
        const log = docSnap.data();
        if (log.status !== "present") return;
        if (log.checkOutTime || log.autoClosed) return;

        const checkInMs = log.checkInTime?.toMillis ? log.checkInTime.toMillis() : 0;
        if (!checkInMs || nowMs - checkInMs < thresholdMs) return;

        const existingFlags = Array.isArray(log.anomalyFlags) ? log.anomalyFlags : [];
        if (!existingFlags.includes("FORGOT_CHECKOUT")) {
          existingFlags.push("FORGOT_CHECKOUT");
        }

        batch.update(docSnap.ref, {
          autoClosed: true,
          autoClosedAt: admin.firestore.Timestamp.now(),
          anomalyFlags: existingFlags,
          reviewStatus: "pending",
        });
        closedCount++;
      });

      if (closedCount > 0) {
        await batch.commit();
        await writeAutomationLog({
          type: "auto_close",
          targetPhone: "SYSTEM",
          targetName: "Auto-Close Engine",
          status: "sent",
          messagePreview: `Menandai ${closedCount} sesi lupa checkout ke Antrean Anomali (>${maxHours} jam).`,
        });
      }
      logger.info(`pedaringanAutoCloseSessions selesai: ${closedCount} sesi ditandai.`);
    } catch (error) {
      logger.error("Error di pedaringanAutoCloseSessions:", error);
    }
  }
);

// ==========================================
// 4. LEGACY FCM REMINDERS (TETAP AKTIF UNTUK PWA PUSH)
// ==========================================
const sendNotifications = async (tokens, title, body) => {
  if (tokens.length === 0) return;
  const message = {
    notification: { title, body },
    tokens,
    webpush: {
      fcm_options: { link: PORTAL_URL },
      notification: {
        icon: "/icons/icon-192x192.png",
        badge: "/icons/icon-96x96.png",
      },
    },
    android: {
      priority: "high",
      notification: {
        channelId: "presensi-reminder",
        priority: "high",
        defaultSound: true,
      },
    },
  };
  try {
    const response = await admin.messaging().sendEachForMulticast(message);
    logger.info(`FCM dikirim: ${response.successCount} sukses, ${response.failureCount} gagal`);
  } catch (error) {
    logger.error("Gagal mengirim FCM:", error);
  }
};

exports.pedaringanRemindMorningCheckIn = onSchedule(
  { region: REGION, schedule: "15 7 * * *", timeZone: TIMEZONE, retryCount: 2 },
  async () => {
    const { startOfDay } = getTodayRange();
    try {
      const workersSnap = await db.collection("workers").where("status", "==", "active").get();
      if (workersSnap.empty) return;
      const logsSnap = await db
        .collection("attendance_logs")
        .where("date", ">=", admin.firestore.Timestamp.fromDate(startOfDay))
        .get();
      const checkedIn = new Set(logsSnap.docs.map((d) => d.data().workerId));
      const tokens = [];
      workersSnap.forEach((doc) => {
        const w = doc.data();
        if (w.currentSpkId && !checkedIn.has(doc.id) && w.fcmToken) tokens.push(w.fcmToken);
      });
      await sendNotifications(
        tokens,
        "Jangan Lupa Presensi Pagi! ☀️",
        "Perumda PAU Pedaringan — Yuk check-in sekarang sebelum terlambat."
      );
    } catch (error) {
      logger.error("Error FCM Morning:", error);
    }
  }
);

exports.pedaringanRemindActivityReport = onSchedule(
  { region: REGION, schedule: "0 12 * * *", timeZone: TIMEZONE },
  async () => {
    const { startOfDay } = getTodayRange();
    try {
      const logsSnap = await db
        .collection("attendance_logs")
        .where("date", ">=", admin.firestore.Timestamp.fromDate(startOfDay))
        .get();
      const targetIds = [];
      logsSnap.forEach((doc) => {
        const log = doc.data();
        if (log.status === "present" && (!log.activityLog || log.activityLog === "-" || !log.activityPhotoUrl)) {
          targetIds.push(log.workerId);
        }
      });
      if (!targetIds.length) return;
      const snaps = await Promise.all(targetIds.map((id) => db.collection("workers").doc(id).get()));
      const tokens = snaps.filter((s) => s.exists && s.data().fcmToken).map((s) => s.data().fcmToken);
      await sendNotifications(
        tokens,
        "Bagaimana kegiatanmu hari ini? 📝",
        "Jangan lupa upload foto & laporan kegiatan agar bisa check-out nanti."
      );
    } catch (error) {
      logger.error("Error FCM Activity:", error);
    }
  }
);

exports.pedaringanRemindCheckout = onSchedule(
  { region: REGION, schedule: "30 16 * * *", timeZone: TIMEZONE },
  async () => {
    const { startOfDay } = getTodayRange();
    try {
      const logsSnap = await db
        .collection("attendance_logs")
        .where("date", ">=", admin.firestore.Timestamp.fromDate(startOfDay))
        .get();
      const targetIds = [];
      logsSnap.forEach((doc) => {
        const log = doc.data();
        if (log.status === "present" && log.activityLog && log.activityLog !== "-" && !log.checkOutTime) {
          targetIds.push(log.workerId);
        }
      });
      if (!targetIds.length) return;
      const snaps = await Promise.all(targetIds.map((id) => db.collection("workers").doc(id).get()));
      const tokens = snaps.filter((s) => s.exists && s.data().fcmToken).map((s) => s.data().fcmToken);
      await sendNotifications(
        tokens,
        "Waktunya Pulang! 🏠",
        "Terima kasih atas kerja kerasmu. Jangan lupa Check-out sebelum meninggalkan lokasi."
      );
    } catch (error) {
      logger.error("Error FCM Checkout:", error);
    }
  }
);

// ==========================================
// 5. EXECUTIVE DAILY DIGEST WA UNTUK DIREKSI (08:30 WIB)
// ==========================================
exports.pedaringanExecutiveDailyDigest = onSchedule(
  {
    region: REGION,
    schedule: "30 8 * * *",
    timeZone: TIMEZONE,
    retryCount: 2,
  },
  async () => {
    const config = await getAutomationConfig();
    if (!config || !config.enabled || !config.waApiToken) return;
    if (!Array.isArray(config.executivePhones) || config.executivePhones.length === 0) return;

    const dateKey = getTodayKey();
    const { startOfDay } = getTodayRange();

    try {
      const [workersSnap, logsSnap, spksSnap] = await Promise.all([
        db.collection("workers").where("status", "==", "active").get(),
        db
          .collection("attendance_logs")
          .where("date", ">=", admin.firestore.Timestamp.fromDate(startOfDay))
          .get(),
        db.collection("spk").where("status", "==", "active").get(),
      ]);

      const totalWorkers = workersSnap.size;
      let present = 0;
      let late = 0;
      let leave = 0;
      let suspiciousGps = 0;
      const seenWorkers = new Set();

      logsSnap.forEach((docSnap) => {
        const l = docSnap.data();
        if (l.workerId) seenWorkers.add(l.workerId);
        if (l.status === "present") {
          present++;
          if (l.isLate) late++;
          if (l.isSuspiciousLocation) suspiciousGps++;
        } else if (l.status === "sick" || l.status === "permission") {
          leave++;
        }
      });

      const missing = Math.max(0, totalWorkers - seenWorkers.size);
      const pct = totalWorkers > 0 ? Math.round((present / totalWorkers) * 100) : 0;

      const msg =
        `📊 *LAPORAN EKSEKUTIF HARIAN — PAU PEDARINGAN*\n` +
        `Tanggal: *${dateKey}* (08:30 WIB)\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `• Proyek SPK Aktif: *${spksSnap.size} SPK*\n` +
        `• Total Personil Aktif: *${totalWorkers} org*\n` +
        `• Hadir Hari Ini: *${present} org (${pct}%)*\n` +
        `• Terlambat: *${late} org* | Izin/Sakit: *${leave} org*\n` +
        `• Belum Check-In: *${missing} org*\n` +
        (suspiciousGps > 0 ? `• ⚠️ Anomali GPS Mencurigakan: *${suspiciousGps} kasus*\n` : "") +
        `━━━━━━━━━━━━━━━━━━\n` +
        `Dashboard Live: https://pedaringan-outsourcing.web.app`;

      for (const phone of config.executivePhones) {
        const docId = `${dateKey}_exec_digest_${normalizePhone(phone)}`;
        const already = await db.collection("automation_logs").doc(docId).get();
        if (already.exists) continue;
        try {
          await sendWhatsAppMessage(config, phone, msg);
          await writeAutomationLog({
            docId,
            dateKey,
            type: "executive_digest",
            targetPhone: phone,
            targetName: "Direksi / Manajer",
            status: "sent",
            messagePreview: msg,
          });
        } catch (err) {
          await writeAutomationLog({
            docId,
            dateKey,
            type: "executive_digest",
            targetPhone: phone,
            targetName: "Direksi / Manajer",
            status: "failed",
            messagePreview: msg,
            error: err.message,
          });
        }
      }
      logger.info(`pedaringanExecutiveDailyDigest selesai: hadir ${present}/${totalWorkers}`);
    } catch (error) {
      logger.error("Error di pedaringanExecutiveDailyDigest:", error);
    }
  }
);

// ==========================================
// 6. REMINDER H-60 KONTRAK SPK & DOKUMEN LEGALITAS (SENIN 08:00 WIB)
// ==========================================
exports.pedaringanRemindExpiringDocs = onSchedule(
  {
    region: REGION,
    schedule: "0 8 * * 1",
    timeZone: TIMEZONE,
    retryCount: 2,
  },
  async () => {
    const config = await getAutomationConfig();
    if (!config || !config.enabled || !config.waApiToken) return;

    const recipients = Array.from(
      new Set([
        ...(Array.isArray(config.executivePhones) ? config.executivePhones : []),
        ...(Array.isArray(config.coordinatorPhones) ? config.coordinatorPhones : []),
      ])
    ).filter(Boolean);
    if (recipients.length === 0) return;

    const nowMs = Date.now();
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
    const dateKey = getTodayKey();

    try {
      const [spksSnap, docsSnap] = await Promise.all([
        db.collection("spk").where("status", "==", "active").get(),
        db.collection("company_documents").get(),
      ]);

      const expiringSpks = [];
      spksSnap.forEach((docSnap) => {
        const s = docSnap.data();
        const endDate = s.endDate?.toDate ? s.endDate.toDate() : s.endDate ? new Date(s.endDate) : null;
        if (endDate && endDate.getTime() - nowMs <= sixtyDaysMs) {
          const daysLeft = Math.ceil((endDate.getTime() - nowMs) / (24 * 60 * 60 * 1000));
          expiringSpks.push(`• SPK *${s.dinasName || s.title}* (${daysLeft <= 0 ? "HABIS" : `sisa ${daysLeft} hari`})`);
        }
      });

      const expiringDocs = [];
      docsSnap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.isLifetime) return;
        const exp = d.expiryDate?.toDate ? d.expiryDate.toDate() : d.expiryDate ? new Date(d.expiryDate) : null;
        if (exp && exp.getTime() - nowMs <= sixtyDaysMs) {
          const daysLeft = Math.ceil((exp.getTime() - nowMs) / (24 * 60 * 60 * 1000));
          expiringDocs.push(`• Dokumen *${d.title}* (${daysLeft <= 0 ? "KADALUARSA" : `sisa ${daysLeft} hari`})`);
        }
      });

      if (expiringSpks.length === 0 && expiringDocs.length === 0) return;

      const msg =
        `🔔 *PERINGATAN DINI H-60 — PAU PEDARINGAN*\n` +
        `Tanggal: ${dateKey}\n\n` +
        (expiringSpks.length > 0 ? `📋 *Kontrak SPK Segera Berakhir:*\n${expiringSpks.join("\n")}\n\n` : "") +
        (expiringDocs.length > 0 ? `⚖️ *Dokumen Legalitas/Izin Segera Habis:*\n${expiringDocs.join("\n")}\n\n` : "") +
        `Segera siapkan adendum/perpanjangan di: https://pedaringan-outsourcing.web.app/legal-documents`;

      for (const phone of recipients) {
        const docId = `${dateKey}_expiry_h60_${normalizePhone(phone)}`;
        const already = await db.collection("automation_logs").doc(docId).get();
        if (already.exists) continue;
        try {
          await sendWhatsAppMessage(config, phone, msg);
          await writeAutomationLog({
            docId,
            dateKey,
            type: "expiry_reminder",
            targetPhone: phone,
            targetName: "Manajemen / Legal",
            status: "sent",
            messagePreview: msg,
          });
        } catch (err) {
          await writeAutomationLog({
            docId,
            dateKey,
            type: "expiry_reminder",
            targetPhone: phone,
            targetName: "Manajemen / Legal",
            status: "failed",
            messagePreview: msg,
            error: err.message,
          });
        }
      }
      logger.info(`pedaringanRemindExpiringDocs selesai: ${expiringSpks.length} SPK, ${expiringDocs.length} dokumen.`);
    } catch (error) {
      logger.error("Error di pedaringanRemindExpiringDocs:", error);
    }
  }
);
