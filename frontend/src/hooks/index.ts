/**
 * Custom React hooks
 */
import { useEffect, useRef, useCallback, useState } from 'react';
import { useAnalysisStore, useUploadStore, type UploadProgress } from '@/store';
import type { AnalysisStatus } from '@/types';

/**
 * Hook that returns the previous value of a variable.
 */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>();
  useEffect(() => {
    ref.current = value;
  });
  return ref.current;
}

/**
 * Hook for debouncing a value.
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
}

/**
 * Hook for polling at an interval.
 */
export function usePolling(
  callback: () => Promise<void>,
  intervalMs: number,
  enabled: boolean = true,
) {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;

    const tick = () => savedCallback.current();
    tick(); // initial call
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, enabled]);
}

/**
 * Hook for keyboard shortcuts.
 */
export function useKeyPress(
  targetKey: string,
  handler: () => void,
  modifier?: 'ctrl' | 'meta' | 'shift' | 'alt',
) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (modifier === 'ctrl' && !event.ctrlKey) return;
      if (modifier === 'meta' && !event.metaKey) return;
      if (modifier === 'shift' && !event.shiftKey) return;
      if (modifier === 'alt' && !event.altKey) return;

      if (event.key === targetKey) {
        event.preventDefault();
        handler();
      }
    };

    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [targetKey, handler, modifier]);
}

/**
 * Hook for document title.
 */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = `${title} | Code Analysis Platform`;
    return () => {
      document.title = prev;
    };
  }, [title]);
}

// ─── WebSocket / live-analysis hook ────────────────────────────────────────

export type WsConnectionState = 'connecting' | 'live' | 'fallback' | 'idle';

interface UseAnalysisWebSocketOptions {
  /** The project ID to subscribe to. Pass null/undefined to stay disconnected. */
  projectId: string | null | undefined;
  /** Called whenever the status transitions to 'completed' or 'failed'. */
  onComplete?: (status: AnalysisStatus) => void;
  /** Only open the socket when this is true (e.g. project is in an active state). */
  enabled?: boolean;
}

interface UseAnalysisWebSocketResult {
  status: AnalysisStatus | null;
  connectionState: WsConnectionState;
  isLive: boolean;
}

/**
 * Subscribe to live analysis updates for a project via WebSocket,
 * falling back to HTTP polling when WS is unavailable.
 *
 * Automatically starts/stops based on `enabled` and `projectId`.
 * Connection state is driven directly by the store's socket events —
 * no separate probe socket is opened.
 */
export function useAnalysisWebSocket({
  projectId,
  onComplete,
  enabled = true,
}: UseAnalysisWebSocketOptions): UseAnalysisWebSocketResult {
  const { status, isPolling, startPolling, stopPolling } = useAnalysisStore();
  const [connectionState, setConnectionState] = useState<WsConnectionState>('idle');

  const onCompleteRef = useRef(onComplete);
  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);

  useEffect(() => {
    if (!projectId || !enabled) {
      stopPolling();
      setConnectionState('idle');
      return;
    }

    // startPolling opens the WebSocket and calls our callback as the socket
    // transitions: connecting → live (onopen) or fallback (onerror/onclose).
    startPolling(
      projectId,
      // onComplete — called by the store when status hits completed/failed
      () => {
        const currentStatus = useAnalysisStore.getState().status;
        if (currentStatus) onCompleteRef.current?.(currentStatus);
        setConnectionState('idle');
      },
      // onConnectionState — driven by the real socket events
      (s) => setConnectionState(s),
    );

    return () => {
      stopPolling();
      setConnectionState('idle');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, enabled]);

  return {
    status,
    connectionState,
    isLive: isPolling && connectionState !== 'idle',
  };
}

// ─── Upload WebSocket hook ──────────────────────────────────────────────────

export type UploadConnectionState = 'idle' | 'connecting' | 'live' | 'fallback';

interface UseUploadWebSocketOptions {
  projectId: string | null | undefined;
  enabled?: boolean;
  onDone?: (phase: 'done' | 'failed') => void;
}

interface UseUploadWebSocketResult {
  progress: UploadProgress | null;
  connectionState: UploadConnectionState;
}

/**
 * Subscribe to live byte-level storage-upload progress for a project.
 * Connects to /ws/upload/<projectId> and provides real-time percent/phase.
 */
