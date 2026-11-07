import React, { useState, useEffect } from 'react';
import {
  Calendar,
  MapPin,
  Search,
  CheckCircle2,
  Users,
  AlertCircle,
  Filter,
  SlidersHorizontal
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function BrowseEvents({ onSelectEvent, showToast }) {
  const { user, token } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [timeframe, setTimeframe] = useState('all');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const categories = [
    'All',
    'Technology',
    'Cultural',
    'Sports',
    'Workshop',
    'Academic',
    'Career',
    'Social'
  ];

  const fetchEvents = async () => {
    try {
      setLoading(true);
      let query = `?timeframe=${timeframe}`;
      if (category !== 'All') query += `&category=${category}`;
      if (search.trim()) query += `&search=${encodeURIComponent(search.trim())}`;
      if (dateFilter) query += `&date=${dateFilter}`;

      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/events${query}`, { headers });
      const data = await res.json();
      if (data.success) {
        setEvents(data.events || []);
      }
    } catch (err) {
      console.error(err);
      showToast('Error fetching events', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [category, timeframe, dateFilter, token]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchEvents();
  };

  const handleRegister = async (eventId, e) => {
    e.stopPropagation();
    if (!token) {
      showToast('Please sign in to register', 'error');
      return;
    }

    try {
      setActionLoadingId(eventId);
      const res = await fetch(`/api/events/${eventId}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      });
      const data = await res.json();

      if (!res.ok) {
        showToast(data.message || 'Registration failed', 'error');
        return;
      }

      showToast('Registered successfully!', 'success');
      fetchEvents();
    } catch (err) {
      showToast('Network error while registering', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="content-body">
      <div className="page-header">
        <h1 className="page-title">Browse College Events</h1>
        <p className="page-subtitle">
          Search and filter all campus workshops, hackathons, sports events, and cultural programs.
        </p>
      </div>

      {/* Advanced Filter Toolbar */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          padding: '20px',
          marginBottom: '28px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}
      >
        <form onSubmit={handleSearchSubmit}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <div className="search-box" style={{ flex: 2, minWidth: '280px' }}>
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search events by title, description, or venue..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ padding: '0 20px' }}>
              Search
            </button>

            {(search || dateFilter || category !== 'All' || timeframe !== 'all') && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                  setDateFilter('');
                  setTimeframe('all');
                }}
              >
                Reset Filters
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              gap: '14px',
              flexWrap: 'wrap',
              alignItems: 'center',
              paddingTop: '12px',
              borderTop: '1px solid #f1f5f9'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>CATEGORY:</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{ fontSize: '13px' }}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>TIMEFRAME:</span>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                style={{ fontSize: '13px' }}
              >
                <option value="all">All Events</option>
                <option value="upcoming">Upcoming Only</option>
                <option value="past">Past / Concluded Only</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>BY DATE:</span>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                style={{ fontSize: '13px', padding: '6px 10px' }}
              />
            </div>
          </div>
        </form>
      </div>

      {/* Events Results */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
          Available Events ({events.length})
        </h2>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
          Searching events...
        </div>
      ) : events.length === 0 ? (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '60px 20px',
            textAlign: 'center'
          }}
        >
          <AlertCircle size={40} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#334155' }}>
            No matching events found
          </h3>
          <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
            Try broadening your search keywords, clearing date filters, or selecting "All" categories.
          </p>
        </div>
      ) : (
        <div className="events-list">
          {events.map((event) => {
            const isFull = event.registeredCount >= event.maxCapacity;
            const isDeadlinePassed = new Date(event.registrationDeadline) < new Date();
            const isPastEvent = new Date(event.date) < new Date();
            const isCancelled = event.status === 'cancelled';
            const capacityRatio = event.registeredCount / event.maxCapacity;

            return (
              <div
                key={event._id}
                className="event-card"
                onClick={() => onSelectEvent(event)}
                style={{ cursor: 'pointer' }}
              >
                <div className="event-header">
                  <div className="event-main-info">
                    <div className="event-title-row">
                      <h3 className="event-title">{event.title}</h3>
                      {event.isRegistered && (
                        <span
                          style={{
                            background: '#ecfdf5',
                            color: '#059669',
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '12px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <CheckCircle2 size={12} /> Registered
                        </span>
                      )}
                    </div>

                    <p className="event-desc">{event.description}</p>

                    <div className="event-meta">
                      <div className="meta-item">
                        <Calendar size={14} color="#64748b" />
                        <span>{formatDate(event.date)}</span>
                      </div>
                      <div className="meta-item">
                        <MapPin size={14} color="#64748b" />
                        <span>{event.venue}</span>
                      </div>
                      <div className="meta-item">
                        <Users size={14} color="#64748b" />
                        <span>Organized by {event.createdBy?.name || 'Department'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="event-pills">
                  <span className="pill pill-category">{event.category}</span>
                  <span className="pill pill-level">{event.level || 'All Levels'}</span>

                  {isCancelled ? (
                    <span className="pill pill-status-cancelled">Cancelled</span>
                  ) : isPastEvent ? (
                    <span className="pill" style={{ background: '#f1f5f9', color: '#64748b' }}>
                      Concluded
                    </span>
                  ) : isDeadlinePassed ? (
                    <span className="pill pill-status-deadline">Deadline Passed</span>
                  ) : isFull ? (
                    <span className="pill pill-status-full">Full Capacity</span>
                  ) : (
                    <span className="pill pill-status-open">{event.availableSeats} seats left</span>
                  )}
                </div>

                <div className="event-footer">
                  <div className="event-stats">
                    <div className="capacity-meter">
                      <div className="progress-bar-bg">
                        <div
                          className={`progress-bar-fill ${
                            capacityRatio >= 1 ? 'full' : capacityRatio >= 0.8 ? 'warning' : ''
                          }`}
                          style={{ width: `${Math.min(100, Math.round(capacityRatio * 100))}%` }}
                        />
                      </div>
                      <span style={{ fontWeight: 700, color: '#334155' }}>
                        {event.registeredCount}/{event.maxCapacity}
                      </span>
                    </div>

                    <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                      Deadline: {new Date(event.registrationDeadline).toLocaleDateString()}
                    </span>
                  </div>

                  <div>
                    {event.isRegistered ? (
                      <button className="btn btn-secondary" onClick={() => onSelectEvent(event)}>
                        <CheckCircle2 size={15} color="#10b981" />
                        <span>Registered</span>
                      </button>
                    ) : isCancelled || isPastEvent || isDeadlinePassed || isFull ? (
                      <button className="btn btn-secondary" disabled>
                        {isCancelled
                          ? 'Cancelled'
                          : isPastEvent
                          ? 'Concluded'
                          : isDeadlinePassed
                          ? 'Deadline Passed'
                          : 'Full'}
                      </button>
                    ) : (
                      <button
                        className="btn btn-primary"
                        disabled={actionLoadingId === event._id}
                        onClick={(e) => handleRegister(event._id, e)}
                      >
                        {actionLoadingId === event._id ? 'Registering...' : 'Register'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
