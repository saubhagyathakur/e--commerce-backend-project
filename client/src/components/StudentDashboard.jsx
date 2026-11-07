import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Award,
  Clock,
  Sparkles,
  MapPin,
  Search,
  CheckCircle2,
  Users,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function StudentDashboard({ onSelectEvent, showToast }) {
  const { user, token } = useAuth();
  const [stats, setStats] = useState({
    registeredEvents: 5,
    completedEvents: 12,
    learningHours: 48,
    certificates: 8
  });
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedTimeframe, setSelectedTimeframe] = useState('upcoming');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const categories = ['All', 'Technology', 'Cultural', 'Sports', 'Workshop', 'Academic'];

  // Load student dashboard stats & events
  const loadDashboardData = async () => {
    try {
      setLoading(true);

      // Fetch stats
      if (token) {
        const statsRes = await fetch('/api/dashboard/student', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const statsData = await statsRes.json();
        if (statsData.success && statsData.stats) {
          setStats(statsData.stats);
        }
      }

      // Fetch events
      let url = `/api/events?timeframe=${selectedTimeframe}`;
      if (selectedCategory !== 'All') {
        url += `&category=${selectedCategory}`;
      }
      if (search.trim()) {
        url += `&search=${encodeURIComponent(search.trim())}`;
      }

      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const eventsRes = await fetch(url, { headers });
      const eventsData = await eventsRes.json();
      if (eventsData.success) {
        setEvents(eventsData.events || []);
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [token, selectedCategory, selectedTimeframe, search]);

  const handleRegister = async (eventId, e) => {
    e.stopPropagation();
    if (!token) {
      showToast('Please sign in to register for events', 'error');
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

      showToast('Successfully registered for the event!', 'success');
      loadDashboardData();
    } catch (err) {
      showToast('Network error while registering', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const getCategoryBadgeClass = (cat) => {
    const c = (cat || '').toLowerCase();
    if (c.includes('tech')) return '';
    if (c.includes('cultur')) return 'cultural';
    if (c.includes('work')) return 'workshop';
    if (c.includes('sport')) return 'sports';
    return '';
  };

  const getCategoryInitials = (cat) => {
    const c = (cat || 'Technology').toUpperCase();
    return c.substring(0, 2);
  };

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="content-body">
      {/* Page Header */}
      <div className="page-header">
        <h1 className="page-title">Student Dashboard</h1>
        <p className="page-subtitle">
          Welcome back, <strong style={{ color: '#0f172a' }}>{user?.name || 'Student'}</strong>!
          Manage your events and activities.
        </p>
      </div>

      {/* 4 Stat Cards matching the PDF mockup */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-info">
            <span className="stat-label">Registered Events</span>
            <span className="stat-value">{stats.registeredEvents}</span>
          </div>
          <div className="stat-icon icon-blue">
            <Calendar size={22} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <span className="stat-label">Completed Events</span>
            <span className="stat-value">{stats.completedEvents}</span>
          </div>
          <div className="stat-icon icon-green">
            <CheckCircle2 size={22} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <span className="stat-label">Learning Hours</span>
            <span className="stat-value">{stats.learningHours}h</span>
          </div>
          <div className="stat-icon icon-orange">
            <Clock size={22} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <span className="stat-label">Certificates</span>
            <span className="stat-value">{stats.certificates}</span>
          </div>
          <div className="stat-icon icon-purple">
            <Award size={22} />
          </div>
        </div>
      </div>

      {/* Hero Banner matching the PDF mockup */}
      <div className="hero-banner">
        <h2 className="hero-title">Discover Amazing Events!</h2>
        <p className="hero-desc">
          Expand your knowledge and connect with fellow students across technical workshops,
          cultural festivals, hackathons, and sports tournaments.
        </p>
        <div className="hero-tags">
          <span className="hero-tag">🔥 3 New Events This Week</span>
          <span className="hero-tag">⚡ Trending Now</span>
          <span className="hero-tag">🎯 Certified Workshops</span>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="filters-bar">
        <div className="search-box">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Search events by title, venue, or keywords..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={{ fontWeight: 600, color: '#334155' }}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>

          <select
            value={selectedTimeframe}
            onChange={(e) => setSelectedTimeframe(e.target.value)}
            style={{ fontWeight: 600, color: '#334155' }}
          >
            <option value="upcoming">Upcoming Events</option>
            <option value="past">Past Events</option>
            <option value="all">All Timelines</option>
          </select>
        </div>
      </div>

      {/* Featured Events List */}
      <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
          {selectedTimeframe === 'past' ? 'Past Events Archive' : 'Featured Events'}
        </h2>
        <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 600 }}>
          Showing {events.length} event{events.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
          Loading events...
        </div>
      ) : events.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '60px 20px',
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0'
          }}
        >
          <AlertCircle size={40} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#334155' }}>
            No events found matching your criteria
          </h3>
          <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
            Try clearing filters or search term to see more events.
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

            let meterClass = '';
            if (capacityRatio >= 1) meterClass = 'full';
            else if (capacityRatio >= 0.8) meterClass = 'warning';

            return (
              <div
                key={event._id}
                className="event-card"
                onClick={() => onSelectEvent(event)}
                style={{ cursor: 'pointer' }}
              >
                <div className="event-header">
                  <div className={`event-icon-badge ${getCategoryBadgeClass(event.category)}`}>
                    {getCategoryInitials(event.category)}
                  </div>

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
                      {event.createdBy?.name && (
                        <div className="meta-item">
                          <Users size={14} color="#64748b" />
                          <span>by {event.createdBy.name}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="event-pills">
                  <span className="pill pill-category">{event.category}</span>
                  <span className="pill pill-level">{event.level || 'All Levels'}</span>
                  <span className="pill pill-rating">★ {event.rating || '4.8'}</span>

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
                    <span className="pill pill-status-open">
                      {event.availableSeats} seats left
                    </span>
                  )}
                </div>

                <div className="event-footer">
                  <div className="event-stats">
                    <div className="capacity-meter">
                      <div className="progress-bar-bg">
                        <div
                          className={`progress-bar-fill ${meterClass}`}
                          style={{ width: `${Math.min(100, Math.round(capacityRatio * 100))}%` }}
                        />
                      </div>
                      <span style={{ fontWeight: 700, color: '#334155' }}>
                        {event.registeredCount}/{event.maxCapacity}
                      </span>
                      <span>registered</span>
                    </div>

                    <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                      Deadline: {new Date(event.registrationDeadline).toLocaleDateString()}
                    </span>
                  </div>

                  <div>
                    {event.isRegistered ? (
                      <button
                        className="btn btn-secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(event);
                        }}
                      >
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
                          : 'Event Full'}
                      </button>
                    ) : (
                      <button
                        className="btn btn-primary"
                        disabled={actionLoadingId === event._id}
                        onClick={(e) => handleRegister(event._id, e)}
                      >
                        {actionLoadingId === event._id ? 'Registering...' : 'Register Now'}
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
