import {
  ALL_HELI_IDS,
  BuildingCoord,
  BuildingInfo,
  BuildingPos,
  ClueColor,
  CulpritStep,
  GameSettings,
  HELI_CONFIG,
  HeliId,
  HeliState,
  IntersectionCoord,
  IntersectionPos,
  LogEntry,
  MAX_ROUNDS,
  PublicGameState,
} from '../types/game';

const COL_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;

export function bKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function iKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function formatBuildingLabel(row: number, col: number): string {
  return `${COL_LABELS[col] ?? '?'}${row + 1}`;
}

export function formatIntersectionLabel(row: number, col: number): string {
  const c1 = COL_LABELS[col] ?? '?';
  const c2 = COL_LABELS[col + 1] ?? '?';
  return `${c1}${c2}-${row + 1}${row + 2}`;
}

export function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 5x5 = 25棟のビルを決定論的に配置する。
 * 高層ビル10棟（heightLevel: 2または3）、低層ビル15棟（heightLevel: 1）。
 */
export function generateCityLayout(seed: number): BuildingInfo[] {
  const rng = createMulberry32(seed);
  const indices = Array.from({ length: 25 }, (_, i) => i);

  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  const highRiseSet = new Set(indices.slice(0, 10));
  const buildings: BuildingInfo[] = [];

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const idx = r * 5 + c;
      const isHighRise = highRiseSet.has(idx);
      const heightLevel: 1 | 2 | 3 = isHighRise ? (rng() > 0.45 ? 3 : 2) : 1;
      buildings.push({
        row: r as BuildingCoord,
        col: c as BuildingCoord,
        isHighRise,
        heightLevel,
        windowSeed: Math.floor(rng() * 100000),
      });
    }
  }

  return buildings;
}

export function getClueColorForRound(round: number): ClueColor {
  if (round === 1) return 'yellow';
  if (round === 6) return 'red';
  return 'blue';
}

export function getHeliDisplayName(id: HeliId): string {
  return HELI_CONFIG[id]?.label ?? id;
}

export function getClueColorLabel(color: ClueColor): string {
  switch (color) {
    case 'yellow':
      return '黄色い痕跡';
    case 'red':
      return '赤い痕跡';
    case 'blue':
      return '青い痕跡';
  }
}

export function getAdjacentBuildings(pos: BuildingPos): BuildingPos[] {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;
  const result: BuildingPos[] = [];
  for (const [dr, dc] of dirs) {
    const nr = pos.row + dr;
    const nc = pos.col + dc;
    if (nr >= 0 && nr <= 4 && nc >= 0 && nc <= 4) {
      result.push({ row: nr as BuildingCoord, col: nc as BuildingCoord });
    }
  }
  return result;
}

export function getAdjacentIntersections(pos: IntersectionPos): IntersectionPos[] {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;
  const result: IntersectionPos[] = [];
  for (const [dr, dc] of dirs) {
    const nr = pos.row + dr;
    const nc = pos.col + dc;
    if (nr >= 0 && nr <= 3 && nc >= 0 && nc <= 3) {
      result.push({ row: nr as IntersectionCoord, col: nc as IntersectionCoord });
    }
  }
  return result;
}

export function getBuildingsAroundIntersection(pos: IntersectionPos): BuildingPos[] {
  return [
    { row: pos.row as BuildingCoord, col: pos.col as BuildingCoord },
    { row: pos.row as BuildingCoord, col: (pos.col + 1) as BuildingCoord },
    { row: (pos.row + 1) as BuildingCoord, col: pos.col as BuildingCoord },
    { row: (pos.row + 1) as BuildingCoord, col: (pos.col + 1) as BuildingCoord },
  ];
}

export function manhattanBuildings(a: BuildingPos, b: BuildingPos): number {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

export function getValidCulpritMoves(round: number, history: CulpritStep[]): BuildingPos[] {
  if (round === 1 || history.length === 0) {
    const all: BuildingPos[] = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        all.push({ row: r as BuildingCoord, col: c as BuildingCoord });
      }
    }
    return all;
  }

  const visited = new Set(history.map((s) => bKey(s.row, s.col)));
  const current = history[history.length - 1];
  return getAdjacentBuildings(current).filter((p) => !visited.has(bKey(p.row, p.col)));
}

export function isCulpritTrapped(round: number, history: CulpritStep[]): boolean {
  if (round <= 1 || history.length === 0) return false;
  return getValidCulpritMoves(round, history).length === 0;
}

