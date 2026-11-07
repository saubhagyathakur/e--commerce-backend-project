import React from 'react';
import { Bell, Sparkles, SwitchCamera } from 'lucide-react';
import { useAuth, PRESET_USERS } from '../context/AuthContext';

export default function TopBar({ onOpenAuthModal }) {
  const { user, switchAccount } = useAuth();

  const handleSelectPreset = async (e) => {
    const email = e.target.value;
    const target = PRESET_USERS.find((p) => p.email === email);
    if (target) {
      await switchAccount(target.email, target.password);
    }
  };

  return (
    <header className="top-bar">
      {/* Quick Account Switcher for effortless multi-role evaluation */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div className="account-switcher">
          <SwitchCamera size={14} color="#2563eb" />
          <span>Switch Persona:</span>
          <select
            value={user?.email || ''}
            onChange={handleSelectPreset}
            style={{
              padding: '2px 8px',
              border: 'none',
              background: '#ffffff',
              borderRadius: '12px',
              fontSize: '12px',
              fontWeight: 600,
              color: '#1e293b'
            }}
          >
            {PRESET_USERS.map((preset) => (
              <option key={preset.email} value={preset.email}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            color: '#10b981',
            background: '#ecfdf5',
            padding: '4px 10px',
            borderRadius: '16px',
            fontWeight: 600
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#10b981'
            }}
          />
          API Connected
        </div>

        <button
          className="btn btn-secondary"
          style={{ padding: '8px', borderRadius: '50%' }}
          title="Notifications"
        >
          <Bell size={18} color="#64748b" />
        </button>

        {!user && (
          <button className="btn btn-primary" onClick={onOpenAuthModal}>
            Sign In
          </button>
        )}
      </div>
    </header>
  );
}