export function useUploadWebSocket({
  projectId,
  enabled = true,
  onDone,
}: UseUploadWebSocketOptions): UseUploadWebSocketResult {
  const { progress, connectionState: storeConn, startUploadWs, stopUploadWs } = useUploadStore();
  const [connectionState, setConnectionState] = useState<UploadConnectionState>('idle');
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    if (!projectId || !enabled) {
      stopUploadWs();
      setConnectionState('idle');
      return;
    }

    startUploadWs(
      projectId,
      (phase) => {
        onDoneRef.current?.(phase);
        setConnectionState('idle');
      },
      (s) => setConnectionState(s),
    );

    return () => {
      stopUploadWs();
      setConnectionState('idle');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, enabled]);

  return { progress, connectionState };
}

export type { UploadProgress };

// ─── Modernization WebSocket hook ──────────────────────────────────────────

export type ModernizePlanStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface ModernizeWsPayload {
  plan_id: string | null;
  status: ModernizePlanStatus;
  transformation_type?: string;
  target_cloud?: string;
  error_message?: string | null;
  created_at?: string | null;
  completed_at?: string | null;
}

interface UseModernizationWebSocketOptions {
  projectId: string | null | undefined;
  /** Only open the socket while this is true (set to true after triggerModernization succeeds). */
  enabled?: boolean;
  /** Called when the plan reaches completed or failed. */
  onComplete?: (payload: ModernizeWsPayload) => void;
}

interface UseModernizationWebSocketResult {
  payload: ModernizeWsPayload | null;
  connectionState: 'idle' | 'connecting' | 'live' | 'fallback';
}

/**
 * Subscribe to live modernization-plan status updates via WebSocket.
 * Falls back to HTTP polling (via api.getModernizationPlans) when WS is unavailable.
 */
export function useModernizationWebSocket({
  projectId,
  enabled = true,
  onComplete,
}: UseModernizationWebSocketOptions): UseModernizationWebSocketResult {
  const [payload, setPayload] = useState<ModernizeWsPayload | null>(null);
  const [connectionState, setConnectionState] = useState<
    'idle' | 'connecting' | 'live' | 'fallback'
  >('idle');

  const onCompleteRef = useRef(onComplete);
  useEffect(() => { onCompleteRef.current = onComplete; }, [onComplete]);

  // Keep a ref to the active WebSocket so we can close it on cleanup
  const wsRef = useRef<WebSocket | null>(null);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanup = useCallback(() => {
    if (wsRef.current) { try { wsRef.current.close(); } catch { /* ignore */ } wsRef.current = null; }
    if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  useEffect(() => {
    if (!projectId || !enabled) {
      cleanup();
      setConnectionState('idle');
      setPayload(null);
      return;
    }

    cleanup();
    setConnectionState('connecting');

    const token = localStorage.getItem('auth_token') || '';
    // Derive the backend WS base from VITE_API_URL (same logic as the store)
    const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
    const wsBase = apiUrl
      ? apiUrl.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://')
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
    const url = `${wsBase}/ws/modernize/${projectId}?token=${encodeURIComponent(token)}`;

    // ── HTTP polling fallback ──────────────────────────────────────
    const startPolling = () => {
      if (pollRef.current) return;
      setConnectionState('fallback');
      pollRef.current = setInterval(async () => {
        try {
          // Dynamically import api to avoid circular deps at module level
          const { api } = await import('@/services/api');
          const data = await api.getModernizationPlans(projectId);
          const latest = data.plans[0];
          if (!latest) return;
          const p: ModernizeWsPayload = {
            plan_id: latest.id,
            status: latest.status as ModernizePlanStatus,
            transformation_type: latest.transformation_type,
            target_cloud: latest.target_cloud,
            error_message: latest.error_message,
          };
          setPayload(p);
          if (p.status === 'completed' || p.status === 'failed') {
              cleanup();
              setConnectionState('idle');
              onCompleteRef.current?.(p);
            }
        } catch { /* keep trying */ }
      }, 3000);
    };

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionState('live');
        pingRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send('ping');
          else { clearInterval(pingRef.current!); pingRef.current = null; }
        }, 25_000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'pong') return;
          if (data.type === 'modernize_status') {
            const p: ModernizeWsPayload = {
              plan_id: data.plan_id,
              status: data.status,
              transformation_type: data.transformation_type,
              target_cloud: data.target_cloud,
              error_message: data.error_message,
              created_at: data.created_at,
              completed_at: data.completed_at,
            };
            setPayload(p);
            if (p.status === 'completed' || p.status === 'failed') {
              cleanup();
              setConnectionState('idle');
              onCompleteRef.current?.(p);
            }
          }
        } catch { /* ignore malformed */ }
      };

      ws.onerror = () => { cleanup(); startPolling(); };
      ws.onclose = (evt) => {
        if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
        if (wsRef.current === ws) wsRef.current = null;
        if (evt.code !== 1000) startPolling();
      };
    } catch {
      startPolling();
    }

    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, enabled]);

  return { payload, connectionState };
}
