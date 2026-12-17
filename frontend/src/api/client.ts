export const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api';
export const CORE_API_BASE = import.meta.env.VITE_CORE_API_URL ?? 'http://localhost:8000/api';
export const WS_BASE = import.meta.env.VITE_WS_URL ?? 'ws://localhost:4000/ws';

function resolveBaseUrl(path: string): string {
  // Real-time room lifecycle stays on Node.js Game Server; Core Platform REST APIs go to FastAPI
  if (path.startsWith('/rooms')) {
    return API_BASE;
  }
  return CORE_API_BASE;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${resolveBaseUrl(path)}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error ?? data.detail ?? `Request failed (${res.status})`);
  }
  return data as T;
}
