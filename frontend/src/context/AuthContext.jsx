import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AUTH_CHANGED_EVENT, clearToken, getToken, saveToken } from "../lib/auth";
import { API_BASE_URL, apiRequest } from "../lib/api";
import { activateBrowserDemo, isBrowserDemoActive, isBrowserDemoToken } from "../lib/demoStore";

const DEMO_REQUEST_TIMEOUT_MS = 3500;
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getToken());
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoadingUser, setIsLoadingUser] = useState(false);

  const login = useCallback((nextToken) => {
    saveToken(nextToken);
    setToken(nextToken);
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setToken(null);
    setCurrentUser(null);
  }, []);

  const loginDemo = useCallback(async () => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), DEMO_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/demo`, {
        method: "POST",
        signal: controller.signal,
      });
      if (response.ok) {
        const payload = await response.json();
        const data = payload && typeof payload === "object" && "data" in payload ? payload.data : payload;
        if (data?.access_token) {
          saveToken(data.access_token);
          setToken(data.access_token);
          if (data.user) {
            setCurrentUser(data.user);
          }
          return { mode: "backend", user: data.user || null };
        }
      }
    } catch {
      // Fall back transparently to isolated browser sandbox when backend is offline or unreachable
    } finally {
      window.clearTimeout(timeoutId);
    }

    const sandbox = activateBrowserDemo();
    saveToken(sandbox.access_token);
    setToken(sandbox.access_token);
    setCurrentUser(sandbox.user);
    return { mode: "browser-sandbox", user: sandbox.user };
  }, []);

  useEffect(() => {
    function syncAuthState() {
      setToken(getToken());
    }

    window.addEventListener("storage", syncAuthState);
    window.addEventListener(AUTH_CHANGED_EVENT, syncAuthState);
    return () => {
      window.removeEventListener("storage", syncAuthState);
      window.removeEventListener(AUTH_CHANGED_EVENT, syncAuthState);
    };
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    if (!getToken()) {
      setCurrentUser(null);
      return null;
    }

    setIsLoadingUser(true);

    try {
      const user = await apiRequest("/auth/me");
      setCurrentUser(user);
      return user;
    } catch (error) {
      setCurrentUser(null);
      return null;
    } finally {
      setIsLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setCurrentUser(null);
      setIsLoadingUser(false);
      return;
    }

    refreshCurrentUser();
  }, [refreshCurrentUser, token]);

  const isBrowserDemo = Boolean(token && isBrowserDemoToken(token) && isBrowserDemoActive());

  const value = useMemo(
    () => ({
      token,
      isAuthenticated: Boolean(token),
      isBrowserDemo,
      currentUser,
      isLoadingUser,
      login,
      loginDemo,
      logout,
      refreshCurrentUser,
    }),
    [currentUser, isBrowserDemo, isLoadingUser, login, loginDemo, logout, refreshCurrentUser, token],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
}
