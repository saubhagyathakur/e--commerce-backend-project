import React, { useState } from 'react';
import { X, Calendar, MapPin, Users, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const CATEGORIES = ['Technology', 'Cultural', 'Sports', 'Workshop', 'Academic', 'Career', 'Social', 'Other'];
const LEVELS = ['All Levels', 'Beginner', 'Intermediate', 'Advanced'];

const DEFAULT_STATE = {
  title: '',
  description: '',
  category: 'Technology',
  venue: '',
  date: '',
  registrationDeadline: '',
  maxCapacity: '',
  level: 'All Levels',
  tags: ''
};

export default function CreateEventForm({ showToast, onEventCreated }) {
  const { token } = useAuth();
  const [form, setForm] = useState(DEFAULT_STATE);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Event title is required';
    if (!form.description.trim()) errs.description = 'Description is required';
    if (!form.venue.trim()) errs.venue = 'Venue is required';
    if (!form.date) errs.date = 'Event date is required';
    if (!form.registrationDeadline) errs.registrationDeadline = 'Registration deadline is required';
    if (!form.maxCapacity || isNaN(Number(form.maxCapacity)) || Number(form.maxCapacity) < 1) {
      errs.maxCapacity = 'Maximum capacity must be a positive integer';
    }

    if (form.date && form.registrationDeadline) {
      if (new Date(form.registrationDeadline) > new Date(form.date)) {
        errs.registrationDeadline = 'Deadline cannot be after the event date';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setSubmitting(true);
      const payload = {
        ...form,
        maxCapacity: parseInt(form.maxCapacity, 10),
        tags: form.tags
          ? form.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          : []
      };

      const res = await fetch('/api/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to create event', 'error');
        return;
      }

      showToast(`Event "${data.event.title}" created successfully!`, 'success');
      setForm(DEFAULT_STATE);
      setErrors({});
      if (onEventCreated) onEventCreated(data.event);
    } catch (err) {
      showToast('Network error while creating event', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const FieldError = ({ field }) =>
    errors[field] ? (
      <span style={{ fontSize: '12px', color: '#ef4444', marginTop: '2px' }}>
        {errors[field]}
      </span>
    ) : null;

  return (
    <div className="content-body">
      <div className="page-header">
        <h1 className="page-title">Create New Event</h1>
        <p className="page-subtitle">
          Fill in the details below to publish a new event for students to discover and register.
        </p>
      </div>

      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '18px',
          padding: '32px',
          maxWidth: '800px',
          boxShadow: '0 1px 6px rgba(0,0,0,0.04)'
        }}
      >
        <form onSubmit={handleSubmit}>
          {/* Title */}
          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label>Event Title *</label>
            <input
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="e.g. Blockchain Technology Workshop"
              style={{ borderColor: errors.title ? '#ef4444' : '' }}
            />
            <FieldError field="title" />
          </div>

          {/* Description */}
          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label>Description *</label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={4}
              placeholder="Describe the event, its objectives, and what attendees can expect..."
              style={{
                width: '100%',
                borderColor: errors.description ? '#ef4444' : '',
                resize: 'vertical'
              }}
            />
            <FieldError field="description" />
          </div>

          {/* Category + Level */}
          <div className="form-row" style={{ marginBottom: '20px' }}>
            <div className="form-group">
              <label>Category *</label>
              <select
                name="category"
                value={form.category}
                onChange={handleChange}
                style={{ width: '100%' }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Difficulty Level</label>
              <select
                name="level"
                value={form.level}
                onChange={handleChange}
                style={{ width: '100%' }}
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Venue */}
          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label>
              <MapPin size={14} style={{ display: 'inline', marginRight: '5px' }} />
              Venue *
            </label>
            <input
              name="venue"
              value={form.venue}
              onChange={handleChange}
              placeholder="e.g. Tech Lab A, Main Auditorium, Innovation Center"
              style={{ borderColor: errors.venue ? '#ef4444' : '' }}
            />
            <FieldError field="venue" />
          </div>

          {/* Date + Deadline */}
          <div className="form-row" style={{ marginBottom: '20px' }}>
            <div className="form-group">
              <label>
                <Calendar size={14} style={{ display: 'inline', marginRight: '5px' }} />
                Event Date & Time *
              </label>
              <input
                type="datetime-local"
                name="date"
                value={form.date}
                onChange={handleChange}
                style={{ width: '100%', borderColor: errors.date ? '#ef4444' : '' }}
              />
              <FieldError field="date" />
            </div>
            <div className="form-group">
              <label>
                <Clock size={14} style={{ display: 'inline', marginRight: '5px' }} />
                Registration Deadline *
              </label>
              <input
                type="datetime-local"
                name="registrationDeadline"
                value={form.registrationDeadline}
                onChange={handleChange}
                style={{
                  width: '100%',
                  borderColor: errors.registrationDeadline ? '#ef4444' : ''
                }}
              />
              <FieldError field="registrationDeadline" />
            </div>
          </div>

          {/* Max Capacity */}
          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label>
              <Users size={14} style={{ display: 'inline', marginRight: '5px' }} />
              Maximum Capacity *
            </label>
            <input
              type="number"
              name="maxCapacity"
              value={form.maxCapacity}
              onChange={handleChange}
              placeholder="e.g. 50"
              min="1"
              style={{
                maxWidth: '240px',
                borderColor: errors.maxCapacity ? '#ef4444' : ''
              }}
            />
            <FieldError field="maxCapacity" />
          </div>

          {/* Tags */}
          <div className="form-group" style={{ marginBottom: '28px' }}>
            <label>Tags (optional, comma-separated)</label>
            <input
              name="tags"
              value={form.tags}
              onChange={handleChange}
              placeholder="e.g. AI, Machine Learning, Python, Hackathon"
            />
            <span style={{ fontSize: '12px', color: '#94a3b8', marginTop: '3px' }}>
              Tags help students discover your event more easily.
            </span>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ padding: '11px 28px', fontSize: '14px' }}
            >
              {submitting ? 'Creating Event...' : '+ Publish Event'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setForm(DEFAULT_STATE);
                setErrors({});
              }}
              disabled={submitting}
            >
              Reset Form
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
