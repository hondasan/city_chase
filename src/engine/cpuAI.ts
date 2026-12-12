import {
  ALL_HELI_IDS,
  BuildingCoord,
  BuildingPos,
  CpuDifficulty,
  CulpritStep,
  HeliId,
  IntersectionPos,
  PublicGameState,
} from '../types/game';
import {
  bKey,
  getAdjacentBuildings,
  getBuildingsAroundIntersection,
  getValidCulpritMoves,
  getValidHeliMoves,
  getValidHeliSearches,
  manhattanBuildings,
} from './rules';

export type CpuPoliceDecision =
  | { action: 'MOVE'; to: IntersectionPos }
  | { action: 'SEARCH'; target: BuildingPos };

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * 警察ヘリ3機の初期配置を返す。
 */
export function chooseCpuPoliceSetup(difficulty: CpuDifficulty): Record<HeliId, IntersectionPos> {
  if (difficulty === 'easy') {
    const all: IntersectionPos[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        all.push({ row: r as 0 | 1 | 2 | 3, col: c as 0 | 1 | 2 | 3 });
      }
    }
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    return { H1: all[0], H2: all[1], H3: all[2] };
  }

  // 上級: 3機の監視ビル重複を最小化しつつ、盤面を広くカバーする対角・分散配置（4パターンの反転・回転からランダム選択）
  const baseSets: IntersectionPos[][] = [
    [
      { row: 0, col: 0 },
      { row: 2, col: 1 },
      { row: 1, col: 3 },
    ],
    [
      { row: 0, col: 2 },
      { row: 2, col: 0 },
      { row: 2, col: 3 },
    ],
    [
      { row: 0, col: 1 },
      { row: 2, col: 3 },
      { row: 3, col: 0 },
    ],
    [
      { row: 1, col: 0 },
      { row: 0, col: 3 },
      { row: 3, col: 2 },
    ],
  ];
  const chosen = pickRandom(baseSets);
  return { H1: chosen[0], H2: chosen[1], H3: chosen[2] };
}

/**
 * 公開状態のみから犯人現在位置の確率分布（重みマップ）を推論する。
 * 秘密情報（culpritHistory）は一切参照しない。
 */
function buildCulpritLikelihoodMap(publicState: PublicGameState): Map<string, number> {
  const currentRound = publicState.round;
  const clueMap = new Map<string, { color: string; discoveredRound: number; clueRound?: number }>();
  for (const clue of publicState.discoveredClues) {
    clueMap.set(bKey(clue.row, clue.col), clue);
  }
  const emptyMap = new Map<string, number>();
  for (const emp of publicState.emptySearches) {
    emptyMap.set(bKey(emp.row, emp.col), emp.lastSearchedRound);
  }

  // 既にこのラウンドで捜索済みのビル（空振り or 痕跡確定）を把握
  const searchedThisRound = new Set(
    publicState.policeActions
      .filter((a) => a.round === currentRound && a.action === 'SEARCH')
      .map((a) => (a.action === 'SEARCH' ? bKey(a.target.row, a.target.col) : '')),
  );

  // 既知ラウンド制約（R1黄, R6赤, 初心者モードclueRound）を収集
  const knownAnchors: { pos: BuildingPos; clueRound: number }[] = [];
  for (const clue of publicState.discoveredClues) {
    if (clue.clueRound !== undefined) {
      knownAnchors.push({ pos: { row: clue.row, col: clue.col }, clueRound: clue.clueRound });
    } else if (clue.color === 'yellow') {
      knownAnchors.push({ pos: { row: clue.row, col: clue.col }, clueRound: 1 });
    } else if (clue.color === 'red') {
      knownAnchors.push({ pos: { row: clue.row, col: clue.col }, clueRound: 6 });
    }
  }

  const weights = new Map<string, number>();

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const pos: BuildingPos = { row: r as BuildingCoord, col: c as BuildingCoord };
      const key = bKey(r, c);

      // 既に発見されている痕跡のあるビル（＝過去ラウンドに通過済み）には犯人は戻れない
      if (clueMap.has(key)) {
        weights.set(key, 0);
        continue;
      }

      // 今ラウンドに既に捜索して逮捕できていないビルも0
      if (searchedThisRound.has(key)) {
        weights.set(key, 0);
        continue;
      }

      let valid = true;
      let score = 1.0;

      // 既知ラウンド痕跡との距離＆偶奇パリティ制約
      for (const anchor of knownAnchors) {
        const elapsed = currentRound - anchor.clueRound;
        if (elapsed <= 0) {
          valid = false;
          break;
        }
        const dist = manhattanBuildings(pos, anchor.pos);
        if (dist === 0 || dist > elapsed || dist % 2 !== elapsed % 2) {
          valid = false;
          break;
        }
        // 近い候補ほど確率密度が高い
        score += (6 - Math.min(5, dist)) * 0.6;
      }

      if (!valid) {
        weights.set(key, 0);
        continue;
      }

      // 色のみ分かっている青痕跡（ラウンド不明）への近接ボーナス
      for (const clue of publicState.discoveredClues) {
        if (clue.color === 'blue' && clue.clueRound === undefined) {
          const maxElapsed = Math.max(1, currentRound - 2);
          const dist = manhattanBuildings(pos, { row: clue.row, col: clue.col });
          if (dist <= maxElapsed) {
            const freshness = clue.discoveredRound / Math.max(1, currentRound);
            score += (5 - Math.min(4, dist)) * (0.5 + freshness);
          }
        }
      }

      // 直近で空振りだったマスほど今は不在である可能性が高い（ただし時間経過で侵入あり得る）
      const lastEmpty = emptyMap.get(key);
      if (lastEmpty !== undefined) {
        const ago = currentRound - lastEmpty;
        if (ago === 0) {
          score = 0;
        } else if (ago === 1) {
          score *= 0.45;
        } else if (ago === 2) {
          score *= 0.72;
        }
      }

      weights.set(key, score);
    }
  }

  return weights;
}

