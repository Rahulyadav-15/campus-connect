import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, listFrom, normalizeEvent } from './api';
import './styles.css';

const photos = ['/images/hackathon.png', '/images/rooftop.png', '/images/robotics.png', '/images/design.png'];
const fallbackEvents = [
  { id: 'evt_hackathon', title: 'AI Systems Hackathon 2026', description: 'A 24-hour campus build sprint with hardware kits, mentor office hours, and midnight ramen.', capacity: 50, registered: 48, location: 'Engineering Quad', organizerId: '3d7e10b4-92c1-4e8f-8a11-77c2d9f03412' },
  { id: 'evt_rooftop', title: 'Indie Rooftop Jam', description: 'Four student bands live on the Student Union Terrace with complimentary mocktails.', capacity: 120, registered: 64, location: 'Student Union Terrace' },
  { id: 'evt_robotics', title: 'Robotics Demo Day', description: 'Live autonomous rover trials and robotic arm demos by the Mechatronics Club.', capacity: 60, registered: 38, location: 'Robotics Lab' },
  { id: 'evt_design', title: 'Design Critique Night', description: 'Portfolio pin-ups and rapid feedback with senior industrial and product designers.', capacity: 40, registered: 40, location: 'Design Studio' },
].map(normalizeEvent);

function Icon({ children }) { return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>; }
function fmtDate(value) { if (!value) return 'Date to be announced'; const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function status(event) { return event.capacity && event.registered >= event.capacity ? 'Full' : event.capacity && event.registered / event.capacity >= .9 ? 'Almost full' : 'Open'; }
function getEventId(item) { return item.event_id ?? item.eventId ?? item.event?.id ?? item.event?.event_id ?? item.id ?? ''; }
function App() {
  const [page, setPage] = useState('student');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('browse');
  const [query, setQuery] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [registrationError, setRegistrationError] = useState('');
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [roster, setRoster] = useState(null);
  const [rosterError, setRosterError] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true); setError('');
    try { const list = listFrom(await api.events()).map(normalizeEvent); setEvents(list); }
    catch (err) { setEvents(fallbackEvents); setError(`${err.message} Showing the design preview data for now.`); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadEvents(); }, [loadEvents]);

  async function loadRegistrations() {
    setRegistrationError('');
    try { setRegistrations(listFrom(await api.myRegistrations())); }
    catch (err) { setRegistrations([]); setRegistrationError(err.message); }
  }
  async function openMyRegistrations() { setTab('registrations'); await loadRegistrations(); }
  async function reserve(event) {
    setBusyId(event.id); setNotice('');
    try { await api.register(event.id); setNotice(`Registration requested for ${event.title}.`); await Promise.all([loadEvents(), loadRegistrations()]); }
    catch (err) { setNotice(err.message); }
    finally { setBusyId(''); }
  }
  async function openDetails(event) {
    setSelected({ ...event, _loading: true });
    try { const result = await api.event(event.id); const detail = result?.event ?? result?.data ?? result; setSelected({ ...event, ...normalizeEvent(detail) }); }
    catch (err) { setSelected({ ...event, _detailError: err.message }); }
  }
  async function openRoster(event) {
    setRoster({ event, items: [], loading: true }); setRosterError('');
    try { setRoster({ event, items: listFrom(await api.attendees(event.id)), loading: false }); }
    catch (err) { setRoster({ event, items: [], loading: false }); setRosterError(err.message); }
  }
  const filtered = useMemo(() => events.filter(e => `${e.title} ${e.description} ${e.location}`.toLowerCase().includes(query.toLowerCase())), [events, query]);
  const totalAttendees = events.reduce((n, e) => n + e.registered, 0);
  const totalSeats = events.reduce((n, e) => n + e.capacity, 0);
  const organizerId = events.find(e => e.organizerId)?.organizerId || '—';

  return <>
    <header className="topbar"><a className="brand" href="#student" onClick={e => { e.preventDefault(); setPage('student'); }}><span className="brand-icon"><Icon>bolt</Icon></span><b>CampusPulse</b><i /></a>
      <nav aria-label="Workspaces"><button className={page === 'student' ? 'nav-link active' : 'nav-link'} onClick={() => setPage('student')}>Student Feed</button><button className={page === 'organizer' ? 'nav-link active' : 'nav-link'} onClick={() => setPage('organizer')}>Organizer Hub</button><button className={page === 'admin' ? 'nav-link active' : 'nav-link'} onClick={() => setPage('admin')}>Admin Reports</button></nav>
      <div className="service-chip"><span className="online-dot" /> Public event service</div>
    </header>
    <main className="page-shell">
      {error && <div className="notice warning"><Icon>cloud_off</Icon>{error}<button onClick={loadEvents}>Retry</button></div>}
      {notice && <div className="notice"><Icon>info</Icon>{notice}<button aria-label="Dismiss" onClick={() => setNotice('')}><Icon>close</Icon></button></div>}
      {page === 'student' && <Student events={filtered} allEvents={events} loading={loading} tab={tab} setTab={setTab} query={query} setQuery={setQuery} registrations={registrations} registrationError={registrationError} loadRegistrations={loadRegistrations} reserve={reserve} busyId={busyId} openDetails={openDetails} openMyRegistrations={openMyRegistrations} />}
      {page === 'organizer' && <Organizer events={events} organizerId={organizerId} totalAttendees={totalAttendees} registrations={registrations} registrationError={registrationError} loadRegistrations={loadRegistrations} openRoster={openRoster} onBrowse={() => setPage('student')} />}
      {page === 'admin' && <Admin events={events} totalAttendees={totalAttendees} totalSeats={totalSeats} />}
    </main>
    {selected && <div className="overlay" onMouseDown={e => e.target === e.currentTarget && setSelected(null)}><section className="dialog"><div className="dialog-head"><div><span className="eyebrow">EVENT DETAILS</span><h2>{selected.title}</h2></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="Close"><Icon>close</Icon></button></div><img className="detail-photo" src={photos[Math.max(0, events.findIndex(e => e.id === selected.id)) % photos.length]} /><p>{selected.description}</p><div className="detail-facts"><span><Icon>calendar_month</Icon>{fmtDate(selected.date)}</span><span><Icon>location_on</Icon>{selected.location}</span><span><Icon>groups</Icon>{selected.registered}{selected.capacity ? ` / ${selected.capacity} seats` : ' registrations'}</span></div>{selected._detailError && <p className="inline-error">{selected._detailError} Showing available event card details.</p>}<button className="primary full" disabled={status(selected) === 'Full' || busyId === selected.id} onClick={() => reserve(selected)}>{busyId === selected.id ? 'Requesting…' : status(selected) === 'Full' ? 'Event full' : 'Reserve seat'}</button></section></div>}
    {roster && <div className="overlay" onMouseDown={e => e.target === e.currentTarget && setRoster(null)}><section className="dialog"><div className="dialog-head"><div><span className="eyebrow">ATTENDEE LIST</span><h2>{roster.event.title}</h2></div><button className="icon-button" onClick={() => setRoster(null)} aria-label="Close"><Icon>close</Icon></button></div>{roster.loading ? <div className="loading-line">Loading roster…</div> : rosterError ? <div className="notice warning">{rosterError}</div> : roster.items.length ? <div className="roster-list">{roster.items.map((a, i) => <div className="roster-row" key={a.id || a.user_id || i}><span className="avatar">{String(a.name || a.user_name || a.email || 'A')[0].toUpperCase()}</span><span>{a.name || a.user_name || a.email || a.user_id || 'Attendee'}</span><span className="muted">{a.email || a.status || ''}</span></div>)}</div> : <Empty title="No attendee details available" text="The service returned an empty list for this event." />}</section></div>}
  </>;
}

