import { DEMO_TOKEN, deactivateBrowserDemo } from "./demoStore";

const TOKEN_KEY = "resume-analyzer-token";
export const AUTH_CHANGED_EVENT = "resume-analyzer-auth-changed";

function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  if (token !== DEMO_TOKEN) {
    deactivateBrowserDemo();
  }
  localStorage.setItem(TOKEN_KEY, token);
  notifyAuthChanged();
}

export function clearToken() {
  deactivateBrowserDemo();
  localStorage.removeItem(TOKEN_KEY);
  notifyAuthChanged();
}

export function isAuthenticated() {
  return Boolean(getToken());
}
