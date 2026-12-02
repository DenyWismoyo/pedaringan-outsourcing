/* eslint-disable no-undef */
// File: public/firebase-messaging-sw.js
// Service Worker notifikasi background (Perumda PAU Pedaringan Kota Surakarta)
// Tanpa hardcoded API key agar aman untuk repository publik/GitHub Secret Scanning.

self.addEventListener("push", function (event) {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { notification: { title: "Presensi PAU Pedaringan", body: event.data ? event.data.text() : "" } };
  }

  const notification = payload.notification || {};
  const title = notification.title || "Presensi PAU Pedaringan";
  const options = {
    body: notification.body || "Ada pembaruan dari sistem Presensi PAU Pedaringan.",
    icon: notification.icon || "/icons/icon-192x192.png",
    badge: notification.badge || "/icons/icon-96x96.png",
    data: {
      url: (payload.fcmOptions && payload.fcmOptions.link) || "/presensi",
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/presensi";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
