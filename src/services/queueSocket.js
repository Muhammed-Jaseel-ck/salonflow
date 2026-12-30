/**
 * Resilient Django Channels WebSocket client for ws/queue/{salon_id}/.
 * Features exponential backoff reconnect and automatic REST snapshot resync.
 */

import { deriveWsBaseUrl } from './apiClient';

export function createQueueSocket({
  salonId,
  onSnapshot,
  onStatusChange,
  onResyncRequired,
}) {
  if (!salonId || typeof WebSocket === 'undefined') {
    return { close: () => {}, refresh: () => {} };
  }

  let ws = null;
  let closedByClient = false;
  let attempt = 0;
  let reconnectTimer = null;
  let pingTimer = null;

  const setStatus = (state) => {
    if (typeof onStatusChange === 'function') {
      onStatusChange(state);
    }
  };

  const clearTimers = () => {
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const connect = () => {
    if (closedByClient) return;
    setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

    const base = deriveWsBaseUrl();
    const url = `${base}/queue/${salonId}/`;

    try {
      ws = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      attempt = 0;
      setStatus('connected');
      if (typeof onResyncRequired === 'function') {
        onResyncRequired();
      }
      pingTimer = window.setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ action: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (
          (msg.type === 'queue.snapshot' || msg.type === 'queue.update') &&
          msg.data &&
          typeof onSnapshot === 'function'
        ) {
          onSnapshot(msg.data);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      // let onclose drive exponential backoff
    };

    ws.onclose = () => {
      clearTimers();
      if (!closedByClient) {
        setStatus('disconnected');
        scheduleReconnect();
      }
    };
  };

  const scheduleReconnect = () => {
    if (closedByClient) return;
    const delayMs = Math.min(30000, 1000 * Math.pow(2, attempt));
    attempt += 1;
    reconnectTimer = window.setTimeout(connect, delayMs);
  };

  connect();

  return {
    refresh() {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: 'refresh' }));
      } else if (typeof onResyncRequired === 'function') {
        onResyncRequired();
      }
    },
    close() {
      closedByClient = true;
      clearTimers();
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
      setStatus('closed');
    },
  };
}