function Student({ events, allEvents, loading, tab, setTab, query, setQuery, registrations, registrationError, loadRegistrations, reserve, busyId, openDetails, openMyRegistrations }) {
  const featured = allEvents[0];
  return <>
    <section className="hero-row">{featured ? <article className="featured card"><img src={photos[0]} alt="Students collaborating at a campus hackathon"/><div className="featured-copy"><div className="eyebrow">FEATURED EVENT <span className={`pill ${status(featured) === 'Full' ? 'red' : 'green'}`}>{status(featured)}</span></div><h1>{featured.title}</h1><p>{featured.description}</p><div className="seat-label"><span>{featured.registered}{featured.capacity ? ` / ${featured.capacity} seats filled` : ' registrations'}</span><b>{featured.capacity ? `${Math.round(featured.registered / featured.capacity * 100)}% full` : ''}</b></div>{featured.capacity > 0 && <div className="progress"><span style={{ width: `${Math.min(100, featured.registered / featured.capacity * 100)}%` }}/></div>}<div className="actions"><button className="primary" disabled={status(featured) === 'Full' || busyId === featured.id} onClick={() => reserve(featured)}>{busyId === featured.id ? 'Requesting…' : 'Reserve seat'}</button><button className="secondary" onClick={() => openDetails(featured)}>Event details</button></div></div></article> : <div className="card featured-copy"><h1>Welcome to CampusPulse</h1><p>Find your next campus event.</p></div>}
      <aside className="pass-card card"><div className="pass-heading"><h2>My Campus Pass</h2><span className="pill green">EVENT READY</span></div><p>Browse campus events and reserve a place in the community.</p><div className="pass-stats"><div><span>Events listed</span><strong>{allEvents.length}</strong></div><div><span>Seats filled</span><strong>{allEvents.reduce((n, e) => n + e.registered, 0)}</strong></div></div><button className="secondary full" onClick={openMyRegistrations}><Icon>confirmation_number</Icon>View my registrations</button></aside></section>
    <div className="section-bar"><div className="tabs"><button className={tab === 'browse' ? 'tab active' : 'tab'} onClick={() => setTab('browse')}>Browse Events ({allEvents.length})</button><button className={tab === 'registrations' ? 'tab active' : 'tab'} onClick={openMyRegistrations}>My Registrations</button></div>{tab === 'browse' && <label className="search"><Icon>search</Icon><input placeholder="Search campus events…" value={query} onChange={e => setQuery(e.target.value)}/></label>}</div>
    {tab === 'browse' ? loading ? <div className="loading-line">Loading campus events…</div> : events.length ? <div className="event-grid">{events.map((event, i) => <EventCard key={event.id || i} event={event} image={photos[(allEvents.indexOf(event) + 1) % photos.length]} reserve={reserve} busy={busyId === event.id} openDetails={openDetails}/>)}</div> : <Empty title="No events match your search" text="Try another title, location, or keyword."/> : <RegistrationList registrations={registrations} error={registrationError} onRetry={loadRegistrations} events={allEvents}/>}</>;
}

