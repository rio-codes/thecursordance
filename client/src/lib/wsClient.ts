import type { ClientMessage, ServerMessage } from '@the-cursor-dance/shared';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface WsClientHandlers {
  onStatus?: (status: ConnectionStatus) => void;
  onMessage?: (message: ServerMessage) => void;
  onRemoteCursor?: (
    msg: Extract<ServerMessage, { type: 'cursor:remote' }>,
  ) => void;
}

export function buildWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export class DanceWsClient {
  private ws: WebSocket | null = null;
  private closedManually = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly handlers: WsClientHandlers;
  private readonly url: string;

  constructor(handlers: WsClientHandlers, url = buildWsUrl()) {
    this.handlers = handlers;
    this.url = url;
  }

  connect(): void {
    this.closedManually = false;
    this.openSocket();
  }

  send(message: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify(message));
    return true;
  }

  close(): void {
    this.closedManually = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, 'Leaving clearing');
      this.ws = null;
    }
    this.handlers.onStatus?.('closed');
  }

  private openSocket(): void {
    this.handlers.onStatus?.(
      this.reconnectAttempt === 0 ? 'connecting' : 'reconnecting',
    );
    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.reconnectAttempt = 0;
      this.handlers.onStatus?.('open');
    });

    ws.addEventListener('message', (event) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      if (msg.type === 'cursor:remote') {
        this.handlers.onRemoteCursor?.(msg);
        return;
      }
      this.handlers.onMessage?.(msg);
    });

    ws.addEventListener('close', () => {
      this.ws = null;
      if (this.closedManually) {
        this.handlers.onStatus?.('closed');
        return;
      }
      this.scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      // Close event handles retry cleanly
    });
  }

  private scheduleReconnect(): void {
    const delay = Math.min(8000, 400 * Math.pow(1.65, this.reconnectAttempt));
    this.reconnectAttempt++;
    this.handlers.onStatus?.('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      if (!this.closedManually) {
        this.openSocket();
      }
    }, delay);
  }
}
