import React, { createContext, useContext, useState, useEffect } from 'react';
import { AuthService, normalizeRole } from '../firebase/auth';
import { isFirebaseConfigured, isDemoMode } from '../firebase/config';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = AuthService.onStateChange((user) => {
      setCurrentUser(user);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = async (email, password) => {
    const user = await AuthService.login(email, password);
    setCurrentUser(user);
    return user;
  };

  const register = async (email, password, displayName, role) => {
    const user = await AuthService.register(email, password, displayName, role);
    setCurrentUser(user);
    return user;
  };

  const guestLogin = async (name, role = 'child') => {
    const user = await AuthService.guestLogin(name, role);
    setCurrentUser(user);
    return user;
  };

  /**
   * Switches UI mode ('child' | 'caregiver') strictly within the authenticated user's own uid.
   * Never mutates uid or primaryRole and never grants cross-user access.
   */
  const switchRole = (newRole) => {
    if (!currentUser) return;
    const safeRole = normalizeRole(newRole);
    const updated = {
      ...currentUser,
      role: safeRole
    };
    setCurrentUser(updated);
    AuthService.persistViewRole(currentUser, safeRole).catch(() => {});
  };

  const logout = async () => {
    await AuthService.logout();
    setCurrentUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        loading,
        isFirebaseConfigured,
        isDemoMode,
        login,
        register,
        guestLogin,
        switchRole,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
