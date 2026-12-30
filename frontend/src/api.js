const API_BASE = 'https://demo-vsnp.onrender.com';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
  } catch {
    throw new Error('CampusPulse could not reach the event service. Check your connection and try again.');
  }
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const message = data && typeof data === 'object' ? data.message || data.error || data.detail : data;
    throw new Error(message || `The service returned ${response.status}.`);
  }
  return data;
}

export const api = {
  events: () => request('/api/events'),
  event: (id) => request(`/api/events/${encodeURIComponent(id)}`),
  register: (eventId, userId) => request('/api/registrations', { method: 'POST', body: JSON.stringify({ event_id: eventId, user_id: userId }) }),
  myRegistrations: () => request('/api/me/registrations'),
  attendees: (eventId) => request(`/api/events/${encodeURIComponent(eventId)}/registrations`),
};

export function listFrom(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const key of ['events', 'registrations', 'attendees', 'data', 'results', 'items']) {
    if (Array.isArray(data[key])) return data[key];
    if (data[key] && typeof data[key] === 'object') {
      for (const nested of ['events', 'registrations', 'attendees', 'items']) if (Array.isArray(data[key][nested])) return data[key][nested];
    }
  }
  return [];
}

export function normalizeEvent(raw = {}) {
  return {
    ...raw,
    id: raw.id ?? raw.event_id ?? raw.eventId ?? raw._id ?? '',
    title: raw.title ?? raw.name ?? raw.event_name ?? 'Campus event',
    description: raw.description ?? raw.summary ?? raw.details ?? 'Join the campus community for this upcoming event.',
    capacity: Number(raw.capacity ?? raw.max_attendees ?? raw.seat_capacity ?? 0),
    registered: Number(raw.registered ?? raw.registration_count ?? raw.attendee_count ?? raw.seats_filled ?? raw.registrations_count ?? 0),
    organizerId: raw.organizer_id ?? raw.organizerId ?? raw.organizer ?? '',
    date: raw.date ?? raw.event_date ?? raw.starts_at ?? raw.start_time ?? '',
    location: raw.location ?? raw.venue ?? raw.room ?? 'Campus',
  };
}
