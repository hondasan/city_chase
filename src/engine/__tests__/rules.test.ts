import { describe, expect, it } from 'vitest';
import {
  applyCulpritMoved,
  applyCulpritTrapped,
  applyPoliceMove,
  applyPoliceSetup,
  applySearchResult,
  bKey,
  createInitialPublicState,
  evaluateSearch,
  generateCityLayout,
  getBuildingsAroundIntersection,
  getClueColorForRound,
  getValidCulpritMoves,
  getValidHeliMoves,
  isCulpritTrapped,
  isNearMiss,
} from '../rules';
import { CulpritStep } from '../../types/game';

describe('rules', () => {
  it('generates 25 buildings with 10 high-rise and 15 low-rise deterministically', () => {
    const a = generateCityLayout(12345);
    const b = generateCityLayout(12345);
    expect(a).toHaveLength(25);
    expect(a).toEqual(b);
    expect(a.filter((x) => x.isHighRise)).toHaveLength(10);
    expect(a.filter((x) => !x.isHighRise)).toHaveLength(15);
  });

  it('assigns clue colors correctly per round', () => {
    expect(getClueColorForRound(1)).toBe('yellow');
    expect(getClueColorForRound(2)).toBe('blue');
    expect(getClueColorForRound(6)).toBe('red');
    expect(getClueColorForRound(11)).toBe('blue');
  });

  it('enforces orthogonal non-revisiting culprit moves and detects trapped state', () => {
    const r1Moves = getValidCulpritMoves(1, []);
    expect(r1Moves).toHaveLength(25);

    const history: CulpritStep[] = [
      { round: 1, row: 0, col: 0, color: 'yellow' },
      { round: 2, row: 0, col: 1, color: 'blue' },
      { round: 3, row: 1, col: 1, color: 'blue' },
      { round: 4, row: 1, col: 0, color: 'blue' },
    ];
    // (1,0) の隣接は (0,0)[訪問済], (1,1)[訪問済], (2,0)[未訪問]
    const movesFrom10 = getValidCulpritMoves(5, history);
    expect(movesFrom10).toEqual([{ row: 2, col: 0 }]);
    expect(isCulpritTrapped(5, history)).toBe(false);

    // 周囲すべて訪問済みにするケース: (0,0)から(0,1)->(1,1)->(1,0)->(2,0)->(2,1)->(3,1)->(3,0) などではなく、
    // 単純に角 (0,0) に隣接する (0,1) と (1,0) を既に訪問済みにしてから (0,0) に到達した場合をテスト
    const trappedHistory: CulpritStep[] = [
      { round: 1, row: 0, col: 2, color: 'yellow' },
      { round: 2, row: 0, col: 1, color: 'blue' },
      { round: 3, row: 1, col: 1, color: 'blue' },
      { round: 4, row: 1, col: 0, color: 'blue' },
      // ここからは (2,0) か (0,0) だが、もし先に (0,1) と (1,0) を埋めて (0,0) に戻る経路:
    ];
    expect(isCulpritTrapped(5, trappedHistory)).toBe(false);

    // (0,1) -> (1,1) -> (1,0) -> (2,0) -> (2,1) -> (1,2)... の代わりに直接詰む小ループ:
    // (0,2) -> (0,1) -> (1,1) -> (1,0) -> (2,0)... ではなく、隅(0,0)の隣接2マス(0,1),(1,0)が訪問済みで最後に(0,0)に入ることは4近傍2部グラフ上できないため、
    // 3マス囲み: (1,1) の周囲4マス (0,1),(2,1),(1,0),(1,2) が全て訪問済みのとき (1,1) が詰む。
    const deadEndHistory: CulpritStep[] = [
      { round: 1, row: 0, col: 0, color: 'yellow' },
      { round: 2, row: 0, col: 1, color: 'blue' },
      { round: 3, row: 0, col: 2, color: 'blue' },
      { round: 4, row: 1, col: 2, color: 'blue' },
      { round: 5, row: 2, col: 2, color: 'blue' },
      { round: 6, row: 2, col: 1, color: 'red' },
      { round: 7, row: 2, col: 0, color: 'blue' },
      { round: 8, row: 1, col: 0, color: 'blue' },
      { round: 9, row: 1, col: 1, color: 'blue' },
    ];
    expect(getValidCulpritMoves(10, deadEndHistory)).toEqual([]);
    expect(isCulpritTrapped(10, deadEndHistory)).toBe(true);
  });

  it('prevents heli collision and evaluates search results with beginnerMode option', () => {
    let state = createInitialPublicState(1, { beginnerMode: false });
    state = applyPoliceSetup(state, 'H1', { row: 0, col: 0 });
    state = applyPoliceSetup(state, 'H2', { row: 0, col: 1 });
    state = applyPoliceSetup(state, 'H3', { row: 3, col: 3 });
    expect(state.phase).toBe('CULPRIT_TURN');

    const h1Moves = getValidHeliMoves('H1', state.helis);
    // (0,1) には H2 がいるので移動不可、(1,0) のみ
    expect(h1Moves).toEqual([{ row: 1, col: 0 }]);

    const around00 = getBuildingsAroundIntersection({ row: 0, col: 0 });
    expect(around00.map((b) => bKey(b.row, b.col))).toEqual(['0,0', '0,1', '1,0', '1,1']);

    const culprit: CulpritStep[] = [
      { round: 1, row: 0, col: 0, color: 'yellow' },
      { round: 2, row: 0, col: 1, color: 'blue' },
    ];
    expect(evaluateSearch({ row: 0, col: 1 }, culprit, false)).toEqual({ result: 'ARREST' });
    expect(evaluateSearch({ row: 0, col: 0 }, culprit, false)).toEqual({
      result: 'CLUE',
      clueColor: 'yellow',
    });
    expect(evaluateSearch({ row: 0, col: 0 }, culprit, true)).toEqual({
      result: 'CLUE',
      clueColor: 'yellow',
      clueRound: 1,
    });
    expect(evaluateSearch({ row: 4, col: 4 }, culprit, true)).toEqual({ result: 'EMPTY' });
    expect(isNearMiss({ row: 0, col: 0 }, { row: 0, col: 1 })).toBe(true);
    expect(isNearMiss({ row: 1, col: 0 }, { row: 0, col: 1 })).toBe(false);
  });

  it('advances full 11 rounds to culprit escape if never caught', () => {
    let state = createInitialPublicState(99, { beginnerMode: false });
    state = applyPoliceSetup(state, 'H1', { row: 0, col: 0 });
    state = applyPoliceSetup(state, 'H2', { row: 0, col: 3 });
    state = applyPoliceSetup(state, 'H3', { row: 3, col: 0 });

    for (let r = 1; r <= 11; r++) {
      state = applyCulpritMoved(state, r);
      expect(state.phase).toBe('POLICE_TURN');
      expect(state.round).toBe(r);

      state = applySearchResult(state, {
        heliId: 'H1',
        target: { row: 0, col: 0 },
        round: r,
        result: 'EMPTY',
      });
      state = applySearchResult(state, {
        heliId: 'H2',
        target: { row: 0, col: 4 },
        round: r,
        result: 'EMPTY',
      });
      state = applySearchResult(state, {
        heliId: 'H3',
        target: { row: 4, col: 0 },
        round: r,
        result: 'EMPTY',
      });
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner).toBe('culprit');
    expect(state.winReason).toBe('ESCAPED');
  });

  it('handles move and trapped transition properly', () => {
    let state = createInitialPublicState(42, { beginnerMode: true });
    state = applyPoliceSetup(state, 'H1', { row: 0, col: 0 });
    state = applyPoliceSetup(state, 'H2', { row: 1, col: 1 });
    state = applyPoliceSetup(state, 'H3', { row: 2, col: 2 });
    state = applyCulpritMoved(state, 1);
    state = applyPoliceMove(state, 'H1', { row: 1, col: 0 });
    expect(state.helis.H1.pos).toEqual({ row: 1, col: 0 });
    expect(state.helis.H1.actedThisRound).toBe(true);

    const trapped = applyCulpritTrapped(state, 5, [
      { round: 1, row: 0, col: 0, color: 'yellow' },
    ]);
    expect(trapped.phase).toBe('GAME_OVER');
    expect(trapped.winner).toBe('police');
    expect(trapped.winReason).toBe('TRAPPED');
  });
});
