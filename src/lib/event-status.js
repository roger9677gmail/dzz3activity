function eventTime(value) {
  if (!value) return 0;
  const d = new Date(String(value).replace(' ', 'T'));
  const t = d.getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function isPastEvent(event, now = new Date()) {
  if (!event) return false;
  if (event.status === 'closed') return true;
  const endTime = eventTime(event.end_date);
  return endTime > 0 && endTime < now.getTime();
}

export function eventStartTime(event) {
  return eventTime(event?.start_date);
}