export function getValidHeliSetupPositions(helis: Record<HeliId, HeliState>): IntersectionPos[] {
  const occupied = new Set(
    ALL_HELI_IDS.map((id) => helis[id].pos)
      .filter((p): p is IntersectionPos => p !== null)
      .map((p) => iKey(p.row, p.col)),
  );
  const valid: IntersectionPos[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!occupied.has(iKey(r, c))) {
        valid.push({ row: r as IntersectionCoord, col: c as IntersectionCoord });
      }
    }
  }
  return valid;
}

export function getValidHeliMoves(
  heliId: HeliId,
  helis: Record<HeliId, HeliState>,
): IntersectionPos[] {
  const target = helis[heliId];
  if (!target.pos) return [];
  const occupied = new Set(
    ALL_HELI_IDS.filter((id) => id !== heliId)
      .map((id) => helis[id].pos)
      .filter((p): p is IntersectionPos => p !== null)
      .map((p) => iKey(p.row, p.col)),
  );
  return getAdjacentIntersections(target.pos).filter((p) => !occupied.has(iKey(p.row, p.col)));
}

export function getValidHeliSearches(
  heliId: HeliId,
  helis: Record<HeliId, HeliState>,
): BuildingPos[] {
  const target = helis[heliId];
  if (!target.pos) return [];
  return getBuildingsAroundIntersection(target.pos);
}

export function evaluateSearch(
  target: BuildingPos,
  culpritHistory: CulpritStep[],
  beginnerMode: boolean,
): {
  result: 'ARREST' | 'CLUE' | 'EMPTY';
  clueColor?: ClueColor;
  clueRound?: number;
} {
  if (culpritHistory.length === 0) {
    return { result: 'EMPTY' };
  }
  const current = culpritHistory[culpritHistory.length - 1];
  if (current.row === target.row && current.col === target.col) {
    return { result: 'ARREST' };
  }
  const trace = culpritHistory.find(
    (step) => step.row === target.row && step.col === target.col,
  );
  if (trace) {
    return {
      result: 'CLUE',
      clueColor: trace.color,
      ...(beginnerMode ? { clueRound: trace.round } : {}),
    };
  }
  return { result: 'EMPTY' };
}

function makeLog(
  round: number,
  text: string,
  tone: LogEntry['tone'],
  suffix?: string,
): LogEntry {
  return {
    id: `log-${round}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}${suffix ?? ''}`,
    round,
    text,
    tone,
  };
}

export function createInitialPublicState(
  citySeed: number,
  settings: GameSettings,
): PublicGameState {
  return {
    citySeed,
    buildings: generateCityLayout(citySeed),
    settings,
    phase: 'POLICE_SETUP',
    round: 1,
    helis: {
      H1: { id: 'H1', pos: null, actedThisRound: false },
      H2: { id: 'H2', pos: null, actedThisRound: false },
      H3: { id: 'H3', pos: null, actedThisRound: false },
    },
    setupOrder: [],
    setupHistory: [],
    discoveredClues: [],
    emptySearches: [],
    policeActions: [],
    logs: [makeLog(0, '警察ヘリ3機の初期配置を開始します。', 'info', '-init')],
    culpritMovedRounds: [],
    winner: null,
    winReason: null,
    revealedCulpritHistory: null,
    pendingSearch: null,
  };
}

export function getNextSetupHeli(helis: Record<HeliId, HeliState>): HeliId | null {
  for (const id of ALL_HELI_IDS) {
    if (!helis[id].pos) return id;
  }
  return null;
}

export function applyPoliceSetup(
  state: PublicGameState,
  heliId: HeliId,
  pos: IntersectionPos,
): PublicGameState {
  if (state.phase !== 'POLICE_SETUP') return state;
  const valid = getValidHeliSetupPositions(state.helis);
  if (!valid.some((p) => p.row === pos.row && p.col === pos.col)) return state;
  if (state.helis[heliId].pos !== null) return state;

  const nextHelis: Record<HeliId, HeliState> = {
    ...state.helis,
    [heliId]: { id: heliId, pos, actedThisRound: false },
  };
  const nextSetupOrder = [...state.setupOrder, heliId];
  const nextSetupHistory = [...state.setupHistory, { heliId, pos }];
  const allPlaced = ALL_HELI_IDS.every((id) => nextHelis[id].pos !== null);

  const logs = [
    ...state.logs,
    makeLog(
      0,
      `${getHeliDisplayName(heliId)}を交差点 ${formatIntersectionLabel(pos.row, pos.col)} に配置しました。`,
      'info',
    ),
  ];
  if (allPlaced) {
    logs.push(makeLog(1, '第1ラウンド開始 — 犯人が潜伏先を選んでいます。', 'info', '-r1'));
  }

  return {
    ...state,
    helis: nextHelis,
    setupOrder: nextSetupOrder,
    setupHistory: nextSetupHistory,
    phase: allPlaced ? 'CULPRIT_TURN' : 'POLICE_SETUP',
    round: 1,
    logs,
  };
}

