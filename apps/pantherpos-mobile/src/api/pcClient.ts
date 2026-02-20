import { createPcClient, type PcStatus } from '@pantherpos/core';
import { getServerIp, getServerPort, getApiKey } from '../storage/serverConfig';

async function getBaseUrl(): Promise<string> {
  const ip = await getServerIp();
  const port = await getServerPort();
  if (!ip) {
    throw new Error('PC server IP not configured. Go to Settings to set it.');
  }
  return `http://${ip}:${port}`;
}

async function getHeaders(): Promise<Record<string, string>> {
  const key = await getApiKey();
  if (!key) return {};
  return {
    'x-pos-key': key,
    'x-pos-secret': key
  };
}

async function handleFetchError(e: any, url: string): Promise<never> {
  const rawMsg = e.message || String(e);
  if (rawMsg.includes('Network request failed')) {
    throw new Error(`Unable to reach PC server at ${url}.
    
Details: ${rawMsg}

Please ensure:
1. Your PC is on the same Wi-Fi network.
2. The PantherPOS PC App is running.
3. The IP Address in Settings is correct.`);
  }
  throw e;
}

async function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number = 5000): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    const result = await fn(controller.signal);
    clearTimeout(id);
    return result;
  } catch (e: any) {
    clearTimeout(id);
    if (e.name === 'AbortError') {
      throw new Error('Connection timed out. Please check if the PC Hub is running and on the same Wi-Fi.');
    }
    throw e;
  }
}

async function authedFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const base = await getBaseUrl();
  const headers = await getHeaders();
  const url = `${base}${path}`;
  try {
    const res = await withTimeout((signal) => fetch(url, {
      ...options,
      headers: {
        ...headers,
        ...(options.headers || {}),
      },
      signal
    }), 10000);
    return res;
  } catch (e: any) {
    await handleFetchError(e, url);
    throw e; // unreachable but satisfies TS
  }
}

const client = createPcClient({
  getBaseUrl,
  getHeaders,
});

export async function pcStatusDirect(ip: string, port: string = '3000', apiKey?: string): Promise<PcStatus> {
  const url = `http://${ip}:${port}`;
  const directClient = createPcClient({
    getBaseUrl: () => url,
    getHeaders: (): Record<string, string> => apiKey ? { 'x-pos-key': apiKey, 'x-pos-secret': apiKey } : {},
  });
  try {
    return await withTimeout((signal) => directClient.status({ signal }), 7000);
  } catch (e: any) {
    await handleFetchError(e, url);
    throw e;
  }
}

export async function pcHeartbeatDirect(ip: string, port: string = '3000'): Promise<boolean> {
  const url = `http://${ip}:${port}/api/heartbeat`;
  try {
    const res = await withTimeout((signal) => fetch(url, { signal }), 3000);
    return res.ok;
  } catch (e) {
    return false;
  }
}

export async function pcHeartbeat(): Promise<boolean> {
  const base = await getBaseUrl();
  const url = `${base}/api/heartbeat`;
  try {
    const res = await withTimeout((signal) => fetch(url, { signal }), 3000);
    return res.ok;
  } catch (e) {
    return false;
  }
}

export async function pcStatus(): Promise<PcStatus> {
  const base = await getBaseUrl();
  try {
    return await withTimeout((signal) => client.status({ signal }), 5000);
  } catch (e: any) {
    await handleFetchError(e, base);
    throw e;
  }
}

export async function pcDbQuery<T = any>(sql: string, params: any[] = []): Promise<T> {
  const base = await getBaseUrl();
  try {
    return await withTimeout((signal) => client.dbQuery<T>(sql, params, { signal }), 10000);
  } catch (e: any) {
    await handleFetchError(e, base);
    throw e;
  }
}

export async function pcLicenseStatus(): Promise<any> {
  const res = await authedFetch('/api/license/status');
  if (!res.ok) throw new Error(`License status failed: ${res.status}`);
  return res.json();
}
export async function pcOpenDrawerTest(): Promise<any> {
  const res = await authedFetch('/api/hardware/open-drawer', { method: 'POST' });
  return res.json();
}
export async function pcScaleReadTest(): Promise<any> {
  const res = await authedFetch('/api/hardware/scale/read-weight');
  return res.json();
}
export async function pcPrintRaw(data: number[]): Promise<any> {
  const res = await authedFetch('/api/print', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  return res.json();
}

export async function pcTallyProxy(xml: string, url?: string): Promise<any> {
  const res = await authedFetch('/api/tally/proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ xml, url }),
  });
  return res.json();
}

export async function pcBackupCreate(): Promise<any> {
  const res = await authedFetch('/api/db/backup/create', { method: 'POST' });
  return res.json();
}

export async function pcBackupList(): Promise<any> {
  const res = await authedFetch('/api/db/backup/list');
  return res.json();
}

export async function pcBackupRestore(filename: string): Promise<any> {
  const res = await authedFetch('/api/db/backup/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename }),
  });
  return res.json();
}

/* ── AI Chatbot ──────────────────────────────────────── */

export async function pcAiChat(message: string): Promise<{
  success: boolean;
  reply?: string;
  action?: string;
  data?: any;
  error?: string;
}> {
  const res = await authedFetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  return res.json();
}

/* ── Dashboard Stats ─────────────────────────────────── */

export async function pcStats(): Promise<any> {
  const res = await authedFetch('/api/stats');
  return res.json();
}

/* ── Notifications ───────────────────────────────────── */

export async function pcNotifications(): Promise<any> {
  const res = await authedFetch('/api/notifications');
  return res.json();
}