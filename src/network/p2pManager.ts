import Peer, { DataConnection } from 'peerjs';
import {
  ALL_HELI_IDS,
  ConnectionStatus,
  GameSettings,
  HeliId,
  LobbyPlayer,
  P2PMessage,
} from '../types/game';

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'citychase-';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return code;
}

export function getOrCreatePlayerId(): string {
  try {
    const key = 'citychase_player_id';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = `p_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function autoAssignHelis(players: LobbyPlayer[]): LobbyPlayer[] {
  const police = players.filter((p) => p.role === 'police');
  const culprit = players.filter((p) => p.role === 'culprit');

  const updatedPolice = police.map((p) => ({ ...p, assignedHelis: [] as HeliId[] }));
  if (updatedPolice.length === 1) {
    updatedPolice[0].assignedHelis = ['H1', 'H2', 'H3'];
  } else if (updatedPolice.length === 2) {
    updatedPolice[0].assignedHelis = ['H1'];
    updatedPolice[1].assignedHelis = ['H2', 'H3'];
  } else if (updatedPolice.length >= 3) {
    updatedPolice[0].assignedHelis = ['H1'];
    updatedPolice[1].assignedHelis = ['H2'];
    updatedPolice[2].assignedHelis = ['H3'];
  }

  const updatedCulprit = culprit.map((p) => ({ ...p, assignedHelis: [] as HeliId[] }));
  const map = new Map<string, LobbyPlayer>();
  for (const p of [...updatedPolice, ...updatedCulprit]) {
    map.set(p.id, p);
  }
  return players.map((p) => map.get(p.id) ?? p);
}

export interface P2PCallbacks {
  onStatusChange: (status: ConnectionStatus, errorMessage?: string) => void;
  onMessage: (msg: P2PMessage, fromPlayerId?: string) => void;
  onGuestConnected?: (playerId: string) => void;
  onGuestDisconnected?: (playerId: string) => void;
}

const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

export class P2PManager {
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private peerIdToPlayerId = new Map<string, string>();
  private isHost = false;
  private roomCode = '';
  private playerId = '';
  private playerName = '';
  private callbacks: P2PCallbacks;
  private heartbeatTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private destroyed = false;

  constructor(callbacks: P2PCallbacks) {
    this.callbacks = callbacks;
  }

  getRoomCode(): string {
    return this.roomCode;
  }

  getIsHost(): boolean {
    return this.isHost;
  }

  createRoom(playerId: string, playerName: string): Promise<string> {
    this.cleanup();
    this.destroyed = false;
    this.isHost = true;
    this.playerId = playerId;
    this.playerName = playerName;
    this.callbacks.onStatusChange('connecting');

    return new Promise((resolve, reject) => {
      const attemptCreate = (retriesLeft: number) => {
        const code = generateRoomCode();
        this.roomCode = code;
        const peer = new Peer(`${PEER_PREFIX}${code}`, PEER_CONFIG);
        this.peer = peer;

        peer.on('open', () => {
          this.callbacks.onStatusChange('connected');
          this.startHeartbeat();
          resolve(code);
        });

        peer.on('connection', (conn) => {
          this.handleIncomingGuestConnection(conn);
        });

        peer.on('error', (err) => {
          const type = (err as { type?: string }).type;
          if (type === 'unavailable-id' && retriesLeft > 0) {
            peer.destroy();
            attemptCreate(retriesLeft - 1);
            return;
          }
          this.callbacks.onStatusChange('error', err.message || '接続エラーが発生しました');
          reject(err);
        });

        peer.on('disconnected', () => {
          if (!this.destroyed) {
            this.callbacks.onStatusChange('reconnecting');
            try {
              peer.reconnect();
            } catch {
              // ignore
            }
          }
        });
      };

      attemptCreate(4);
    });
  }

  joinRoom(roomCode: string, playerId: string, playerName: string): Promise<void> {
    this.cleanup();
    this.destroyed = false;
    this.isHost = false;
    this.roomCode = roomCode.trim().toUpperCase();
    this.playerId = playerId;
    this.playerName = playerName;
    this.reconnectAttempts = 0;
    this.callbacks.onStatusChange('connecting');

    return new Promise((resolve, reject) => {
      const peer = new Peer(PEER_CONFIG);
      this.peer = peer;
      let settled = false;

      peer.on('open', () => {
        this.connectToHost(
          () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          },
          (err) => {
            if (!settled) {
              settled = true;
              reject(err);
            }
          },
        );
      });

      peer.on('error', (err) => {
        const msg = err.message || 'ホストに接続できませんでした';
        this.callbacks.onStatusChange('error', msg);
        if (!settled) {
          settled = true;
          reject(err);
        }
      });

      peer.on('disconnected', () => {
        if (!this.destroyed) {
          this.scheduleReconnect();
        }
      });
    });
  }

  private connectToHost(onOpen?: () => void, onFail?: (err: Error) => void): void {
    if (!this.peer || this.destroyed) return;
    const targetPeerId = `${PEER_PREFIX}${this.roomCode}`;
    const conn = this.peer.connect(targetPeerId, { reliable: true });
    this.hostConn = conn;

    const timeout = window.setTimeout(() => {
      if (!conn.open) {
        onFail?.(new Error('ルームが見つからないか応答がありません'));
      }
    }, 9000);

    conn.on('open', () => {
      window.clearTimeout(timeout);
      this.reconnectAttempts = 0;
      this.callbacks.onStatusChange('connected');
      this.sendToHost({
        type: 'JOIN_REQUEST',
        playerId: this.playerId,
        playerName: this.playerName,
      });
      this.startHeartbeat();
      onOpen?.();
    });

    conn.on('data', (raw) => {
      const msg = raw as P2PMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
      if (msg.type === 'HEARTBEAT') return;
      this.callbacks.onMessage(msg);
    });

    conn.on('close', () => {
      window.clearTimeout(timeout);
      if (!this.destroyed) {
        this.callbacks.onStatusChange('reconnecting');
        this.scheduleReconnect();
      }
    });

    conn.on('error', (err) => {
      window.clearTimeout(timeout);
      if (!this.destroyed) {
        onFail?.(err);
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.isHost || this.reconnectTimer !== null) return;
    if (this.reconnectAttempts >= 5) {
      this.callbacks.onStatusChange('disconnected', 'ホストとの接続が切れました');
      return;
    }
    const delay = Math.min(8000, 900 * Math.pow(1.7, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.callbacks.onStatusChange('reconnecting');

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed) return;
      if (this.peer && this.peer.disconnected && !this.peer.destroyed) {
        try {
          this.peer.reconnect();
        } catch {
          // ignore
        }
      }
      this.connectToHost();
    }, delay);
  }

  private handleIncomingGuestConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as P2PMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      if (msg.type === 'JOIN_REQUEST') {
        const existing = this.guestConns.get(msg.playerId);
        if (existing && existing !== conn && existing.open) {
          existing.close();
        }
        this.guestConns.set(msg.playerId, conn);
        this.peerIdToPlayerId.set(conn.peer, msg.playerId);
        this.callbacks.onGuestConnected?.(msg.playerId);
        this.callbacks.onMessage(msg, msg.playerId);
        return;
      }

      if (msg.type === 'HEARTBEAT') return;

      const senderId = this.peerIdToPlayerId.get(conn.peer);
      this.callbacks.onMessage(msg, senderId);
    });

    conn.on('close', () => {
      const pid = this.peerIdToPlayerId.get(conn.peer);
      if (pid && this.guestConns.get(pid) === conn) {
        this.guestConns.delete(pid);
        this.callbacks.onGuestDisconnected?.(pid);
      }
    });
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = window.setInterval(() => {
      if (this.destroyed) return;
      const hb: P2PMessage = {
        type: 'HEARTBEAT',
        playerId: this.playerId,
        ts: Date.now(),
      };
      if (this.isHost) {
        this.broadcast(hb);
      } else {
        this.sendToHost(hb);
      }
    }, 5000);
  }

  sendToHost(msg: P2PMessage): void {
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  sendToPlayer(playerId: string, msg: P2PMessage): void {
    const conn = this.guestConns.get(playerId);
    if (conn && conn.open) {
      conn.send(msg);
    }
  }

  broadcast(msg: P2PMessage, excludePlayerId?: string): void {
    for (const [pid, conn] of this.guestConns.entries()) {
      if (pid === excludePlayerId) continue;
      if (conn.open) {
        conn.send(msg);
      }
    }
  }

  /**
   * 警察チームのみにメッセージを送信（犯人には送信しない）
   */
  broadcastToPolice(players: LobbyPlayer[], msg: P2PMessage, excludePlayerId?: string): void {
    const policeIds = new Set(
      players.filter((p) => p.role === 'police').map((p) => p.id),
    );
    for (const [pid, conn] of this.guestConns.entries()) {
      if (pid === excludePlayerId || !policeIds.has(pid)) continue;
      if (conn.open) {
        conn.send(msg);
      }
    }
  }

  /**
   * 犯人プレイヤーのみにメッセージを送信
   */
  sendToCulprit(players: LobbyPlayer[], msg: P2PMessage): void {
    const culprit = players.find((p) => p.role === 'culprit');
    if (!culprit || culprit.id === this.playerId) return;
    this.sendToPlayer(culprit.id, msg);
  }

  cleanup(): void {
    this.destroyed = true;
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    for (const conn of this.guestConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.guestConns.clear();
    this.peerIdToPlayerId.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.callbacks.onStatusChange('idle');
  }
}

export function validatePoliceAssignments(players: LobbyPlayer[]): boolean {
  const police = players.filter((p) => p.role === 'police');
  const culprits = players.filter((p) => p.role === 'culprit');
  if (culprits.length !== 1 || police.length < 1 || police.length > 3) return false;
  const covered = new Set<HeliId>();
  for (const p of police) {
    for (const h of p.assignedHelis) {
      if (covered.has(h)) return false;
      covered.add(h);
    }
  }
  return ALL_HELI_IDS.every((id) => covered.has(id));
}

export function createDefaultLobbyPlayers(hostId: string, hostName: string): LobbyPlayer[] {
  return [
    {
      id: hostId,
      name: hostName,
      isHost: true,
      role: 'police',
      assignedHelis: ['H1', 'H2', 'H3'],
      connected: true,
    },
  ];
}

export function applyLobbySettingsUpdate(
  players: LobbyPlayer[],
  settings: GameSettings,
): { type: 'LOBBY_UPDATE'; players: LobbyPlayer[]; settings: GameSettings } {
  return {
    type: 'LOBBY_UPDATE',
    players,
    settings,
  };
}