function EventCard({ event, image, reserve, busy, openDetails }) {
  const state = status(event);
  return <article className="event-card card"><img src={image} alt="Campus event"/><div className="event-content"><div className="event-meta"><span className={`pill ${state === 'Full' ? 'red' : state === 'Almost full' ? 'amber' : 'green'}`}>{state}</span><span className="mono">{event.registered}{event.capacity ? ` / ${event.capacity}` : ''} seats</span></div><h3>{event.title}</h3><p>{event.description}</p><div className="event-place"><Icon>location_on</Icon>{event.location}{event.date && <> · {fmtDate(event.date)}</>}</div></div><div className="event-actions"><button className="primary grow" disabled={state === 'Full' || busy} onClick={() => reserve(event)}>{busy ? 'Requesting…' : state === 'Full' ? 'Event full' : 'Reserve seat'}</button><button className="icon-button" aria-label={`Details for ${event.title}`} onClick={() => openDetails(event)}><Icon>info</Icon></button></div></article>;
}

function RegistrationList({ registrations, error, onRetry, events }) {
  if (error) return <div className="card empty-state"><Icon>lock</Icon><h3>Registrations need service access</h3><p>{error}</p><button className="secondary" onClick={onRetry}>Try again</button></div>;
  if (!registrations.length) return <Empty title="No registrations to show" text="Registration records appear here when the service returns them."/>;
  return <div className="registration-list card">{registrations.map((r, i) => { const event = events.find(e => e.id === getEventId(r)); return <div className="registration-row" key={r.id || r.registration_id || i}><div className="registration-icon"><Icon>confirmation_number</Icon></div><div><b>{r.event_title || r.title || r.event?.title || event?.title || 'Campus event'}</b><span>{fmtDate(r.created_at || r.registered_at || event?.date)}</span></div><span className={`pill ${String(r.status || 'Confirmed').toLowerCase() === 'confirmed' ? 'green' : 'amber'}`}>{r.status || 'Registered'}</span></div>; })}</div>;
}

