import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { setAuthTokenGetter, setUnauthorizedHandler as setClientUnauthorizedHandler } from "@workspace/api-client-react";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getApiBaseUrl, setUnauthorizedHandler as setMobileUnauthorizedHandler } from "@/utils/api";

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  joinDate: string;
  avatar?: string | null;
  phone?: string | null;
  phoneVerified?: boolean;
  isMarketer?: boolean;
  businessName?: string | null;
  isRegisteredFirm?: boolean;
  firmType?: "business_name" | "registered_company" | null;
  idFront?: string | null;
  idBack?: string | null;
  firmCertRegistration?: string | null;
  firmCertIncorporation?: string | null;
  firmCr12?: string | null;
  firmDirectorIds?: string[];
  businessCertRegistration?: string | null;
  businessPermit?: string | null;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  sessionExpired: boolean;
  login: (token: string, user: User) => Promise<void>;
  updateUser: (user: User) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  isLoading: true,
  sessionExpired: false,
  login: async () => {},
  updateUser: async () => {},
  logout: async () => {},
});

const TOKEN_KEY = "inndos_auth_token";
const USER_KEY = "inndos_auth_user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const tokenRef = useRef<string | null>(null);

  const clearSession = useCallback(async (expired: boolean) => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setSessionExpired(expired);
    queryClient.clear();
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]).catch(() => undefined);
  }, [queryClient]);

  useEffect(() => {
    async function loadAuth() {
      try {
        const [storedToken, storedUser] = await Promise.all([
          AsyncStorage.getItem(TOKEN_KEY),
          AsyncStorage.getItem(USER_KEY),
        ]);
        if (storedToken) {
          let cachedUser: User | null = null;
          try {
            cachedUser = storedUser ? JSON.parse(storedUser) as User : null;
          } catch {
            // The server response below can still restore a valid token's user.
          }
          tokenRef.current = storedToken;
          setToken(storedToken);
          if (cachedUser) setUser(cachedUser);

          const base = getApiBaseUrl();
          if (base) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 8000);
            try {
              const response = await fetch(`${base}/api/auth/me`, {
                headers: { Authorization: `Bearer ${storedToken}` },
                signal: controller.signal,
              });
              if (tokenRef.current !== storedToken) return;
              if (response.status === 401 || response.status === 404) {
                await clearSession(true);
              } else if (response.ok) {
                const currentUser = await response.json() as User;
                if (tokenRef.current !== storedToken) return;
                setUser(currentUser);
                await AsyncStorage.setItem(USER_KEY, JSON.stringify(currentUser));
              }
              // Keep the cached session on server errors or connectivity failures.
            } catch {
              // An offline user should not be signed out because validation could not reach the API.
            } finally {
              clearTimeout(timeout);
            }
          } else if (!cachedUser) {
            await clearSession(false);
          }
        } else if (storedUser) {
          await clearSession(false);
        }
      } catch {
        await clearSession(false);
      } finally {
        setIsLoading(false);
      }
    }
    loadAuth();
  }, [clearSession]);

  useEffect(() => {
    setAuthTokenGetter(() => token);
  }, [token]);

  const handleUnauthorized = useCallback(async (rejectedToken: string) => {
    if (tokenRef.current !== rejectedToken) return;
    await clearSession(true);
  }, [clearSession]);

  useEffect(() => {
    setClientUnauthorizedHandler(handleUnauthorized);
    setMobileUnauthorizedHandler(handleUnauthorized);
    return () => {
      setClientUnauthorizedHandler(null);
      setMobileUnauthorizedHandler(null);
    };
  }, [handleUnauthorized]);

  const login = useCallback(async (newToken: string, newUser: User) => {
    await Promise.all([
      AsyncStorage.setItem(TOKEN_KEY, newToken),
      AsyncStorage.setItem(USER_KEY, JSON.stringify(newUser)),
    ]);
    tokenRef.current = newToken;
    setToken(newToken);
    setUser(newUser);
    setSessionExpired(false);
  }, []);

  const logout = useCallback(async () => {
    await clearSession(false);
  }, [clearSession]);

  const updateUser = useCallback(async (updatedUser: User) => {
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, isLoading, sessionExpired, login, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