/**
 * 警察CPUの行動を決定（公開情報のみ使用）。
 */
export function chooseCpuPoliceAction(
  publicState: PublicGameState,
  heliId: HeliId,
  difficulty: CpuDifficulty,
): CpuPoliceDecision {
  const validSearches = getValidHeliSearches(heliId, publicState.helis);
  const validMoves = getValidHeliMoves(heliId, publicState.helis);

  const clueSet = new Set(publicState.discoveredClues.map((c) => bKey(c.row, c.col)));
  const searchedThisRound = new Set(
    publicState.policeActions
      .filter((a) => a.round === publicState.round && a.action === 'SEARCH')
      .map((a) => (a.action === 'SEARCH' ? bKey(a.target.row, a.target.col) : '')),
  );

  if (difficulty === 'easy') {
    const freshSearches = validSearches.filter(
      (b) => !clueSet.has(bKey(b.row, b.col)) && !searchedThisRound.has(bKey(b.row, b.col)),
    );
    if (freshSearches.length > 0 && (validMoves.length === 0 || Math.random() < 0.65)) {
      return { action: 'SEARCH', target: pickRandom(freshSearches) };
    }
    if (validMoves.length > 0) {
      return { action: 'MOVE', to: pickRandom(validMoves) };
    }
    return { action: 'SEARCH', target: pickRandom(validSearches) };
  }

  // 上級: 候補推論マップを使って期待値が最大の捜索 or 移動を選択
  const likelihood = buildCulpritLikelihoodMap(publicState);
  const emptyMap = new Map<string, number>();
  for (const e of publicState.emptySearches) {
    emptyMap.set(bKey(e.row, e.col), e.lastSearchedRound);
  }

  let bestSearch: { target: BuildingPos; score: number } | null = null;
  for (const b of validSearches) {
    const k = bKey(b.row, b.col);
    if (clueSet.has(k) || searchedThisRound.has(k)) continue;
    let s = likelihood.get(k) ?? 0;
    // 全く未捜索のビルには情報収集価値を加点
    if (!emptyMap.has(k)) {
      s += 0.35;
    }
    if (!bestSearch || s > bestSearch.score) {
      bestSearch = { target: b, score: s };
    }
  }

  // 他のヘリの現在位置がカバーするビル（重複を嫌うため）
  const otherCovered = new Set<string>();
  for (const id of ALL_HELI_IDS) {
    if (id === heliId) continue;
    const pos = publicState.helis[id].pos;
    if (!pos) continue;
    for (const b of getBuildingsAroundIntersection(pos)) {
      otherCovered.add(bKey(b.row, b.col));
    }
  }

  let bestMove: { to: IntersectionPos; score: number } | null = null;
  for (const m of validMoves) {
    const around = getBuildingsAroundIntersection(m);
    let maxVal = 0;
    let sumVal = 0;
    for (const b of around) {
      const k = bKey(b.row, b.col);
      const val = (likelihood.get(k) ?? 0) * (otherCovered.has(k) ? 0.55 : 1.0);
      if (val > maxVal) maxVal = val;
      sumVal += val;
    }
    const moveScore = maxVal * 0.7 + sumVal * 0.28;
    if (!bestMove || moveScore > bestMove.score) {
      bestMove = { to: m, score: moveScore };
    }
  }

  // 現在の周囲に有望候補がある場合は捜索を優先、なければ高期待値の交差点へ移動
  if (bestSearch && (!bestMove || bestSearch.score >= bestMove.score * 0.58 || bestSearch.score >= 1.2)) {
    return { action: 'SEARCH', target: bestSearch.target };
  }
  if (bestMove) {
    return { action: 'MOVE', to: bestMove.to };
  }
  if (bestSearch) {
    return { action: 'SEARCH', target: bestSearch.target };
  }
  return { action: 'SEARCH', target: pickRandom(validSearches) };
}