export function applyCulpritMoved(state: PublicGameState, round: number): PublicGameState {
  if (state.phase !== 'CULPRIT_TURN' || state.round !== round) return state;
  const resetHelis: Record<HeliId, HeliState> = {
    H1: { ...state.helis.H1, actedThisRound: false },
    H2: { ...state.helis.H2, actedThisRound: false },
    H3: { ...state.helis.H3, actedThisRound: false },
  };
  const label =
    round === 1
      ? `第${round}ラウンド：犯人が街のどこかに潜伏しました（黄色い痕跡）。`
      : round === 6
        ? `第${round}ラウンド：犯人が移動しました（赤い痕跡が残るターン）。`
        : `第${round}ラウンド：犯人が隣接ビルへ移動しました。`;

  return {
    ...state,
    phase: 'POLICE_TURN',
    helis: resetHelis,
    culpritMovedRounds: [...state.culpritMovedRounds, round],
    logs: [...state.logs, makeLog(round, label, round === 6 ? 'alert' : 'info')],
  };
}

export function applyCulpritTrapped(
  state: PublicGameState,
  round: number,
  fullHistory: CulpritStep[],
): PublicGameState {
  return {
    ...state,
    phase: 'GAME_OVER',
    round,
    winner: 'police',
    winReason: 'TRAPPED',
    revealedCulpritHistory: fullHistory,
    pendingSearch: null,
    logs: [
      ...state.logs,
      makeLog(round, `第${round}ラウンド：犯人は包囲され動けません！警察の勝利！`, 'success'),
    ],
  };
}

export function allHelisActed(helis: Record<HeliId, HeliState>): boolean {
  return ALL_HELI_IDS.every((id) => helis[id].actedThisRound);
}

function advanceAfterPoliceAction(
  state: PublicGameState,
  nextHelis: Record<HeliId, HeliState>,
  logs: LogEntry[],
  fullHistoryOnEscape?: CulpritStep[],
): PublicGameState {
  if (!allHelisActed(nextHelis)) {
    return {
      ...state,
      helis: nextHelis,
      logs,
    };
  }

  if (state.round >= MAX_ROUNDS) {
    return {
      ...state,
      helis: nextHelis,
      phase: 'GAME_OVER',
      winner: 'culprit',
      winReason: 'ESCAPED',
      revealedCulpritHistory: fullHistoryOnEscape ?? state.revealedCulpritHistory,
      pendingSearch: null,
      logs: [
        ...logs,
        makeLog(MAX_ROUNDS, '第11ラウンド終了！犯人が逃げ切りました！', 'alert', '-esc'),
      ],
    };
  }

  const nextRound = state.round + 1;
  return {
    ...state,
    helis: nextHelis,
    phase: 'CULPRIT_TURN',
    round: nextRound,
    logs: [
      ...logs,
      makeLog(nextRound, `第${nextRound}ラウンド開始 — 犯人の移動フェーズです。`, 'info', `-r${nextRound}`),
    ],
  };
}

export function applyPoliceMove(
  state: PublicGameState,
  heliId: HeliId,
  to: IntersectionPos,
  fullHistoryOnEscape?: CulpritStep[],
): PublicGameState {
  if (state.phase !== 'POLICE_TURN') return state;
  const heli = state.helis[heliId];
  if (!heli.pos || heli.actedThisRound) return state;

  const validMoves = getValidHeliMoves(heliId, state.helis);
  if (!validMoves.some((p) => p.row === to.row && p.col === to.col)) return state;

  const from = heli.pos;
  const nextHelis: Record<HeliId, HeliState> = {
    ...state.helis,
    [heliId]: { ...heli, pos: to, actedThisRound: true },
  };
  const nextActions = [
    ...state.policeActions,
    {
      round: state.round,
      heliId,
      action: 'MOVE' as const,
      from,
      to,
    },
  ];
  const logs = [
    ...state.logs,
    makeLog(
      state.round,
      `${getHeliDisplayName(heliId)}が交差点 ${formatIntersectionLabel(to.row, to.col)} へ移動。`,
      'info',
    ),
  ];

  return advanceAfterPoliceAction(
    {
      ...state,
      policeActions: nextActions,
    },
    nextHelis,
    logs,
    fullHistoryOnEscape,
  );
}

