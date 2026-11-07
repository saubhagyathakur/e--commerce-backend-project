import React, { useState } from 'react';
import { X, Lock, Mail, User, Shield, GraduationCap, Building } from 'lucide-react';
import { useAuth, PRESET_USERS } from '../context/AuthContext';

export default function AuthModal({ isOpen, onClose, showToast }) {
  const { login, register, switchAccount } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'student',
    department: 'Computer Science',
    studentId: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        await login(formData.email, formData.password);
        showToast('Logged in successfully!', 'success');
      } else {
        await register(formData);
        showToast('Account created successfully!', 'success');
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (preset) => {
    setLoading(true);
    try {
      await switchAccount(preset.email, preset.password);
      showToast(`Logged in as ${preset.label}`, 'success');
      onClose();
    } catch (err) {
      setError(err.message || 'Quick login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{isLogin ? 'Sign In to Mohandas Events' : 'Create New Account'}</h2>
            <p style={{ fontSize: '12.5px', color: '#64748b', marginTop: '2px' }}>
              {isLogin ? 'Enter your credentials or choose a quick demo account' : 'Register as a student, organizer, or admin'}
            </p>
          </div>
          <button onClick={onClose} className="btn btn-secondary" style={{ padding: '6px', borderRadius: '50%' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                padding: '10px 14px',
                fontSize: '13px',
                color: '#b91c1c'
              }}
            >
              {error}
            </div>
          )}

          {/* Quick Demo Switcher */}
          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569', marginBottom: '8px', textTransform: 'uppercase' }}>
              ⚡ 1-Click Quick Demo Accounts
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {PRESET_USERS.map((p) => (
                <button
                  key={p.email}
                  type="button"
                  onClick={() => handleQuickLogin(p)}
                  className="btn btn-secondary"
                  style={{
                    justifyContent: 'space-between',
                    fontSize: '12px',
                    padding: '6px 12px',
                    background: '#ffffff'
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{p.label}</span>
                  <span
                    style={{
                      fontSize: '10.5px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      background: p.role === 'admin' ? '#fee2e2' : p.role === 'organizer' ? '#eff6ff' : '#ecfdf5',
                      color: p.role === 'admin' ? '#b91c1c' : p.role === 'organizer' ? '#1d4ed8' : '#047857'
                    }}
                  >
                    {p.role}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '6px 0' }}>
            <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
            <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>OR USE CREDENTIALS</span>
            <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {!isLogin && (
              <>
                <div className="form-group">
                  <label>Full Name</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      name="name"
                      type="text"
                      placeholder="e.g. John Doe"
                      value={formData.name}
                      onChange={handleChange}
                      required
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Role</label>
                  <select name="role" value={formData.role} onChange={handleChange} style={{ width: '100%' }}>
                    <option value="student">Student (Register & Participate in Events)</option>
                    <option value="organizer">Organizer (Create & Manage Events)</option>
                    <option value="admin">Administrator (Full Access)</option>
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Department</label>
                    <input
                      name="department"
                      type="text"
                      placeholder="e.g. Computer Science"
                      value={formData.department}
                      onChange={handleChange}
                    />
                  </div>
                  {formData.role === 'student' && (
                    <div className="form-group">
                      <label>Student ID (Optional)</label>
                      <input
                        name="studentId"
                        type="text"
                        placeholder="e.g. CS2026-001"
                        value={formData.studentId}
                        onChange={handleChange}
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="form-group">
              <label>Email Address</label>
              <input
                name="email"
                type="email"
                placeholder="name@college.edu"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label>Password (min 6 characters)</label>
              <input
                name="password"
                type="password"
                placeholder="••••••••"
                value={formData.password}
                onChange={handleChange}
                required
                minLength={6}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', padding: '10px', marginTop: '6px', fontSize: '14px' }}
            >
              {loading ? 'Processing...' : isLogin ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div style={{ textAlign: 'center', fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
            {isLogin ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin);
                setError('');
              }}
              style={{ color: '#2563eb', fontWeight: 700 }}
            >
              {isLogin ? 'Sign Up' : 'Sign In'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
