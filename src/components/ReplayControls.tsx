import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  UserX,
} from 'lucide-react';
import {
  CulpritStep,
  HeliId,
  IntersectionPos,
  PlayMode,
  PublicGameState,
} from '../types/game';
import { formatBuildingLabel, getHeliDisplayName } from '../engine/rules';
import { ReplayFrameView } from './GameBoard';

export function buildReplayFrames(publicState: PublicGameState): {
  frames: ReplayFrameView[];
  totalSearches: number;
} {
  const history = publicState.revealedCulpritHistory ?? [];
  const currentHelis: Record<HeliId, IntersectionPos | null> = {
    H1: null,
    H2: null,
    H3: null,
  };

  for (const s of publicState.setupHistory) {
    currentHelis[s.heliId] = s.pos;
  }

  const frames: ReplayFrameView[] = [];
  let totalSearches = 0;

  if (history.length > 0) {
    frames.push({
      round: 0,
      label: '初期配置',
      helis: { ...currentHelis },
      culpritHistoryVisible: [],
      showAllTrails: false,
    });
  }

  const maxRound = history.length > 0 ? history[history.length - 1].round : publicState.round;
  const visibleSteps: CulpritStep[] = [];

  for (let r = 1; r <= maxRound; r++) {
    const step = history.find((s) => s.round === r);
    if (step) {
      visibleSteps.push(step);
      frames.push({
        round: r,
        label: `第${r}ラウンド 犯人潜伏 (${formatBuildingLabel(step.row, step.col)})`,
        helis: { ...currentHelis },
        culpritHistoryVisible: [...visibleSteps],
        showAllTrails: false,
      });
    }

    const roundActions = publicState.policeActions.filter((a) => a.round === r);

    for (const act of roundActions) {
      const heliName = getHeliDisplayName(act.heliId);
      if (act.action === 'MOVE') {
        currentHelis[act.heliId] = act.to;
        frames.push({
          round: r,
          label: `第${r}ラウンド ${heliName} 移動`,
          helis: { ...currentHelis },
          culpritHistoryVisible: [...visibleSteps],
          showAllTrails: false,
        });
      } else {
        totalSearches++;
        frames.push({
          round: r,
          label: `第${r}ラウンド ${heliName} 捜索 ${formatBuildingLabel(act.target.row, act.target.col)}`,
          helis: { ...currentHelis },
          culpritHistoryVisible: [...visibleSteps],
          activeSearch: {
            heliId: act.heliId,
            target: act.target,
            result: act.result,
          },
          showAllTrails: false,
        });
      }
    }
  }

  const fullViewFrame: ReplayFrameView = {
    round: maxRound,
    label: '全逃走ルート表示',
    helis: {
      H1: publicState.helis.H1.pos,
      H2: publicState.helis.H2.pos,
      H3: publicState.helis.H3.pos,
    },
    culpritHistoryVisible: history,
    showAllTrails: true,
  };

  return {
    frames: [fullViewFrame, ...frames],
    totalSearches,
  };
}

interface ReplayControlsProps {
  layout: 'mobile' | 'desktop';
  publicState: PublicGameState;
  playMode: PlayMode;
  isHost: boolean;
  frameIndex: number;
  frames: ReplayFrameView[];
  totalSearches: number;
  onChangeFrame: (index: number) => void;
  onRematch: (swapRoles: boolean) => void;
  onBackToLobby: () => void;
}