export function applySearchResult(
  state: PublicGameState,
  params: {
    heliId: HeliId;
    target: BuildingPos;
    round: number;
    result: 'ARREST' | 'CLUE' | 'EMPTY';
    clueColor?: ClueColor;
    clueRound?: number;
    fullHistory?: CulpritStep[];
    fullHistoryOnEscape?: CulpritStep[];
  },
): PublicGameState {
  if (state.phase !== 'POLICE_TURN') return state;
  const heli = state.helis[params.heliId];
  if (!heli.pos || heli.actedThisRound) return state;

  const validTargets = getValidHeliSearches(params.heliId, state.helis);
  if (
    !validTargets.some(
      (b) => b.row === params.target.row && b.col === params.target.col,
    )
  ) {
    return state;
  }

  const heliName = getHeliDisplayName(params.heliId);

  const nextHelis: Record<HeliId, HeliState> = {
    ...state.helis,
    [params.heliId]: { ...heli, actedThisRound: true },
  };
  const nextActions = [
    ...state.policeActions,
    {
      round: params.round,
      heliId: params.heliId,
      action: 'SEARCH' as const,
      from: heli.pos,
      target: params.target,
      result: params.result,
      clueColor: params.clueColor,
    },
  ];
  const bLabel = formatBuildingLabel(params.target.row, params.target.col);

  if (params.result === 'ARREST') {
    return {
      ...state,
      helis: nextHelis,
      policeActions: nextActions,
      phase: 'GAME_OVER',
      winner: 'police',
      winReason: 'ARREST',
      revealedCulpritHistory: params.fullHistory ?? state.revealedCulpritHistory,
      pendingSearch: null,
      logs: [
        ...state.logs,
        makeLog(
          params.round,
          `${heliName}がビル ${bLabel} で犯人を発見！現行犯逮捕！`,
          'success',
        ),
      ],
    };
  }

  let nextClues = state.discoveredClues;
  let nextEmpties = state.emptySearches.filter(
    (e) => !(e.row === params.target.row && e.col === params.target.col),
  );
  const logs = [...state.logs];

  if (params.result === 'CLUE' && params.clueColor) {
    const already = state.discoveredClues.find(
      (c) => c.row === params.target.row && c.col === params.target.col,
    );
    if (!already) {
      nextClues = [
        ...state.discoveredClues,
        {
          row: params.target.row,
          col: params.target.col,
          color: params.clueColor,
          discoveredRound: params.round,
          ...(params.clueRound !== undefined ? { clueRound: params.clueRound } : {}),
        },
      ];
    } else if (params.clueRound !== undefined && already.clueRound === undefined) {
      nextClues = state.discoveredClues.map((c) =>
        c.row === params.target.row && c.col === params.target.col
          ? { ...c, clueRound: params.clueRound }
          : c,
      );
    }
    const roundSuffix =
      params.clueRound !== undefined ? `（第${params.clueRound}ラウンド）` : '';
    logs.push(
      makeLog(
        params.round,
        already
          ? `${heliName}がビル ${bLabel} の${getClueColorLabel(params.clueColor)}${roundSuffix}を再確認しました。`
          : `${heliName}がビル ${bLabel} で${getClueColorLabel(params.clueColor)}${roundSuffix}を発見！`,
        'clue',
      ),
    );
  } else {
    nextEmpties = [
      ...nextEmpties,
      {
        row: params.target.row,
        col: params.target.col,
        lastSearchedRound: params.round,
      },
    ];
    logs.push(makeLog(params.round, `${heliName}がビル ${bLabel} を捜索 → 異常なし。`, 'empty'));
  }

  return advanceAfterPoliceAction(
    {
      ...state,
      discoveredClues: nextClues,
      emptySearches: nextEmpties,
      policeActions: nextActions,
      pendingSearch: null,
    },
    nextHelis,
    logs,
    params.fullHistoryOnEscape,
  );
}

export function applyCulpritEscaped(
  state: PublicGameState,
  fullHistory: CulpritStep[],
): PublicGameState {
  return {
    ...state,
    phase: 'GAME_OVER',
    winner: 'culprit',
    winReason: 'ESCAPED',
    revealedCulpritHistory: fullHistory,
    pendingSearch: null,
  };
}
