/**
 * useReportWebSocket — Real-time report update notifications via WebSocket.
 *
 * Connects to /ws/report/{reportId} and fires callbacks when the AI avatar
 * modifies report sections.
 */
import { useEffect, useRef, useCallback } from 'react';

const WS_BASE = (import.meta.env.VITE_API_URL || '').replace(/^http/, 'ws');

interface ReportUpdateEvent {
  type: string;
  report_id: string;
  sections_updated: string[];
  data: Record<string, unknown>;
  timestamp: number;
}

interface UseReportWebSocketOptions {
  reportId: string | undefined;
  onUpdate?: (event: ReportUpdateEvent) => void;
  enabled?: boolean;
}

export function useReportWebSocket({ reportId, onUpdate, enabled = true }: UseReportWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const pingIntervalRef = useRef<ReturnType<typeof setInterval>>();

  const connect = useCallback(() => {
    if (!reportId || !enabled) return;

    const token = localStorage.getItem('auth_token');
    const url = `${WS_BASE}/ws/report/${reportId}${token ? `?token=${token}` : ''}`;

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        // Keep-alive pings
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 15000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'report_update' && onUpdateRef.current) {
            onUpdateRef.current(data as ReportUpdateEvent);
          }
        } catch {
          // Ignore non-JSON messages
        }
      };

      ws.onclose = () => {
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        // Reconnect after a delay if still enabled
        if (enabled) {
          reconnectTimeoutRef.current = setTimeout(connect, 3000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      // Connection failed — retry
      reconnectTimeoutRef.current = setTimeout(connect, 5000);
    }
  }, [reportId, enabled]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  return { ws: wsRef };
}
