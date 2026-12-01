import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  UserRole,
  type ApiResponse,
  type AuthResponseData,
  type AuthState,
  type User,
} from '@/types';
import {
  api,
  clearStoredAuth,
  getStoredToken,
  setStoredToken,
  USER_STORAGE_KEY,
} from '@/utils/api';

const ZONAL_ROLES = new Set<string>([
  UserRole.ZONAL_OFFICER,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.VERIFIER,
]);

const ADMIN_ROLES = new Set<string>([UserRole.SUPER_ADMIN, UserRole.ADMIN]);

export function isZonalRole(role?: string | null): boolean {
  return Boolean(role && ZONAL_ROLES.has(role));
}

export function isAdminRole(role?: string | null): boolean {
  return Boolean(role && ADMIN_ROLES.has(role));
}

export function getDashboardPathForRole(role?: string | null): string {
  if (!role) return '/auth/citizen';
  if (role === UserRole.CITIZEN) return '/citizen';
  if (role === UserRole.DRIVER) return '/driver';
  if (isZonalRole(role)) return '/zonal';
  if (isAdminRole(role)) return '/admin';
  return '/auth/citizen';
}

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

function writeStoredUser(user: User | null): void {
  try {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<User>;
  googleLogin: (credential?: string) => Promise<User>;
  loginWithGoogle: (credential?: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  isCitizen: () => boolean;
  isDriver: () => boolean;
  isZonal: () => boolean;
  isAdmin: () => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(() =>
    getStoredToken() ? readStoredUser() : null
  );
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    Boolean(getStoredToken())
  );

  const persistSession = useCallback((nextToken: string, nextUser: User) => {
    setStoredToken(nextToken);
    writeStoredUser(nextUser);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    const currentToken = getStoredToken();
    if (!currentToken) {
      clearSession();
      return null;
    }

    try {
      const response = await api.get<ApiResponse<{ user: User }>>('/auth/me');
      const fetchedUser = response.data?.user;

      if (!fetchedUser) {
        clearSession();
        return null;
      }

      writeStoredUser(fetchedUser);
      setToken(currentToken);
      setUser(fetchedUser);
      return fetchedUser;
    } catch {
      clearSession();
      return null;
    }
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;

    const bootstrapSession = async () => {
      const storedToken = getStoredToken();
      if (!storedToken) {
        if (!cancelled) {
          setIsLoading(false);
        }
        return;
      }

      try {
        const response = await api.get<ApiResponse<{ user: User }>>('/auth/me');
        const fetchedUser = response.data?.user;

        if (!cancelled) {
          if (fetchedUser) {
            writeStoredUser(fetchedUser);
            setToken(storedToken);
            setUser(fetchedUser);
          } else {
            clearSession();
          }
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const response = await api.post<ApiResponse<AuthResponseData>>(
        '/auth/login',
        { email: email.trim(), password }
      );

      if (!response.success || !response.data?.token || !response.data?.user) {
        throw new Error(response.message ?? 'Login failed');
      }

      persistSession(response.data.token, response.data.user);
      return response.data.user;
    },
    [persistSession]
  );

  const googleLogin = useCallback(
    async (credential?: string): Promise<User> => {
      if (!credential || !credential.trim()) {
        throw new Error('Google sign-in credential is required');
      }

      const response = await api.post<ApiResponse<AuthResponseData>>(
        '/auth/google',
        {
          idToken: credential,
          credential,
        }
      );

      if (!response.success || !response.data?.token || !response.data?.user) {
        throw new Error(response.message ?? 'Google authentication failed');
      }

      persistSession(response.data.token, response.data.user);
      return response.data.user;
    },
    [persistSession]
  );

  const logout = useCallback(async (): Promise<void> => {
    const activeToken = getStoredToken();
    clearSession();

    if (activeToken) {
      try {
        await api.post<ApiResponse<null>>('/auth/logout');
      } catch {
        // Stateless JWT logout; local session is already cleared
      }
    }
  }, [clearSession]);

  const isCitizen = useCallback(
    () => user?.role === UserRole.CITIZEN,
    [user]
  );

  const isDriver = useCallback(() => user?.role === UserRole.DRIVER, [user]);

  const isZonal = useCallback(() => isZonalRole(user?.role), [user]);

  const isAdmin = useCallback(() => isAdminRole(user?.role), [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      login,
      googleLogin,
      loginWithGoogle: googleLogin,
      logout,
      refreshUser,
      isCitizen,
      isDriver,
      isZonal,
      isAdmin,
    }),
    [
      user,
      token,
      isLoading,
      login,
      googleLogin,
      logout,
      refreshUser,
      isCitizen,
      isDriver,
      isZonal,
      isAdmin,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export { AuthContext };
export default AuthProvider;
