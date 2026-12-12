import { describe, expect, it } from 'vitest';
import {
  chooseCpuCulpritMove,
  chooseCpuPoliceAction,
  chooseCpuPoliceSetup,
} from '../cpuAI';
import {
  applyCulpritEscaped,
  applyCulpritMoved,
  applyCulpritTrapped,
  applyPoliceMove,
  applyPoliceSetup,
  applySearchResult,
  createInitialPublicState,
  evaluateSearch,
  getClueColorForRound,
  isCulpritTrapped,
} from '../rules';
import { ALL_HELI_IDS, CpuDifficulty, CulpritStep } from '../../types/game';

function runSimulatedGame(difficulty: CpuDifficulty, seed: number) {
  let state = createInitialPublicState(seed, {
    beginnerMode: false,
    cpuDifficulty: difficulty,
  });
  const setup = chooseCpuPoliceSetup(difficulty);
  for (const id of ALL_HELI_IDS) {
    state = applyPoliceSetup(state, id, setup[id]);
  }
  const history: CulpritStep[] = [];

  while (state.phase !== 'GAME_OVER') {
    if (state.phase === 'CULPRIT_TURN') {
      if (isCulpritTrapped(state.round, history)) {
        state = applyCulpritTrapped(state, state.round, history);
        break;
      }
      const nextPos = chooseCpuCulpritMove(state, history, state.round, difficulty);
      history.push({
        round: state.round,
        row: nextPos.row,
        col: nextPos.col,
        color: getClueColorForRound(state.round),
      });
      state = applyCulpritMoved(state, state.round);
    } else if (state.phase === 'POLICE_TURN') {
      for (const id of ALL_HELI_IDS) {
        if (state.phase !== 'POLICE_TURN') break;
        const decision = chooseCpuPoliceAction(state, id, difficulty);
        if (decision.action === 'MOVE') {
          state = applyPoliceMove(state, id, decision.to);
        } else {
          const ev = evaluateSearch(decision.target, history, state.settings.beginnerMode);
          state = applySearchResult(state, {
            heliId: id,
            target: decision.target,
            round: state.round,
            result: ev.result,
            clueColor: ev.clueColor,
            clueRound: ev.clueRound,
            fullHistory: ev.result === 'ARREST' ? history : undefined,
          });
        }
      }
    }
  }

  if (state.winReason === 'ESCAPED' && !state.revealedCulpritHistory) {
    state = applyCulpritEscaped(state, history);
  }
  return state;
}

describe('cpuAI', () => {
  it('completes full games cleanly on both easy and hard difficulties without illegal states', () => {
    for (const diff of ['easy', 'hard'] as const) {
      for (let i = 0; i < 10; i++) {
        const finalState = runSimulatedGame(diff, 1000 + i);
        expect(finalState.phase).toBe('GAME_OVER');
        expect(['police', 'culprit']).toContain(finalState.winner);
        expect(finalState.revealedCulpritHistory).not.toBeNull();
        expect(finalState.revealedCulpritHistory!.length).toBeGreaterThanOrEqual(1);
        expect(finalState.revealedCulpritHistory!.length).toBeLessThanOrEqual(11);
      }
    }
  });
});
