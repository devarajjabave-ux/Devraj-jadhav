import { useCallback, useEffect, useRef, useState } from 'react';
import type { PrintJob, ShopConfig } from '../types/print';
import { createDefaultShopConfig, DEFAULT_SHOP_ID } from '../utils/defaults';
import { playNotificationChime } from '../utils/pricing';

interface UseShopSyncOptions {
  isKiosk?: boolean;
  authToken?: string | null;
  initialShop?: ShopConfig | null;
  initialJobs?: PrintJob[] | null;
  onAuthExpired?: () => void;
}

export function useShopSync(shopId = DEFAULT_SHOP_ID, options?: UseShopSyncOptions) {
  const isKiosk = options?.isKiosk ?? false;
  const authToken = options?.authToken ?? null;
  const onAuthExpired = options?.onAuthExpired;

  const [shop, setShop] = useState<ShopConfig>(
    () => options?.initialShop || createDefaultShopConfig(shopId)
  );
  const [jobs, setJobs] = useState<PrintJob[]>(() => options?.initialJobs || []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connected, setConnected] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const shopRef = useRef(shop);
  shopRef.current = shop;

  const tokenRef = useRef(authToken);
  tokenRef.current = authToken;

  const isKioskRef = useRef(isKiosk);
  isKioskRef.current = isKiosk;

  const onExpiredRef = useRef(onAuthExpired);
  onExpiredRef.current = onAuthExpired;

  // Hydrate immediately when parent passes fresh login data
  useEffect(() => {
    if (options?.initialShop && options.initialShop.id === shopId) {
      setShop(options.initialShop);
    }
  }, [options?.initialShop, shopId]);

  useEffect(() => {
    if (options?.initialJobs) {
      setJobs(options.initialJobs);
    }
  }, [options?.initialJobs]);

  // Fetch initial data & subscribe to appropriate SSE stream
  useEffect(() => {
    let active = true;
    const abortCtrl = new AbortController();
    let publicEs: EventSource | null = null;

    async function loadPublicKiosk() {
      setLoading(true);
      try {
        const res = await fetch(`/api/public/shop/${encodeURIComponent(shopId)}`, {
          signal: abortCtrl.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as { shop: ShopConfig };
        if (!active) return;
        setShop((prev) => ({ ...prev, ...payload.shop }));
        setLastError(null);
      } catch {
        // Keep current state safely
      } finally {
        if (active) setLoading(false);
      }

      if (!active) return;
      try {
        publicEs = new EventSource(`/api/public/shop/${encodeURIComponent(shopId)}/events`);
        publicEs.addEventListener('connected', () => {
          if (active) setConnected(true);
        });
        publicEs.addEventListener('shop_updated', (event: MessageEvent) => {
          try {
            const updated = JSON.parse(event.data) as Partial<ShopConfig>;
            if (active) setShop((prev) => ({ ...prev, ...updated }));
          } catch {
            // ignore
          }
        });
        publicEs.addEventListener('job_updated', (event: MessageEvent) => {
          try {
            const updated = JSON.parse(event.data) as PrintJob;
            if (active) {
              setJobs((prev) =>
                prev.some((j) => j.id === updated.id)
                  ? prev.map((j) => (j.id === updated.id ? { ...j, ...updated } : j))
                  : [updated, ...prev]
              );
            }
          } catch {
            // ignore
          }
        });
        publicEs.onerror = () => {
          if (active) setConnected(false);
        };
      } catch {
        if (active) setConnected(false);
      }
    }

    async function loadAdminDashboard(token: string) {
      setLoading(true);
      const headers = { Authorization: `Bearer ${token}` };
      try {
        const res = await fetch(`/api/shop/${encodeURIComponent(shopId)}`, {
          headers,
          signal: abortCtrl.signal,
        });
        if (res.status === 401) {
          onExpiredRef.current?.();
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as { shop: ShopConfig; jobs: PrintJob[] };
        if (!active) return;
        setShop(payload.shop);
        setJobs(payload.jobs);
        setLastError(null);
      } catch {
        if (active) setLastError('Could not reach print server.');
      } finally {
        if (active) setLoading(false);
      }

      // Authenticated SSE stream using fetch() + ReadableStream (sends Bearer header cleanly)
      try {
        const streamRes = await fetch(`/api/shop/${encodeURIComponent(shopId)}/events`, {
          headers,
          signal: abortCtrl.signal,
        });
        if (streamRes.status === 401) {
          onExpiredRef.current?.();
          return;
        }
        if (!streamRes.ok || !streamRes.body) return;

        if (active) setConnected(true);
        const reader = streamRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            if (!block.trim() || block.startsWith(':')) continue;
            let eventName = 'message';
            let dataLine = '';
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;
            try {
              const parsed = JSON.parse(dataLine);
              if (eventName === 'shop_updated') {
                setShop(parsed as ShopConfig);
              } else if (eventName === 'job_created') {
                const created = parsed as PrintJob;
                setJobs((prev) => (prev.some((j) => j.id === created.id) ? prev : [created, ...prev]));
                if (!isKioskRef.current) {
                  playNotificationChime(shopRef.current.safeguards.soundChimeEnabled, 'order');
                }
              } else if (eventName === 'job_updated') {
                const updated = parsed as PrintJob;
                setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
              } else if (eventName === 'job_deleted' && parsed?.id) {
                setJobs((prev) => prev.filter((j) => j.id !== parsed.id));
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      } catch {
        if (active) setConnected(false);
      } finally {
        if (active) setConnected(false);
      }
    }

    if (isKiosk) {
      loadPublicKiosk();
    } else if (authToken) {
      loadAdminDashboard(authToken);
    } else {
      setLoading(false);
      setConnected(false);
    }

    return () => {
      active = false;
      abortCtrl.abort();
      publicEs?.close();
    };
  }, [shopId, isKiosk, authToken]);

  const updateShop = useCallback(
    async (patch: Partial<ShopConfig>) => {
      const token = tokenRef.current;
      if (!token) return shopRef.current;

      setSaving(true);
      const optimistic: ShopConfig = {
        ...shopRef.current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setShop(optimistic);

      try {
        const res = await fetch(`/api/shop/${encodeURIComponent(shopId)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(patch),
        });
        if (res.status === 401) {
          onExpiredRef.current?.();
          return optimistic;
        }
        if (res.ok) {
          const payload = (await res.json()) as { shop: ShopConfig };
          setShop(payload.shop);
          setLastError(null);
          return payload.shop;
        }
      } catch {
        setLastError('Could not save settings to server.');
      } finally {
        setSaving(false);
      }
      return optimistic;
    },
    [shopId]
  );

  const sendHeartbeat = useCallback(
    async (opts?: { pcName?: string; pcId?: string; status?: ShopConfig['printerStatus'] }) => {
      const token = tokenRef.current;
      if (!token) return shopRef.current;

      try {
        const res = await fetch(`/api/shop/${encodeURIComponent(shopId)}/heartbeat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(opts || {}),
        });
        if (res.status === 401) {
          onExpiredRef.current?.();
          return shopRef.current;
        }
        if (res.ok) {
          const payload = (await res.json()) as { shop: ShopConfig };
          setShop(payload.shop);
          return payload.shop;
        }
      } catch {
        // ignore network hiccup
      }
      return shopRef.current;
    },
    [shopId]
  );

  const createJob = useCallback(
    async (payload: Partial<PrintJob>): Promise<PrintJob> => {
      const res = await fetch(`/api/public/shop/${encodeURIComponent(shopId)}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not submit print job');
      }
      const created = data.job as PrintJob;
      setJobs((prev) => (prev.some((j) => j.id === created.id) ? prev : [created, ...prev]));
      return created;
    },
    [shopId]
  );

  const updateJob = useCallback(
    async (jobId: string, patch: Partial<PrintJob>) => {
      const token = tokenRef.current;
      if (!token) return;

      setJobs((prev) =>
        prev.map((j) => {
          if (j.id !== jobId) return j;
          const next = { ...j, ...patch, updatedAt: new Date().toISOString() };
          if (patch.status === 'completed') {
            next.completedAt = next.updatedAt;
            next.progressPages = j.effectivePages * j.copies;
            if (shopRef.current.safeguards.autoDeleteAfterPrint) {
              next.previewDataUrl = undefined;
              next.fileDeleted = true;
            }
          }
          return next;
        })
      );

      try {
        const res = await fetch(
          `/api/shop/${encodeURIComponent(shopId)}/jobs/${encodeURIComponent(jobId)}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(patch),
          }
        );
        if (res.status === 401) {
          onExpiredRef.current?.();
          return;
        }
        if (res.ok) {
          const { job } = (await res.json()) as { job: PrintJob };
          setJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)));
          if (patch.status === 'completed') {
            playNotificationChime(shopRef.current.safeguards.soundChimeEnabled, 'done');
          }
        }
      } catch {
        // ignore
      }
    },
    [shopId]
  );

  const deleteJob = useCallback(
    async (jobId: string) => {
      const token = tokenRef.current;
      if (!token) return;

      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      try {
        const res = await fetch(
          `/api/shop/${encodeURIComponent(shopId)}/jobs/${encodeURIComponent(jobId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (res.status === 401) onExpiredRef.current?.();
      } catch {
        // ignore
      }
    },
    [shopId]
  );

  const rotateAgentKey = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return null;
    try {
      const res = await fetch(`/api/shop/${encodeURIComponent(shopId)}/rotate-agent-key`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onExpiredRef.current?.();
        return null;
      }
      if (res.ok) {
        const payload = (await res.json()) as { shop: ShopConfig };
        setShop(payload.shop);
        return payload.shop;
      }
    } catch {
      setLastError('Could not rotate Agent Secret Key.');
    }
    return null;
  }, [shopId]);

  const sendTestPrint = useCallback(async (): Promise<PrintJob | null> => {
    const token = tokenRef.current;
    if (!token) return null;
    try {
      const res = await fetch(`/api/shop/${encodeURIComponent(shopId)}/test-print`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onExpiredRef.current?.();
        return null;
      }
      if (res.ok) {
        const payload = (await res.json()) as { job: PrintJob };
        setJobs((prev) =>
          prev.some((j) => j.id === payload.job.id) ? prev : [payload.job, ...prev]
        );
        return payload.job;
      }
    } catch {
      setLastError('Could not create test print slip.');
    }
    return null;
  }, [shopId]);

  return {
    shop,
    jobs,
    loading,
    saving,
    connected,
    lastError,
    updateShop,
    sendHeartbeat,
    createJob,
    updateJob,
    deleteJob,
    rotateAgentKey,
    sendTestPrint,
  };
}
