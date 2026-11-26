import { DEMO_TOKEN, deactivateBrowserDemo, isBrowserDemoActive } from "./demoStore";

const TOKEN_KEY = "resume-analyzer-token";
const DEMO_TOKEN_SESSION_KEY = "resume-analyzer-demo-session-token";
export const AUTH_CHANGED_EVENT = "resume-analyzer-auth-changed";

function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

export function getToken() {
  const realToken = localStorage.getItem(TOKEN_KEY);
  if (realToken && realToken !== DEMO_TOKEN) {
    return realToken;
  }
  if (realToken === DEMO_TOKEN) {
    localStorage.removeItem(TOKEN_KEY);
  }
  try {
    const demoToken = sessionStorage.getItem(DEMO_TOKEN_SESSION_KEY);
    if (demoToken === DEMO_TOKEN && isBrowserDemoActive()) {
      return DEMO_TOKEN;
    }
  } catch {
    // Ignore restricted sessionStorage access
  }
  return null;
}

export function saveToken(token) {
  if (token === DEMO_TOKEN) {
    localStorage.removeItem(TOKEN_KEY);
    try {
      sessionStorage.setItem(DEMO_TOKEN_SESSION_KEY, DEMO_TOKEN);
    } catch {
      // Ignore
    }
  } else {
    try {
      sessionStorage.removeItem(DEMO_TOKEN_SESSION_KEY);
    } catch {
      // Ignore
    }
    deactivateBrowserDemo();
    localStorage.setItem(TOKEN_KEY, token);
  }
  notifyAuthChanged();
}

export function clearToken() {
  deactivateBrowserDemo();
  localStorage.removeItem(TOKEN_KEY);
  try {
    sessionStorage.removeItem(DEMO_TOKEN_SESSION_KEY);
  } catch {
    // Ignore
  }
  notifyAuthChanged();
}

export function isAuthenticated() {
  return Boolean(getToken());
}
