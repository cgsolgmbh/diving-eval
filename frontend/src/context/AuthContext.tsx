/**
 * Auth Context - Manages global auth state (dev mock login or Entra sign-in via Azure App Service)
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { authService, AuthConfig } from '../services/authService';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authMode: 'dev' | 'easyauth';
  /** signed in with Microsoft but no role assigned */
  hasNoAccess: boolean;
  login: (email: string, password?: string) => Promise<void>;
  loginWithMicrosoft: () => void;
  logout: () => void;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [config, setConfig] = useState<AuthConfig>({ mode: 'dev', login_url: '', logout_url: '' });

  useEffect(() => {
    (async () => {
      const cfg = await authService.getConfig();
      setConfig(cfg);
      if (cfg.mode === 'easyauth') {
        try {
          setUser(await authService.fetchMe());
        } catch (err) {
          console.error('Could not load signed-in user', err);
          setUser(null);
        }
      } else {
        setUser(authService.getCurrentUser());
      }
      setIsLoading(false);
    })();
  }, []);

  const login = async (email: string, password?: string) => {
    setIsLoading(true);
    try {
      const result = await authService.login(email, password);
      setUser(result.user);
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithMicrosoft = () => {
    const from = window.location.pathname === '/login' ? '/' : window.location.pathname + window.location.search;
    authService.redirectToMicrosoftLogin(config, from);
  };

  const logout = () => {
    setUser(null);
    authService.logout();
  };

  const hasNoAccess = !!user && (user.role as string) === 'none';

  const hasRole = (...roles: UserRole[]) => (user ? roles.includes(user.role) : false);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user && !hasNoAccess,
        isLoading,
        authMode: config.mode,
        hasNoAccess,
        login,
        loginWithMicrosoft,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
