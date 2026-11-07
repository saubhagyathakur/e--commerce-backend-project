import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export const PRESET_USERS = [
  {
    label: 'Student (gandharvkritika44)',
    email: 'gandharvkritika44@college.edu',
    password: 'password123',
    role: 'student'
  },
  {
    label: 'Student (Alex Rivera)',
    email: 'alex.rivera@college.edu',
    password: 'password123',
    role: 'student'
  },
  {
    label: 'Organizer (Dr. Sarah Johnson)',
    email: 'sarah.johnson@college.edu',
    password: 'password123',
    role: 'organizer'
  },
  {
    label: 'Organizer (Cultural Committee)',
    email: 'cultural@college.edu',
    password: 'password123',
    role: 'organizer'
  },
  {
    label: 'Admin (Dean)',
    email: 'admin@college.edu',
    password: 'password123',
    role: 'admin'
  }
];

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('ces_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('ces_token') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const savedToken = localStorage.getItem('ces_token');
      if (savedToken) {
        try {
          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${savedToken}` }
          });
          const data = await res.json();
          if (data.success && data.user) {
            setUser(data.user);
            setToken(savedToken);
          } else {
            logout();
          }
        } catch (err) {
          console.error('Auth verification error:', err);
        }
      } else {
        // Auto-login as primary student gandharvkritika44 on first visit for instant demo
        await switchAccount(PRESET_USERS[0].email, PRESET_USERS[0].password);
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (email, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Login failed');
    }
    setUser(data.user);
    setToken(data.token);
    localStorage.setItem('ces_token', data.token);
    localStorage.setItem('ces_user', JSON.stringify(data.user));
    return data;
  };

  const register = async (userData) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Registration failed');
    }
    setUser(data.user);
    setToken(data.token);
    localStorage.setItem('ces_token', data.token);
    localStorage.setItem('ces_user', JSON.stringify(data.user));
    return data;
  };

  const switchAccount = async (email, password) => {
    try {
      return await login(email, password);
    } catch (err) {
      console.warn('Switch account warning:', err.message);
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('ces_token');
    localStorage.removeItem('ces_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        switchAccount,
        logout,
        isAuthenticated: !!token
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