export const ReplayControls: React.FC<ReplayControlsProps> = ({
  layout,
  publicState,
  playMode,
  isHost,
  frameIndex,
  frames,
  totalSearches,
  onChangeFrame,
  onRematch,
  onBackToLobby,
}) => {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      onChangeFrame(
        frameIndex + 1 >= frames.length ? 0 : frameIndex + 1,
      );
    }, 950);
    return () => window.clearInterval(timer);
  }, [playing, frameIndex, frames.length, onChangeFrame]);

  useEffect(() => {
    if (playing && frameIndex === frames.length - 1) {
      const stopTimer = window.setTimeout(() => setPlaying(false), 1100);
      return () => window.clearTimeout(stopTimer);
    }
  }, [playing, frameIndex, frames.length]);

  const currentFrame = frames[frameIndex] ?? frames[0];
  const winnerPolice = publicState.winner === 'police';
  const reasonText = useMemo(() => {
    switch (publicState.winReason) {
      case 'ARREST':
        return '現行犯逮捕';
      case 'TRAPPED':
        return '完全包囲';
      case 'ESCAPED':
        return '11ラウンド逃げ切り';
      default:
        return '決着';
    }
  }, [publicState.winReason]);

  const togglePlay = () => {
    if (!playing && frameIndex === 0 && frames.length > 1) {
      onChangeFrame(1);
    }
    setPlaying((prev) => !prev);
  };

  const canRematchControl = playMode !== 'online' || isHost;

  if (layout === 'mobile') {
    return (
      <div className="h-[138px] shrink-0 px-3 py-2 console-panel border-x-0 border-b-0 flex flex-col justify-between gap-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            {winnerPolice ? (
              <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
            ) : (
              <UserX className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="font-black text-white truncate">
              {winnerPolice ? '警察の勝利' : '犯人の勝利'}
            </span>
            <span className="text-[11px] text-slate-300 truncate">
              （{reasonText}・第{publicState.round}回）
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300 shrink-0">
            <span>痕跡:{publicState.discoveredClues.length}個</span>
            <span className="text-cyan-300">捜索:{totalSearches}回</span>
          </div>
        </div>

        {/* ふりかえりシーク＆ボタン */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            className="btn-console p-1.5 rounded-lg bg-gradient-to-b from-cyan-400 to-cyan-600 text-slate-950 font-bold shrink-0"
            aria-label={playing ? '一時停止' : '再生'}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onChangeFrame(Math.max(0, frameIndex - 1));
            }}
            className="p-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200 shrink-0"
            aria-label="前の手へ"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={frameIndex}
            onChange={(e) => {
              setPlaying(false);
              onChangeFrame(Number(e.target.value));
            }}
            className="flex-1 accent-cyan-400 h-1.5"
          />
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onChangeFrame(Math.min(frames.length - 1, frameIndex + 1));
            }}
            className="p-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200 shrink-0"
            aria-label="次の手へ"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono text-slate-300 w-10 text-right shrink-0">
            {frameIndex}/{Math.max(0, frames.length - 1)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] text-cyan-200 font-semibold truncate flex-1">
            {currentFrame?.label}
          </span>
          {canRematchControl ? (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onRematch(true)}
                className="btn-console px-2.5 py-1.5 rounded-lg bg-gradient-to-b from-rose-400 to-rose-600 text-white text-[11px] font-black"
              >
                交代再戦
              </button>
              <button
                type="button"
                onClick={() => onRematch(false)}
                className="btn-console px-2.5 py-1.5 rounded-lg bg-gradient-to-b from-cyan-400 to-cyan-600 text-slate-950 text-[11px] font-black"
              >
                もう1戦
              </button>
              <button
                type="button"
                onClick={onBackToLobby}
                className="px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200 text-[11px] font-bold"
              >
                戻る
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onBackToLobby}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200 text-[11px] font-bold shrink-0"
            >
              退出
            </button>
          )}
        </div>
      </div>
    );
  }

  /* PC / 横画面用リプレイサイドバー */
  return (
    <div className="console-panel rounded-2xl p-4 flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
            winnerPolice
              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
              : 'bg-rose-500/20 border-rose-400/50 text-rose-300'
          }`}
        >
          <Trophy className="w-5 h-5" />
        </div>
        <div>
          <div className="text-base font-black text-white">
            {winnerPolice ? '警察チームの勝利！' : '犯人の逃走成功！'}
          </div>
          <div className="text-xs text-slate-300">
            {reasonText}（第{publicState.round}ラウンド決着）
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl console-subcard p-2">
          <div className="text-[10px] text-slate-400 font-bold">決着</div>
          <div className="text-sm font-black text-white">第{publicState.round}回</div>
        </div>
        <div className="rounded-xl console-subcard p-2">
          <div className="text-[10px] text-slate-400 font-bold">見つけた痕跡</div>
          <div className="text-sm font-black text-sky-300">
            {publicState.discoveredClues.length}個
          </div>
        </div>
        <div className="rounded-xl console-subcard p-2">
          <div className="text-[10px] text-slate-400 font-bold">捜索回数</div>
          <div className="text-sm font-black text-cyan-300">{totalSearches}回</div>
        </div>
      </div>

      {/* タイムライン制御 */}
      <div className="rounded-xl console-subcard p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-extrabold text-cyan-300 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            逃走ルートふりかえり
          </span>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onChangeFrame(0);
            }}
            className="text-[11px] text-slate-300 hover:text-white inline-flex items-center gap-1 font-bold"
          >
            <RotateCcw className="w-3 h-3" />
            全体表示
          </button>
        </div>

        <div className="text-xs text-slate-100 font-semibold truncate">{currentFrame?.label}</div>

        <input
          type="range"
          min={0}
          max={Math.max(0, frames.length - 1)}
          value={frameIndex}
          onChange={(e) => {
            setPlaying(false);
            onChangeFrame(Number(e.target.value));
          }}
          className="w-full accent-cyan-400"
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onChangeFrame(Math.max(0, frameIndex - 1));
            }}
            className="btn-console px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-100 text-xs font-bold"
          >
            前へ
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className="btn-console flex-1 py-1.5 rounded-lg bg-gradient-to-b from-cyan-400 to-cyan-600 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? '一時停止' : '再生'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onChangeFrame(Math.min(frames.length - 1, frameIndex + 1));
            }}
            className="btn-console px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-100 text-xs font-bold"
          >
            次へ
          </button>
        </div>
      </div>

      {/* 再戦コントロール */}
      <div className="flex flex-col gap-2">
        {canRematchControl ? (
          <>
            <button
              type="button"
              onClick={() => onRematch(true)}
              className="btn-console w-full py-2.5 rounded-xl bg-gradient-to-b from-rose-400 to-rose-600 text-white font-black text-xs"
            >
              役割を交代してもう1戦
            </button>
            <button
              type="button"
              onClick={() => onRematch(false)}
              className="btn-console w-full py-2.5 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-600 text-slate-950 font-black text-xs"
            >
              同じ役割でもう1戦
            </button>
          </>
        ) : (
          <div className="text-xs text-slate-300 text-center py-1 font-semibold">
            主催者の再戦操作を待っています…
          </div>
        )}
        <button
          type="button"
          onClick={onBackToLobby}
          className="btn-console w-full py-2 rounded-xl bg-slate-800 border border-slate-600/60 text-slate-200 text-xs font-bold"
        >
          {playMode === 'online' ? 'ロビーへ戻る' : 'タイトルへ戻る'}
        </button>
      </div>
    </div>
  );
};
