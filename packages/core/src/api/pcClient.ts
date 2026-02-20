export type PcStatus = {
  status: 'online';
  app_name: string;
  version: string;
  hostname: string;
};

export type PcClientConfig = {
  getBaseUrl: () => string | Promise<string>;
  getHeaders?: () => Record<string, string> | Promise<Record<string, string>>;
};

export type PcDbQueryResponse<T> = { success: true; data: T } | { success: false; error: string };

async function resolveBaseUrl(getBaseUrl: PcClientConfig['getBaseUrl']): Promise<string> {
  const b = await getBaseUrl();
  const base = String(b || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('PC baseUrl not configured');
  return base;
}

async function resolveHeaders(getHeaders: PcClientConfig['getHeaders']): Promise<Record<string, string>> {
  if (!getHeaders) return {};
  return await getHeaders();
}

export function createPcClient(config: PcClientConfig) {
  return {
    status: async (options: { signal?: AbortSignal } = {}): Promise<PcStatus> => {
      const base = await resolveBaseUrl(config.getBaseUrl);
      const headers = await resolveHeaders(config.getHeaders);
      const res = await fetch(`${base}/api/status`, { headers, signal: options.signal });
      if (!res.ok) throw new Error(`Status failed: ${res.status}`);
      return (await res.json()) as PcStatus;
    },

    dbQuery: async <T = any>(sql: string, params: any[] = [], options: { signal?: AbortSignal } = {}): Promise<T> => {
      const base = await resolveBaseUrl(config.getBaseUrl);
      const headers = await resolveHeaders(config.getHeaders);
      const res = await fetch(`${base}/api/db/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers
        },
        body: JSON.stringify({ sql, params }),
        signal: options.signal
      });
      const json = (await res.json()) as PcDbQueryResponse<T>;
      if (!res.ok || !json || (json as any).success !== true) {
        const err = (json as any)?.error || `DB query failed: ${res.status}`;
        throw new Error(err);
      }
      return (json as any).data as T;
    },
  };
}

