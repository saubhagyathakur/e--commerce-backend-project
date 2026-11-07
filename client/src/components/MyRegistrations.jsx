import React, { useState, useEffect } from 'react';
import {
  Calendar,
  MapPin,
  Clock,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Trash2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function MyRegistrations({ showToast, onSelectEvent }) {
  const { token } = useAuth();
  const [registrations, setRegistrations] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [filter, setFilter] = useState('all'); // all, registered, cancelled

  const loadRegistrations = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/registrations/my?status=${filter}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setRegistrations(data.registrations || []);
        setStats(data.stats);
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to load registrations', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadRegistrations();
    }
  }, [token, filter]);

  const handleCancelRegistration = async (registrationId, eventTitle) => {
    if (!window.confirm(`Are you sure you want to cancel your registration for "${eventTitle}"? Your seat will be made available to other students.`)) {
      return;
    }

    try {
      setCancellingId(registrationId);
      const res = await fetch(`/api/registrations/${registrationId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();

      if (!res.ok) {
        showToast(data.message || 'Failed to cancel registration', 'error');
        return;
      }

      showToast('Registration cancelled. Seat released.', 'success');
      loadRegistrations();
    } catch (err) {
      showToast('Error cancelling registration', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="content-body">
      <div className="page-header">
        <h1 className="page-title">My Registered Events</h1>
        <p className="page-subtitle">
          Manage your participation and event schedule. You can cancel registrations anytime before the event starts.
        </p>
      </div>

      {stats && (
        <div style={{ display: 'flex', gap: '14px', marginBottom: '24px', flexWrap: 'wrap' }}>
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <CheckCircle2 color="#10b981" size={24} />
            <div>
              <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>
                ACTIVE REGISTRATIONS
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{stats.registeredEvents}</div>
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <Clock color="#f97316" size={24} />
            <div>
              <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>
                UPCOMING EVENTS
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{stats.upcomingEvents}</div>
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '14px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <Calendar color="#2563eb" size={24} />
            <div>
              <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700 }}>
                COMPLETED EVENTS
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{stats.completedEvents}</div>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        <button
          className={`btn ${filter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        <button
          className={`btn ${filter === 'registered' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setFilter('registered')}
        >
          Active ({stats?.registeredEvents || 0})
        </button>
        <button
          className={`btn ${filter === 'cancelled' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setFilter('cancelled')}
        >
          Cancelled
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
          Loading your registrations...
        </div>
      ) : registrations.length === 0 ? (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '50px 20px',
            textAlign: 'center'
          }}
        >
          <Calendar size={40} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#334155' }}>
            No registrations found
          </h3>
          <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
            Browse upcoming campus events to register and join workshops!
          </p>
        </div>
      ) : (
        <div className="events-list">
          {registrations.map((reg) => {
            const ev = reg.event;
            if (!ev) return null;

            const isCancelled = reg.status === 'cancelled';
            const isPast = new Date(ev.date) < new Date();

            return (
              <div key={reg._id} className="event-card">
                <div className="event-header">
                  <div className="event-main-info">
                    <div className="event-title-row">
                      <h3
                        className="event-title"
                        style={{ cursor: 'pointer' }}
                        onClick={() => onSelectEvent(ev)}
                      >
                        {ev.title}
                      </h3>
                      <span
                        className={`pill ${
                          isCancelled
                            ? 'pill-status-cancelled'
                            : isPast
                            ? 'pill-category'
                            : 'pill-status-open'
                        }`}
                      >
                        {isCancelled ? 'Cancelled' : isPast ? 'Completed' : 'Confirmed'}
                      </span>
                    </div>

                    <p className="event-desc">{ev.description}</p>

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
                        <Clock size={14} color="#64748b" />
                        <span>
                          Registered on {new Date(reg.registeredAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="event-footer">
                  <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                    Organizer:{' '}
                    <strong style={{ color: '#334155' }}>
                      {ev.createdBy?.name || 'College Department'}
                    </strong>
                  </div>

                  <div>
                    {!isCancelled && !isPast && (
                      <button
                        className="btn btn-danger"
                        disabled={cancellingId === reg._id}
                        onClick={() => handleCancelRegistration(reg._id, ev.title)}
                      >
                        <Trash2 size={14} />
                        <span>
                          {cancellingId === reg._id ? 'Cancelling...' : 'Cancel Registration'}
                        </span>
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
