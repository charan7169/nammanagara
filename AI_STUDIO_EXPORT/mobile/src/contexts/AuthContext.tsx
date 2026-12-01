import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { api, registerUnauthorizedHandler } from '../api/client';
import { stopBackgroundLocationTracking } from '../services/locationService';
import { disconnectCollectorSocket } from '../services/socketService';
import {
  clearAuthStorage,
  getStoredToken,
  getStoredUser,
  setApiBaseUrl,
  setStoredToken,
  setStoredUser,
} from '../services/storage';
import type { ApiResponse, AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string, customServerUrl?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(async () => {
    await stopBackgroundLocationTracking();
    disconnectCollectorSocket();
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Ignore network errors during logout
    }
    await clearAuthStorage();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      void stopBackgroundLocationTracking();
      disconnectCollectorSocket();
      setToken(null);
      setUser(null);
    });
  }, []);

  useEffect(() => {
    let mounted = true;

    const restoreSession = async () => {
      try {
        const [savedToken, savedUser] = await Promise.all([
          getStoredToken(),
          getStoredUser(),
        ]);

        if (!savedToken || !savedUser || savedUser.role !== 'driver') {
          await clearAuthStorage();
          return;
        }

        if (mounted) {
          setToken(savedToken);
          setUser(savedUser);
        }

        // Refresh user profile if online; keep cached session if offline
        try {
          const meRes = await api.get<ApiResponse<{ user: AuthUser }>>('/auth/me');
          if (meRes.data?.user && meRes.data.user.role === 'driver' && mounted) {
            setUser(meRes.data.user);
            await setStoredUser(meRes.data.user);
          }
        } catch {
          // Offline or transient error — keep stored session until 401
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    void restoreSession();
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string, customServerUrl?: string) => {
      if (customServerUrl && customServerUrl.trim()) {
        await setApiBaseUrl(customServerUrl.trim());
      }

      const response = await api.post<
        ApiResponse<{ token: string; user: AuthUser }>
      >('/auth/login', {
        email: email.trim(),
        password,
      });

      const loggedUser = response.data?.user;
      const jwt = response.data?.token;

      if (!loggedUser || !jwt) {
        throw new Error('Invalid login response from server');
      }

      if (loggedUser.role !== 'driver') {
        throw new Error(
          'Access denied: this mobile app is restricted to Collector Unit drivers.'
        );
      }

      await Promise.all([setStoredToken(jwt), setStoredUser(loggedUser)]);
      setToken(jwt);
      setUser(loggedUser);
    },
    []
  );

  const value = useMemo(
    () => ({ user, token, isLoading, login, logout }),
    [user, token, isLoading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
