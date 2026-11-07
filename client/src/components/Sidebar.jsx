import React from 'react';
import {
  LayoutDashboard,
  Calendar,
  BookmarkCheck,
  PlusCircle,
  Users,
  LogOut,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({ activeTab, setActiveTab, onOpenAuthModal }) {
  const { user, logout } = useAuth();

  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };

  const isStudent = user?.role === 'student';
  const isOrganizer = user?.role === 'organizer' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  return (
    <aside className="sidebar">
      {/* Brand Header matching screenshot */}
      <div className="brand-section">
        <div className="brand-logo">M</div>
        <div>
          <div className="brand-title">Mohandas</div>
          <div className="brand-subtitle">Event System</div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="nav-menu">
        <button
          className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          <LayoutDashboard size={18} />
          <span>Dashboard</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'browse' ? 'active-blue' : ''}`}
          onClick={() => setActiveTab('browse')}
        >
          <Calendar size={18} />
          <span>Browse Events</span>
        </button>

        {isStudent && (
          <button
            className={`nav-item ${activeTab === 'registrations' ? 'active-blue' : ''}`}
            onClick={() => setActiveTab('registrations')}
          >
            <BookmarkCheck size={18} />
            <span>My Registrations</span>
          </button>
        )}

        {isOrganizer && (
          <>
            <div className="nav-heading">Organizer Controls</div>
            <button
              className={`nav-item ${activeTab === 'organizer' ? 'active-blue' : ''}`}
              onClick={() => setActiveTab('organizer')}
            >
              <Users size={18} />
              <span>Manage Events</span>
            </button>
            <button
              className={`nav-item ${activeTab === 'create-event' ? 'active' : ''}`}
              onClick={() => setActiveTab('create-event')}
            >
              <PlusCircle size={18} />
              <span>Create New Event</span>
            </button>
          </>
        )}

        {isAdmin && (
          <>
            <div className="nav-heading">Admin Operations</div>
            <button
              className={`nav-item ${activeTab === 'admin' ? 'active-blue' : ''}`}
              onClick={() => setActiveTab('admin')}
            >
              <ShieldCheck size={18} />
              <span>Admin Console</span>
            </button>
          </>
        )}
      </nav>

      {/* User Section at bottom matching screenshot */}
      {user ? (
        <div className="sidebar-user">
          <div className="user-badge-group">
            <div className="user-avatar">{getInitials(user.name)}</div>
            <div className="user-info">
              <div className="user-name" title={user.name}>
                {user.name}
              </div>
              <span className="user-role-pill">{user.role}</span>
            </div>
          </div>
          <button
            className="btn btn-secondary"
            style={{ padding: '6px', borderRadius: '8px' }}
            title="Log Out"
            onClick={logout}
          >
            <LogOut size={16} color="#64748b" />
          </button>
        </div>
      ) : (
        <div className="sidebar-user" style={{ justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={onOpenAuthModal} style={{ width: '100%' }}>
            <UserCheck size={16} />
            <span>Sign In / Register</span>
          </button>
        </div>
      )}
    </aside>
  );
}
