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
    const movesFrom10 = getValidCulpritMoves(5, history);
    expect(movesFrom10).toEqual([{ row: 2, col: 0 }]);
    expect(isCulpritTrapped(5, history)).toBe(false);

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

  it('prevents heli collision and evaluates search results accurately without false clues', () => {
    let state = createInitialPublicState(1, { beginnerMode: false });
    state = applyPoliceSetup(state, 'H1', { row: 0, col: 0 });
    state = applyPoliceSetup(state, 'H2', { row: 0, col: 1 });
    state = applyPoliceSetup(state, 'H3', { row: 3, col: 3 });
    expect(state.phase).toBe('CULPRIT_TURN');

    const h1Moves = getValidHeliMoves('H1', state.helis);
    expect(h1Moves).toEqual([{ row: 1, col: 0 }]);

    const around00 = getBuildingsAroundIntersection({ row: 0, col: 0 });
    expect(around00.map((b) => bKey(b.row, b.col))).toEqual(['0,0', '0,1', '1,0', '1,1']);

    // 犯人経路: (0,0) -> (0,1)。隣接 (1,0) や (1,1) は未訪問なので絶対に EMPTY のまま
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
    expect(evaluateSearch({ row: 1, col: 0 }, culprit, true)).toEqual({ result: 'EMPTY' });
    expect(evaluateSearch({ row: 1, col: 1 }, culprit, true)).toEqual({ result: 'EMPTY' });
    expect(evaluateSearch({ row: 4, col: 4 }, culprit, true)).toEqual({ result: 'EMPTY' });
  });

  it('transitions a building accurately from EMPTY (before) -> ARREST (staying) -> CLUE (after)', () => {
    const target = { row: 1, col: 2 } as const;
    const step1: CulpritStep[] = [{ round: 1, row: 0, col: 2, color: 'yellow' }];
    expect(evaluateSearch(target, step1, true)).toEqual({ result: 'EMPTY' });

    const step2: CulpritStep[] = [
      ...step1,
      { round: 2, row: 1, col: 2, color: 'blue' },
    ];
    expect(evaluateSearch(target, step2, true)).toEqual({ result: 'ARREST' });

    const step3: CulpritStep[] = [
      ...step2,
      { round: 3, row: 2, col: 2, color: 'blue' },
    ];
    expect(evaluateSearch(target, step3, false)).toEqual({
      result: 'CLUE',
      clueColor: 'blue',
    });
  });

  it('does not duplicate discoveredClues on re-search and rejects out-of-range searches', () => {
    let state = createInitialPublicState(7, { beginnerMode: false });
    state = applyPoliceSetup(state, 'H1', { row: 0, col: 0 });
    state = applyPoliceSetup(state, 'H2', { row: 0, col: 3 });
    state = applyPoliceSetup(state, 'H3', { row: 3, col: 0 });

    state = applyCulpritMoved(state, 1);

    // 範囲外ビル (4,4) を H1 (0,0) で捜索しようとしても拒否される
    const rejected = applySearchResult(state, {
      heliId: 'H1',
      target: { row: 4, col: 4 },
      round: 1,
      result: 'EMPTY',
    });
    expect(rejected).toBe(state);

    // H1 が (0,0) で黄色痕跡を発見
    state = applySearchResult(state, {
      heliId: 'H1',
      target: { row: 0, col: 0 },
      round: 1,
      result: 'CLUE',
      clueColor: 'yellow',
    });
    expect(state.discoveredClues).toHaveLength(1);

    state = applySearchResult(state, {
      heliId: 'H2',
      target: { row: 0, col: 4 },
      round: 1,
      result: 'EMPTY',
    });
    state = applySearchResult(state, {
      heliId: 'H3',
      target: { row: 4, col: 0 },
      round: 1,
      result: 'EMPTY',
    });

    // R2 で H1 が同じ (0,0) を再捜索しても discoveredClues は増えない
    state = applyCulpritMoved(state, 2);
    state = applySearchResult(state, {
      heliId: 'H1',
      target: { row: 0, col: 0 },
      round: 2,
      result: 'CLUE',
      clueColor: 'yellow',
    });
    expect(state.discoveredClues).toHaveLength(1);
    expect(state.logs[state.logs.length - 1].text).toContain('再確認');
  });

  it('advances full 11 rounds to culprit escape if never caught', () => {
    let state = createInitialPublicState(99, { beginnerMode: false });
    state = applyPoliceSetup(state, 'H1', { row: 0, col: 0 });
    state = applyPoliceSetup(state, 'H2', { row: 0, col: 3 });
    state = applyPoliceSetup(state, 'H3', { row: 3, col: 0 });

    const escapeHistory: CulpritStep[] = Array.from({ length: 11 }, (_, idx) => ({
      round: idx + 1,
      row: 4,
      col: (idx % 5) as 0 | 1 | 2 | 3 | 4,
      color: getClueColorForRound(idx + 1),
    }));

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
        fullHistoryOnEscape: r === 11 ? escapeHistory : undefined,
      });
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner).toBe('culprit');
    expect(state.winReason).toBe('ESCAPED');
    expect(state.revealedCulpritHistory).toEqual(escapeHistory);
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
