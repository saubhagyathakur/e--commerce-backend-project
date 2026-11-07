import React, { useState } from 'react';
import {
  X,
  Calendar,
  MapPin,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  Star,
  Tag
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function EventDetailModal({ event, onClose, showToast, onActionComplete }) {
  const { user, token } = useAuth();
  const [loading, setLoading] = useState(false);

  if (!event) return null;

  const now = new Date();
  const isCancelled = event.status === 'cancelled';
  const isPast = new Date(event.date) < now;
  const isDeadlinePassed = new Date(event.registrationDeadline) < now;
  const isFull = event.registeredCount >= event.maxCapacity;
  const isRegistered = event.isRegistered;

  const canRegister =
    !isCancelled &&
    !isPast &&
    !isDeadlinePassed &&
    !isFull &&
    !isRegistered &&
    user?.role === 'student';

  const handleRegister = async () => {
    if (!token) {
      showToast('Please sign in to register', 'error');
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(`/api/events/${event._id}/register`, {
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
      showToast('Successfully registered!', 'success');
      if (onActionComplete) onActionComplete();
      onClose();
    } catch (err) {
      showToast('Network error while registering', 'error');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = () => {
    if (isCancelled)
      return { label: 'Event Cancelled', cls: 'pill-status-cancelled', icon: <X size={13} /> };
    if (isPast)
      return { label: 'Event Concluded', cls: 'pill-category', icon: <Clock size={13} /> };
    if (isDeadlinePassed)
      return { label: 'Deadline Passed', cls: 'pill-status-deadline', icon: <Clock size={13} /> };
    if (isFull)
      return { label: 'Event Full', cls: 'pill-status-full', icon: <Users size={13} /> };
    return {
      label: `${event.availableSeats ?? event.maxCapacity - event.registeredCount} seats available`,
      cls: 'pill-status-open',
      icon: <CheckCircle2 size={13} />
    };
  };

  const badge = getStatusBadge();
  const capacityPct = Math.min(
    100,
    Math.round((event.registeredCount / event.maxCapacity) * 100)
  );

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 className="modal-title">{event.title}</h2>
              {isRegistered && (
                <span
                  style={{
                    background: '#ecfdf5',
                    color: '#059669',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '3px 9px',
                    borderRadius: '12px'
                  }}
                >
                  ✓ You're Registered
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
              <span className={`pill ${badge.cls}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                {badge.icon} {badge.label}
              </span>
              <span className="pill pill-category">{event.category}</span>
              <span className="pill pill-level">{event.level || 'All Levels'}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="btn btn-secondary"
            style={{ padding: '8px', borderRadius: '50%', flexShrink: 0 }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          {/* Description */}
          <div>
            <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              ABOUT THIS EVENT
            </h4>
            <p style={{ fontSize: '14.5px', lineHeight: '1.6', color: '#334155' }}>
              {event.description}
            </p>
          </div>

          {/* Event Details Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '14px',
              background: '#f8fafc',
              borderRadius: '12px',
              padding: '18px'
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
                EVENT DATE & TIME
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13.5px', fontWeight: 700, color: '#0f172a' }}>
                <Calendar size={16} color="#2563eb" />
                {new Date(event.date).toLocaleString('en-US', {
                  weekday: 'short',
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
                VENUE
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13.5px', fontWeight: 700, color: '#0f172a' }}>
                <MapPin size={16} color="#10b981" />
                {event.venue}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
                REGISTRATION DEADLINE
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13.5px', fontWeight: 700, color: isDeadlinePassed ? '#ef4444' : '#0f172a' }}>
                <Clock size={16} color={isDeadlinePassed ? '#ef4444' : '#f59e0b'} />
                {new Date(event.registrationDeadline).toLocaleString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
                ORGANIZED BY
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13.5px', fontWeight: 700, color: '#0f172a' }}>
                <Users size={16} color="#8b5cf6" />
                {event.createdBy?.name || 'College Department'}
              </div>
            </div>
          </div>

          {/* Capacity Gauge */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>
                Registration Capacity
              </span>
              <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {event.registeredCount} / {event.maxCapacity} ({capacityPct}%)
              </span>
            </div>
            <div className="progress-bar-bg" style={{ width: '100%', height: '10px' }}>
              <div
                className={`progress-bar-fill ${capacityPct >= 100 ? 'full' : capacityPct >= 80 ? 'warning' : ''}`}
                style={{ width: `${capacityPct}%`, height: '100%' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '5px', fontSize: '11.5px', color: '#94a3b8' }}>
              <span>0 seats</span>
              <span>
                {isFull
                  ? '🔴 Fully Booked'
                  : `${event.maxCapacity - event.registeredCount} seats remaining`}
              </span>
              <span>{event.maxCapacity} max</span>
            </div>
          </div>

          {/* Rating */}
          {event.rating && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Star size={16} color="#f59e0b" fill="#f59e0b" />
              <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                {event.rating} Average Rating
              </span>
            </div>
          )}

          {/* Tags */}
          {event.tags && event.tags.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', fontSize: '12px', fontWeight: 700, color: '#94a3b8' }}>
                <Tag size={13} /> TAGS
              </div>
              <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
                {event.tags.map((tag) => (
                  <span key={tag} className="pill pill-category">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Notice boxes for restricted states */}
          {isCancelled && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '12px 16px',
                display: 'flex',
                gap: '10px',
                alignItems: 'flex-start'
              }}
            >
              <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#dc2626', fontSize: '13px' }}>Event Cancelled</strong>
                <p style={{ fontSize: '12.5px', color: '#7f1d1d', marginTop: '2px' }}>
                  This event has been cancelled by the organizer. No registrations are possible.
                </p>
              </div>
            </div>
          )}

          {isDeadlinePassed && !isCancelled && !isPast && (
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '10px',
                padding: '12px 16px',
                display: 'flex',
                gap: '10px',
                alignItems: 'flex-start'
              }}
            >
              <Clock size={18} color="#f59e0b" style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#b45309', fontSize: '13px' }}>Registration Deadline Passed</strong>
                <p style={{ fontSize: '12.5px', color: '#78350f', marginTop: '2px' }}>
                  The registration window for this event has closed. No new registrations are accepted.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {canRegister && (
            <button
              className="btn btn-primary"
              disabled={loading}
              onClick={handleRegister}
              style={{ padding: '10px 24px' }}
            >
              {loading ? 'Registering...' : '🎓 Register for This Event'}
            </button>
          )}
          {isRegistered && (
            <button className="btn btn-success" disabled style={{ padding: '10px 24px' }}>
              <CheckCircle2 size={16} />
              Already Registered
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
