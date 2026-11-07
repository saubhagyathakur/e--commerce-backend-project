import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Users,
  MapPin,
  Plus,
  Edit3,
  XCircle,
  TrendingUp,
  Percent,
  Search,
  Filter,
  Eye
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function OrganizerDashboard({ showToast, onSelectEvent }) {
  const { user, token } = useAuth();
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEventForAttendees] = useState(null);
  const [attendees, setAttendees] = useState([]);
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [view, setView] = useState('events'); // 'events' | 'attendees'

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const endpoint =
        user?.role === 'admin' ? '/api/dashboard/organizer' : '/api/dashboard/organizer';
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setStats(data.stats);
        setEvents(data.events || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) loadDashboard();
  }, [token]);

  const loadAttendees = async (event) => {
    try {
      setAttendeesLoading(true);
      setSelectedEventForAttendees(event);
      setView('attendees');
      const params = attendeeSearch ? `?search=${encodeURIComponent(attendeeSearch)}` : '';
      const res = await fetch(`/api/events/${event._id}/registrations${params}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setAttendees(data.registrations || []);
      } else {
        showToast(data.message || 'Failed to load attendees', 'error');
      }
    } catch (err) {
      showToast('Error loading attendees', 'error');
    } finally {
      setAttendeesLoading(false);
    }
  };

  const searchAttendees = async () => {
    if (!selectedEvent) return;
    await loadAttendees(selectedEvent);
  };

  const handleCancelEvent = async (eventId, title) => {
    if (
      !window.confirm(
        `Cancel event "${title}"? All registered students will lose their registration.`
      )
    )
      return;

    try {
      const res = await fetch(`/api/events/${eventId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to cancel event', 'error');
        return;
      }
      showToast('Event cancelled successfully', 'success');
      loadDashboard();
      if (view === 'attendees') setView('events');
    } catch (err) {
      showToast('Error cancelling event', 'error');
    }
  };

  const getCapacityPct = (ev) =>
    ev.maxCapacity > 0 ? Math.min(100, Math.round((ev.registeredCount / ev.maxCapacity) * 100)) : 0;

  if (loading) {
    return (
      <div className="content-body">
        <p style={{ color: '#64748b', textAlign: 'center', paddingTop: '60px' }}>
          Loading organizer dashboard...
        </p>
      </div>
    );
  }

  return (
    <div className="content-body">
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">
            {user?.role === 'admin' ? 'Admin Console' : 'Organizer Dashboard'}
          </h1>
          <p className="page-subtitle">
            Manage events, view registrations, and track attendance in real-time.
          </p>
        </div>
        {view === 'attendees' && (
          <button className="btn btn-secondary" onClick={() => setView('events')}>
            ← Back to Events
          </button>
        )}
      </div>

      {/* Stat Cards */}
      {stats && (
        <div className="stats-grid" style={{ marginBottom: '28px' }}>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Total Events</span>
              <span className="stat-value">{stats.totalEvents}</span>
            </div>
            <div className="stat-icon icon-blue">
              <Calendar size={22} />
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Total Registered</span>
              <span className="stat-value">{stats.totalRegisteredStudents}</span>
            </div>
            <div className="stat-icon icon-green">
              <Users size={22} />
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Active Events</span>
              <span className="stat-value">{stats.activeEvents}</span>
            </div>
            <div className="stat-icon icon-orange">
              <TrendingUp size={22} />
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Avg Occupancy</span>
              <span className="stat-value">{stats.averageOccupancyRate}%</span>
            </div>
            <div className="stat-icon icon-purple">
              <Percent size={22} />
            </div>
          </div>
        </div>
      )}

      {view === 'events' && (
        <>
          <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '16px' }}>
            {user?.role === 'admin' ? 'All Events' : 'Your Events'}
          </h2>
          {events.length === 0 ? (
            <div
              style={{
                background: '#fff',
                borderRadius: '16px',
                border: '1px dashed #cbd5e1',
                padding: '50px',
                textAlign: 'center',
                color: '#64748b'
              }}
            >
              <Plus size={36} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
              <p style={{ fontWeight: 700 }}>No events yet.</p>
              <p style={{ fontSize: '13px', marginTop: '4px' }}>
                Use "Create New Event" in the sidebar to publish your first event.
              </p>
            </div>
          ) : (
            <div className="events-list">
              {events.map((ev) => {
                const pct = getCapacityPct(ev);
                const isFull = ev.registeredCount >= ev.maxCapacity;
                const isCancelled = ev.status === 'cancelled';
                const isPast = new Date(ev.date) < new Date();

                return (
                  <div key={ev._id} className="event-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                          <h3 className="event-title">{ev.title}</h3>
                          <span
                            className={`pill ${
                              isCancelled
                                ? 'pill-status-cancelled'
                                : isPast
                                ? 'pill-category'
                                : isFull
                                ? 'pill-status-full'
                                : 'pill-status-open'
                            }`}
                          >
                            {isCancelled ? 'Cancelled' : isPast ? 'Concluded' : isFull ? 'Full' : 'Active'}
                          </span>
                          <span className="pill pill-category">{ev.category}</span>
                        </div>
                        <div className="event-meta">
                          <div className="meta-item">
                            <Calendar size={14} color="#64748b" />
                            <span>{new Date(ev.date).toLocaleString()}</span>
                          </div>
                          <div className="meta-item">
                            <MapPin size={14} color="#64748b" />
                            <span>{ev.venue}</span>
                          </div>
                          <div className="meta-item">
                            <Users size={14} color="#64748b" />
                            <span>
                              {ev.registeredCount} / {ev.maxCapacity} registered
                            </span>
                          </div>
                        </div>

                        {/* Capacity progress */}
                        <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div className="progress-bar-bg" style={{ width: '160px' }}>
                            <div
                              className={`progress-bar-fill ${pct >= 100 ? 'full' : pct >= 80 ? 'warning' : ''}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
                            {pct}% filled
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div style={{ display: 'flex', gap: '8px', flexShrink: 0, flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-secondary"
                          onClick={() => loadAttendees(ev)}
                          title="View Attendees"
                        >
                          <Eye size={15} />
                          <span>Attendees ({ev.registeredCount})</span>
                        </button>
                        {!isCancelled && !isPast && (
                          <button
                            className="btn btn-danger"
                            onClick={() => handleCancelEvent(ev._id, ev.title)}
                          >
                            <XCircle size={15} />
                            <span>Cancel Event</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Attendees View */}
      {view === 'attendees' && selectedEvent && (
        <>
          <div
            style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '14px',
              padding: '16px 20px',
              marginBottom: '20px'
            }}
          >
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#1e40af' }}>
              {selectedEvent.title}
            </h3>
            <div style={{ display: 'flex', gap: '20px', marginTop: '6px', fontSize: '13px', color: '#3b82f6', flexWrap: 'wrap' }}>
              <span>
                <MapPin size={13} style={{ display: 'inline', marginRight: '4px' }} />
                {selectedEvent.venue}
              </span>
              <span>
                <Calendar size={13} style={{ display: 'inline', marginRight: '4px' }} />
                {new Date(selectedEvent.date).toLocaleString()}
              </span>
              <span>
                <Users size={13} style={{ display: 'inline', marginRight: '4px' }} />
                {selectedEvent.registeredCount} / {selectedEvent.maxCapacity} registered
              </span>
            </div>
          </div>

          {/* Search bar for attendees */}
          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
            <div className="search-box" style={{ flex: 1 }}>
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search attendees by name, email, or student ID..."
                value={attendeeSearch}
                onChange={(e) => setAttendeeSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchAttendees()}
              />
            </div>
            <button className="btn btn-primary" onClick={searchAttendees}>
              <Search size={15} />
              Search
            </button>
            {attendeeSearch && (
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setAttendeeSearch('');
                  loadAttendees(selectedEvent);
                }}
              >
                Clear
              </button>
            )}
          </div>

          {attendeesLoading ? (
            <p style={{ textAlign: 'center', color: '#64748b', padding: '40px' }}>
              Loading attendees...
            </p>
          ) : attendees.length === 0 ? (
            <div
              style={{
                background: '#fff',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                padding: '50px',
                textAlign: 'center',
                color: '#64748b'
              }}
            >
              <Users size={36} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
              <p style={{ fontWeight: 700 }}>No registered attendees found</p>
              {attendeeSearch && (
                <p style={{ fontSize: '13px', marginTop: '4px' }}>
                  No results for "{attendeeSearch}". Try a different search term.
                </p>
              )}
            </div>
          ) : (
            <div
              style={{
                background: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: '16px',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  padding: '14px 20px',
                  borderBottom: '1px solid #f1f5f9',
                  background: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                  Registered Students ({attendees.length})
                </span>
              </div>
              <div>
                {attendees.map((reg, idx) => (
                  <div
                    key={reg._id}
                    style={{
                      padding: '14px 20px',
                      borderBottom: idx < attendees.length - 1 ? '1px solid #f1f5f9' : 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          background: '#eff6ff',
                          color: '#2563eb',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '14px',
                          flexShrink: 0
                        }}
                      >
                        {(reg.student?.name || 'U').substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>
                          {reg.student?.name || 'Unknown Student'}
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                          {reg.student?.email}
                          {reg.student?.studentId && ` • ID: ${reg.student.studentId}`}
                          {reg.student?.department && ` • ${reg.student.department}`}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span
                        className={`pill ${
                          reg.status === 'cancelled' ? 'pill-status-cancelled' : 'pill-status-open'
                        }`}
                      >
                        {reg.status}
                      </span>
                      <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                        {new Date(reg.registeredAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
