import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { api, getStoredToken, removeStoredToken, setStoredToken, cleanOrphanStorage } from '../api/client';

export interface User {
  id: string;
  email: string;
  name?: string;
  role: 'ADMIN' | 'USER';
  plan: 'FREE' | 'PRO';
  proExpiresAt?: string | null;
  telegramChatId?: string | null;
  subscription?: any;
  createdAt?: string;
  [key: string]: any;
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<any>;
  loginWithData: (token: string, user: User) => void;
  logout: () => void;
  refreshUser: () => Promise<User | null>;
  updateUser: (updatedFields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [token, setTokenState] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(() => {
    if (typeof window !== 'undefined') {
      const cached = localStorage.getItem('lifeflow_user');
      if (cached) {
        try {
          return JSON.parse(cached);
        } catch {
          localStorage.removeItem('lifeflow_user');
        }
      }
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Validate session on mount with /api/auth/me
  useEffect(() => {
    const currentToken = getStoredToken();
    if (!currentToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    api.getMe()
      .then((res) => {
        if (res && res.user) {
          setUser(res.user);
          localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
        }
      })
      .catch((err) => {
        console.warn('Sesión no válida o expirada:', err.message);
        removeStoredToken();
        localStorage.removeItem('lifeflow_user');
        setUser(null);
        setTokenState(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const login = async (credentials: { email: string; password: string }) => {
    const res = await api.login(credentials);
    localStorage.clear();
    if (res.token) {
      setStoredToken(res.token);
      setTokenState(res.token);
      localStorage.setItem('lifeflow_token', res.token);
    }
    if (res.user) {
      cleanOrphanStorage(res.user.id);
      setUser(res.user);
      localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
    }
    return res;
  };

  const loginWithData = (newToken: string, newUser: User) => {
    localStorage.clear();
    cleanOrphanStorage(newUser.id);
    setStoredToken(newToken);
    setTokenState(newToken);
    localStorage.setItem('lifeflow_token', newToken);
    localStorage.setItem('lifeflow_user', JSON.stringify(newUser));
    setUser(newUser);
  };

  const logout = () => {
    removeStoredToken();
    localStorage.clear();
    setTokenState(null);
    setUser(null);
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== '/login') {
        window.history.pushState({}, '', '/login');
      }
      window.dispatchEvent(new Event('popstate'));
    }
  };

  const refreshUser = async (): Promise<User | null> => {
    try {
      const res = await api.getMe();
      if (res && res.user) {
        setUser(res.user);
        localStorage.setItem('lifeflow_user', JSON.stringify(res.user));
        return res.user;
      }
    } catch {
      // Ignored
    }
    return null;
  };

  const updateUser = (updatedFields: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...updatedFields };
      try {
        localStorage.setItem('lifeflow_user', JSON.stringify(next));
      } catch (e) {
        console.error('Error saving user to localStorage:', e);
      }
      return next;
    });
  };

  const value: AuthContextType = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    login,
    loginWithData,
    logout,
    refreshUser,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
};
