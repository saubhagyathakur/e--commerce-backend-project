import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import StudentDashboard from './components/StudentDashboard';
import MyRegistrations from './components/MyRegistrations';
import OrganizerDashboard from './components/OrganizerDashboard';
import CreateEventForm from './components/CreateEventForm';
import BrowseEvents from './components/BrowseEvents';
import EventDetailModal from './components/EventDetailModal';
import AuthModal from './components/AuthModal';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

function AppContent() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const showToast = (message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAuthModal={() => setAuthModalOpen(true)}
      />

      {/* Main Content Area */}
      <div className="main-wrapper">
        <TopBar onOpenAuthModal={() => setAuthModalOpen(true)} />

        <main style={{ flex: 1 }}>
          {activeTab === 'dashboard' && (
            user?.role === 'organizer' ? (
              <OrganizerDashboard
                showToast={showToast}
                onSelectEvent={(ev) => setSelectedEvent(ev)}
              />
            ) : (
              <StudentDashboard
                showToast={showToast}
                onSelectEvent={(ev) => setSelectedEvent(ev)}
              />
            )
          )}

          {activeTab === 'browse' && (
            <BrowseEvents
              showToast={showToast}
              onSelectEvent={(ev) => setSelectedEvent(ev)}
            />
          )}

          {activeTab === 'registrations' && (
            <MyRegistrations
              showToast={showToast}
              onSelectEvent={(ev) => setSelectedEvent(ev)}
            />
          )}

          {activeTab === 'organizer' && (
            <OrganizerDashboard
              showToast={showToast}
              onSelectEvent={(ev) => setSelectedEvent(ev)}
            />
          )}

          {activeTab === 'create-event' && (
            <CreateEventForm
              showToast={showToast}
              onEventCreated={() => setActiveTab('organizer')}
            />
          )}

          {activeTab === 'admin' && (
            <OrganizerDashboard
              showToast={showToast}
              onSelectEvent={(ev) => setSelectedEvent(ev)}
            />
          )}
        </main>
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          showToast={showToast}
          onActionComplete={() => {}}
        />
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        showToast={showToast}
      />

      {/* Floating Toast Alerts */}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            {t.type === 'success' && <CheckCircle2 size={18} />}
            {t.type === 'error' && <AlertTriangle size={18} />}
            {t.type === 'info' && <Info size={18} />}
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              onClick={() => removeToast(t.id)}
              style={{ color: 'white', padding: '2px', display: 'flex' }}
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
