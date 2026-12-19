import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('expensetrack_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  // Check persistent login on app load
  useEffect(() => {
    const verifyUser = async () => {
      try {
        const { data } = await api.get('/auth/me');
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem('expensetrack_user', JSON.stringify(data.user));
        }
      } catch (err) {
        // Cookie expired or missing
        setUser(null);
        localStorage.removeItem('expensetrack_token');
        localStorage.removeItem('expensetrack_user');
      } finally {
        setLoading(false);
      }
    };

    verifyUser();

    const onSessionExpired = () => {
      setUser(null);
      localStorage.removeItem('expensetrack_user');
    };
    window.addEventListener('auth:session-expired', onSessionExpired);
    return () => window.removeEventListener('auth:session-expired', onSessionExpired);
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    if (data.user) {
      setUser(data.user);
      localStorage.setItem('expensetrack_user', JSON.stringify(data.user));
    }
    return data;
  };

  const register = async (formData) => {
    const { data } = await api.post('/auth/register', formData);
    if (data.user) {
      setUser(data.user);
      localStorage.setItem('expensetrack_user', JSON.stringify(data.user));
    }
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      // Continue client cleanup even if network fails
    } finally {
      setUser(null);
      localStorage.removeItem('expensetrack_user');
    }
  };

  const updateProfile = async (profileData) => {
    const { data } = await api.put('/auth/profile', profileData);
    if (data.user) {
      setUser(data.user);
      localStorage.setItem('expensetrack_user', JSON.stringify(data.user));
    }
    return data;
  };

  const changePassword = async (passwordData) => {
    const { data } = await api.put('/auth/change-password', passwordData);
    return data;
  };

  const updateOpeningBalance = async (openingBalance) => {
    const { data } = await api.put('/auth/opening-balance', { openingBalance });
    if (data.user) {
      setUser(data.user);
      localStorage.setItem('expensetrack_user', JSON.stringify(data.user));
    }
    return data;
  };

  const deleteAccount = async () => {
    await api.delete('/auth/account', { data: { confirmation: 'DELETE' } });
    setUser(null);
    localStorage.removeItem('expensetrack_token');
    localStorage.removeItem('expensetrack_user');
    localStorage.removeItem('expensetrack_privacy_mode');
    localStorage.removeItem('expensetrack_dashboard_prefs');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        updateProfile,
        updateOpeningBalance,
        changePassword,
        deleteAccount,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
