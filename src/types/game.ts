export type BuildingCoord = 0 | 1 | 2 | 3 | 4;
export type IntersectionCoord = 0 | 1 | 2 | 3;

export interface BuildingPos {
  row: BuildingCoord;
  col: BuildingCoord;
}

export interface IntersectionPos {
  row: IntersectionCoord;
  col: IntersectionCoord;
}

export type HeliId = 'H1' | 'H2' | 'H3';

export interface HeliStyleConfig {
  id: HeliId;
  label: string;
  shortNum: '1' | '2' | '3';
  color: string;
  glow: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const HELI_CONFIG: Record<HeliId, HeliStyleConfig> = {
  H1: {
    id: 'H1',
    label: '1号機',
    shortNum: '1',
    color: '#06B6D4',
    glow: 'rgba(6, 182, 212, 0.5)',
    bgClass: 'bg-cyan-500/20',
    textClass: 'text-cyan-300',
    borderClass: 'border-cyan-400/60',
  },
  H2: {
    id: 'H2',
    label: '2号機',
    shortNum: '2',
    color: '#10B981',
    glow: 'rgba(16, 185, 129, 0.5)',
    bgClass: 'bg-emerald-500/20',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/60',
  },
  H3: {
    id: 'H3',
    label: '3号機',
    shortNum: '3',
    color: '#8B5CF6',
    glow: 'rgba(139, 92, 246, 0.5)',
    bgClass: 'bg-violet-500/20',
    textClass: 'text-violet-300',
    borderClass: 'border-violet-400/60',
  },
};

export const ALL_HELI_IDS: HeliId[] = ['H1', 'H2', 'H3'];
export const MAX_ROUNDS = 11;

export interface BuildingInfo {
  row: BuildingCoord;
  col: BuildingCoord;
  isHighRise: boolean;
  heightLevel: 1 | 2 | 3;
  windowSeed: number;
}

export type ClueColor = 'yellow' | 'red' | 'blue';

export interface CulpritStep {
  round: number;
  row: BuildingCoord;
  col: BuildingCoord;
  color: ClueColor;
}

export interface DiscoveredClue {
  row: BuildingCoord;
  col: BuildingCoord;
  color: ClueColor;
  discoveredRound: number;
  clueRound?: number;
}

export interface EmptySearchMark {
  row: BuildingCoord;
  col: BuildingCoord;
  lastSearchedRound: number;
}

export type PlayMode = 'online' | 'cpu' | 'offline';
export type CpuDifficulty = 'easy' | 'hard';
export type PlayerRole = 'culprit' | 'police';

export interface GameSettings {
  beginnerMode: boolean;
  cpuDifficulty?: CpuDifficulty;
  humanSide?: PlayerRole;
}

export type GamePhase =
  | 'LOBBY'
  | 'POLICE_SETUP'
  | 'CULPRIT_TURN'
  | 'POLICE_TURN'
  | 'GAME_OVER';

export type Winner = 'police' | 'culprit';
export type WinReason = 'ARREST' | 'TRAPPED' | 'ESCAPED';

export interface HeliState {
  id: HeliId;
  pos: IntersectionPos | null;
  actedThisRound: boolean;
}

export type PoliceActionRecord =
  | {
      round: number;
      heliId: HeliId;
      action: 'MOVE';
      from: IntersectionPos;
      to: IntersectionPos;
    }
  | {
      round: number;
      heliId: HeliId;
      action: 'SEARCH';
      from: IntersectionPos;
      target: BuildingPos;
      result: 'ARREST' | 'CLUE' | 'EMPTY';
      clueColor?: ClueColor;
    };

export interface SetupRecord {
  heliId: HeliId;
  pos: IntersectionPos;
}

export interface LogEntry {
  id: string;
  round: number;
  text: string;
  tone: 'info' | 'clue' | 'alert' | 'success' | 'empty';
}

export interface PublicGameState {
  citySeed: number;
  buildings: BuildingInfo[];
  settings: GameSettings;
  phase: GamePhase;
  round: number;
  helis: Record<HeliId, HeliState>;
  setupOrder: HeliId[];
  setupHistory: SetupRecord[];
  discoveredClues: DiscoveredClue[];
  emptySearches: EmptySearchMark[];
  policeActions: PoliceActionRecord[];
  logs: LogEntry[];
  culpritMovedRounds: number[];
  winner: Winner | null;
  winReason: WinReason | null;
  revealedCulpritHistory: CulpritStep[] | null;
  pendingSearch: {
    heliId: HeliId;
    target: BuildingPos;
    round: number;
  } | null;
}

export interface CulpritSecretState {
  history: CulpritStep[];
}

export type NoteMark = 'suspect' | 'clear';

export interface PingEvent {
  id: string;
  kind: 'building' | 'intersection';
  row: number;
  col: number;
  senderName: string;
  createdAt: number;
}

export interface StampEvent {
  id: string;
  text: string;
  senderName: string;
  role: PlayerRole;
  createdAt: number;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  role: PlayerRole;
  assignedHelis: HeliId[];
  connected: boolean;
}

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export type P2PMessage =
  | {
      type: 'JOIN_REQUEST';
      playerId: string;
      playerName: string;
    }
  | {
      type: 'LOBBY_UPDATE';
      players: LobbyPlayer[];
      settings: GameSettings;
    }
  | {
      type: 'GAME_START';
      publicState: PublicGameState;
      players: LobbyPlayer[];
    }
  | {
      type: 'REMATCH_REQUEST';
      swapRoles: boolean;
    }
  | {
      type: 'RETURN_TO_LOBBY';
    }
  | {
      type: 'POLICE_SETUP_PLACE';
      playerId: string;
      heliId: HeliId;
      pos: IntersectionPos;
    }
  | {
      type: 'CULPRIT_MOVED';
      round: number;
    }
  | {
      type: 'CULPRIT_TRAPPED';
      round: number;
      fullHistory: CulpritStep[];
    }
  | {
      type: 'POLICE_MOVE';
      playerId: string;
      heliId: HeliId;
      to: IntersectionPos;
      round: number;
    }
  | {
      type: 'POLICE_SEARCH';
      playerId: string;
      heliId: HeliId;
      row: BuildingCoord;
      col: BuildingCoord;
      round: number;
    }
  | {
      type: 'SEARCH_RESULT';
      heliId: HeliId;
      row: BuildingCoord;
      col: BuildingCoord;
      round: number;
      result: 'ARREST' | 'CLUE' | 'EMPTY';
      clueColor?: ClueColor;
      clueRound?: number;
      fullHistory?: CulpritStep[];
    }
  | {
      type: 'CULPRIT_ESCAPED';
      fullHistory: CulpritStep[];
    }
  | {
      type: 'SYNC_STATE';
      publicState: PublicGameState;
      players: LobbyPlayer[];
    }
  | {
      type: 'POLICE_PING';
      ping: PingEvent;
    }
  | {
      type: 'QUICK_STAMP';
      stamp: StampEvent;
    }
  | {
      type: 'HEARTBEAT';
      playerId: string;
      ts: number;
    };