/**
 * 犯人の移動先から到達可能な未訪問マス数（袋小路回避用BFS）
 */
function countReachableUnvisited(start: BuildingPos, visitedKeys: Set<string>, limit = 14): number {
  const queue: BuildingPos[] = [start];
  const seen = new Set<string>([...visitedKeys, bKey(start.row, start.col)]);
  let count = 0;

  while (queue.length > 0 && count < limit) {
    const curr = queue.shift()!;
    count++;
    for (const nb of getAdjacentBuildings(curr)) {
      const k = bKey(nb.row, nb.col);
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(nb);
      }
    }
  }
  return count;
}

/**
 * 犯人CPUの移動先を決定。
 */
export function chooseCpuCulpritMove(
  publicState: PublicGameState,
  culpritHistory: CulpritStep[],
  round: number,
  difficulty: CpuDifficulty,
): BuildingPos {
  const validMoves = getValidCulpritMoves(round, culpritHistory);
  if (validMoves.length === 1) return validMoves[0];

  const heliCovered = new Set<string>();
  const heliCenters: BuildingPos[] = [];
  for (const id of ALL_HELI_IDS) {
    const pos = publicState.helis[id].pos;
    if (!pos) continue;
    for (const b of getBuildingsAroundIntersection(pos)) {
      heliCovered.add(bKey(b.row, b.col));
      heliCenters.push(b);
    }
  }

  if (difficulty === 'easy') {
    // 初級: ヘリ真下の危険マスだけ軽く避けつつランダム寄り
    const safe = validMoves.filter((m) => !heliCovered.has(bKey(m.row, m.col)));
    if (safe.length > 0 && Math.random() < 0.7) {
      return pickRandom(safe);
    }
    return pickRandom(validMoves);
  }

  const visitedKeys = new Set(culpritHistory.map((s) => bKey(s.row, s.col)));
  const emptyKeys = new Set(publicState.emptySearches.map((e) => bKey(e.row, e.col)));

  let bestScore = -Infinity;
  let bestMoves: BuildingPos[] = [];

  for (const move of validMoves) {
    const k = bKey(move.row, move.col);
    let score = 0;

    // 1. ヘリの捜索範囲に入らないことを最優先
    if (heliCovered.has(k)) {
      score -= 100;
    }

    // 2. 次のターン以降に詰まないよう、到達可能スペースと隣接未訪問数を評価
    const reachable = countReachableUnvisited(move, visitedKeys);
    const nextMoves = getAdjacentBuildings(move).filter(
      (n) => !visitedKeys.has(bKey(n.row, n.col)),
    ).length;
    score += reachable * 2.2 + nextMoves * 4.5;
    if (nextMoves === 0 && round < 11) {
      score -= 80;
    }

    // 3. ヘリ群からの距離を取る
    let minDist = 99;
    for (const h of heliCenters) {
      const d = manhattanBuildings(move, h);
      if (d < minDist) minDist = d;
    }
    score += minDist * 3.0;

    // 4. 警察が以前「空」と判定したマスへ潜り込む心理戦ボーナス
    if (emptyKeys.has(k) && !heliCovered.has(k)) {
      score += 4.0;
    }

    // 5. Round 1 や Round 6（色がつく重要手掛かり）は中央寄り・端すぎ回避の微調整
    if (round === 1 || round === 6) {
      const centerDist = Math.abs(move.row - 2) + Math.abs(move.col - 2);
      score -= centerDist * 0.6;
    }

    // わずかなランダム揺らぎで毎試合の展開を変える
    score += Math.random() * 1.4;

    if (score > bestScore + 0.001) {
      bestScore = score;
      bestMoves = [move];
    } else if (Math.abs(score - bestScore) <= 0.001) {
      bestMoves.push(move);
    }
  }

  return pickRandom(bestMoves);
}