function Organizer({ events, organizerId, totalAttendees, registrations, registrationError, loadRegistrations, openRoster, onBrowse }) {
  const hosted = events.filter(e => e.organizerId && e.organizerId === organizerId);
  return <><div className="page-heading"><div><span className="eyebrow mono">organizer_id: {organizerId}</span><h1>Organizer Command Hub</h1><p>Create a view of your event activity, inspect attendee rosters, or browse events.</p></div></div><div className="metric-grid three"><Metric label="Hosted Events" value={hosted.length} note="Events matched to the organizer in the public event list"/><Metric label="Total Attendees" value={hosted.reduce((n, e) => n + e.registered, 0)} note="Across matched hosted events" blue/><Metric label="My Event Registrations" value={registrations.length} note={registrationError || 'Events you are attending'} onClick={loadRegistrations}/></div><div className="section-bar"><div className="tabs"><span className="tab active">My Hosted Events ({hosted.length})</span><button className="tab" onClick={onBrowse}>Browse &amp; Register</button></div></div>{hosted.length ? <div className="table-wrap"><table><thead><tr><th>Event title</th><th>Event ID</th><th>Capacity</th><th>Status</th><th className="right">Attendee list</th></tr></thead><tbody>{hosted.map(e => <tr key={e.id}><td className="strong">{e.title}</td><td className="mono">{String(e.id).slice(0, 15)}…</td><td className="mono">{e.registered} / {e.capacity || '—'}</td><td><span className={`pill ${status(e) === 'Full' ? 'red' : status(e) === 'Almost full' ? 'amber' : 'green'}`}>{status(e)}</span></td><td className="right"><button className="secondary small" onClick={() => openRoster(e)}><Icon>groups</Icon>Inspect roster</button></td></tr>)}</tbody></table></div> : <Empty title="No hosted events found" text="The public events response did not include an organizer ID matching this workspace."/>}</>;
}

function Admin({ events, totalAttendees, totalSeats }) {
  const rate = totalSeats ? (totalAttendees / totalSeats * 100).toFixed(1) : '0.0';
  return <><div className="page-heading"><div><span className="eyebrow mono">PUBLIC EVENT DATA</span><h1>Platform Reports &amp; Audit</h1><p>Event capacity and registration overview from the connected campus event service.</p></div></div><div className="metric-grid"><Metric label="Total Events" value={events.length} note={`${events.filter(e => status(e) !== 'Full').length} open · ${events.filter(e => status(e) === 'Full').length} full`}/><Metric label="Total Registrations" value={totalAttendees} note="Reported across listed events" blue/><Metric label="Avg Seat Fill Rate" value={`${rate}%`} note={`Across ${totalSeats} total seats`}/><Metric label="Events at Capacity" value={events.filter(e => status(e) === 'Full').length} note="Based on event list capacity" amber/></div><div className="report-columns"><section className="card report-card"><div className="card-heading"><h2>Capacity Utilization by Event</h2><span className="mono muted">registrations / capacity</span></div>{events.map(e => <div className="capacity-row" key={e.id}><div><span>{e.title}</span><span className="mono">{e.registered} / {e.capacity || '—'} {e.capacity ? `(${Math.round(e.registered / e.capacity * 100)}%)` : ''}</span></div><div className="progress"><span className={status(e) === 'Full' ? 'full-bar' : ''} style={{ width: `${e.capacity ? Math.min(100, e.registered / e.capacity * 100) : 0}%` }}/></div></div>)}</section><section className="card report-card"><div className="card-heading"><h2>Event Service Summary</h2></div><div className="summary-box"><span>Events with capacity data</span><b>{events.filter(e => e.capacity > 0).length}</b></div><div className="summary-box"><span>Seats still available</span><b>{Math.max(0, totalSeats - totalAttendees)}</b></div><p className="muted report-note">User counts and audit logs are not available in the listed API contract.</p></section></div><div className="section-title"><h2>Event &amp; Registration Report</h2></div><div className="table-wrap"><table><thead><tr><th>Event title</th><th>Organizer ID</th><th>Capacity</th><th>Registered</th><th>Status</th></tr></thead><tbody>{events.map(e => <tr key={e.id}><td className="strong">{e.title}</td><td className="mono">{e.organizerId || '—'}</td><td>{e.capacity || '—'}</td><td>{e.registered}</td><td><span className={`pill ${status(e) === 'Full' ? 'red' : status(e) === 'Almost full' ? 'amber' : 'green'}`}>{status(e)}</span></td></tr>)}</tbody></table></div></>;
}
function Metric({ label, value, note, blue, amber, onClick }) { const Inner = <><span className="metric-label">{label}</span><strong className={blue ? 'metric-value blue' : amber ? 'metric-value amber-text' : 'metric-value'}>{value}</strong><span className="metric-note">{note}</span></>; return onClick ? <button className="metric card metric-button" onClick={onClick}>{Inner}</button> : <article className="metric card">{Inner}</article>; }
function Empty({ title, text }) { return <div className="empty-state"><span className="empty-icon"><Icon>event_busy</Icon></span><h3>{title}</h3><p>{text}</p></div>; }

createRoot(document.getElementById('root')).render(<App/>);
