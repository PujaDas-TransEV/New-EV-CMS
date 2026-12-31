/* Service worker for CPO Notification Centre browser push pop-ups */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'CPO Notification', line: event.data.text() };
  }

  const title = payload.title || 'CPO Notification';
  const options = {
    body: payload.line || '',
    tag: payload.message_id || payload.topic || 'cpo-office-message',
    data: {
      topic: payload.topic || null,
      message_id: payload.message_id || null,
      resource_type: payload.resource_type || null,
      resource_id: payload.resource_id || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  let targetPath = '/notifications';
  switch (data.resource_type) {
    case 'VAN_BOOKING':
      targetPath = data.resource_id
        ? `/charger-on-wheels/roaming-bookings?booking_id=${data.resource_id}`
        : '/charger-on-wheels/roaming-bookings';
      break;
    case 'CHARGER':
      targetPath = data.resource_id ? `/charger-details/${data.resource_id}` : '/charger-session';
      break;
    case 'CHARGING_SESSION':
    case 'CHARGE':
      targetPath = '/sessions';
      break;
    case 'SUPPORT_TICKET':
      targetPath = '/support-ticket';
      break;
    case 'CUSTOMER':
      targetPath = '/customers';
      break;
    default:
      targetPath = '/notifications';
      break;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.navigate(targetPath);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetPath);
      }
      return undefined;
    })
  );
});
