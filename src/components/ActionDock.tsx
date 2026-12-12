import React from 'react';
import {
  Check,
  Crosshair,
  HelpCircle,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import {
  ALL_HELI_IDS,
  HELI_CONFIG,
  HeliId,
  PlayMode,
  PlayerRole,
  PublicGameState,
} from '../types/game';
import { formatBuildingLabel, formatIntersectionLabel } from '../engine/rules';
import { BoardSelectionPreview } from './GameBoard';

interface ActionDockProps {
  layout: 'mobile' | 'desktop';
  publicState: PublicGameState;
  playMode: PlayMode;
  viewerRole: PlayerRole;
  canInteract: boolean;
  myHelis: HeliId[];
  selectedHeliId: HeliId | null;
  setupHeliId: HeliId | null;
  validCulpritMovesCount: number;
  culpritCurrentPos: { row: number; col: number } | null;
  preview: BoardSelectionPreview;
  noteMode: 'none' | 'suspect' | 'clear';
  pinMode: boolean;
  showPinButton: boolean;
  onSelectHeli: (id: HeliId) => void;
  onToggleNoteMode: (mode: 'suspect' | 'clear') => void;
  onTogglePinMode: () => void;
  onConfirm: () => void;
  onCancelPreview: () => void;
}

export const ActionDock: React.FC<ActionDockProps> = ({
  layout,
  publicState,
  viewerRole,
  canInteract,
  myHelis,
  selectedHeliId,
  setupHeliId,
  validCulpritMovesCount,
  culpritCurrentPos,
  preview,
  noteMode,
  pinMode,
  showPinButton,
  onSelectHeli,
  onToggleNoteMode,
  onTogglePinMode,
  onConfirm,
  onCancelPreview,
}) => {
  const isPolice = viewerRole === 'police';

  const previewSummary = (() => {
    if (!preview) return null;
    if (preview.kind === 'SETUP') {
      return `${HELI_CONFIG[preview.heliId].label} → 交差点 ${formatIntersectionLabel(preview.pos.row, preview.pos.col)} に配置`;
    }
    if (preview.kind === 'MOVE') {
      return `${HELI_CONFIG[preview.heliId].label} → 交差点 ${formatIntersectionLabel(preview.to.row, preview.to.col)} へ移動`;
    }
    if (preview.kind === 'SEARCH') {
      return `${HELI_CONFIG[preview.heliId].label} → ビル ${formatBuildingLabel(preview.target.row, preview.target.col)} を捜索`;
    }
    if (preview.kind === 'CULPRIT_MOVE') {
      return `ビル ${formatBuildingLabel(preview.pos.row, preview.pos.col)} に潜伏`;
    }
    return null;
  })();

  const setupHeliLabel = setupHeliId ? HELI_CONFIG[setupHeliId].label : '';
  const roundTraceText =
    publicState.round === 1
      ? '第1ラウンド・黄色い痕跡'
      : publicState.round === 6
        ? '第6ラウンド・赤い痕跡'
        : `第${publicState.round}ラウンド・青い痕跡`;

  if (layout === 'mobile') {
    return (
      <div className="h-[118px] shrink-0 px-3 py-2 console-panel border-x-0 border-b-0 flex flex-col justify-between gap-1.5">
        {isPolice ? (
          <>
            {/* 上段: ヘリ3機切替 + メモ/ピン */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 flex-1 min-w-0">
                {ALL_HELI_IDS.map((id) => {
                  const cfg = HELI_CONFIG[id];
                  const heli = publicState.helis[id];
                  const owned = myHelis.includes(id);
                  const active =
                    publicState.phase === 'POLICE_SETUP'
                      ? setupHeliId === id
                      : selectedHeliId === id;
                  const disabled =
                    !owned ||
                    (publicState.phase === 'POLICE_TURN' && heli.actedThisRound) ||
                    publicState.phase === 'POLICE_SETUP';

                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={disabled || !canInteract}
                      onClick={() => onSelectHeli(id)}
                      className={`flex-1 min-w-0 px-1.5 py-1.5 rounded-lg border text-[11px] font-extrabold flex items-center justify-center gap-1 transition ${
                        active
                          ? `${cfg.bgClass} ${cfg.borderClass} ${cfg.textClass}`
                          : 'console-subcard text-slate-300'
                      } ${
                        heli.actedThisRound && publicState.phase === 'POLICE_TURN'
                          ? 'opacity-45'
                          : !owned
                            ? 'opacity-50'
                            : ''
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: cfg.color }}
                      />
                      <span className="truncate">{cfg.label}</span>
                      <span className="text-[10px] opacity-80 shrink-0">
                        {publicState.phase === 'POLICE_SETUP'
                          ? heli.pos
                            ? '済'
                            : setupHeliId === id
                              ? '配置'
                              : '待'
                          : heli.actedThisRound
                            ? '済'
                            : owned
                              ? '可'
                              : '他'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleNoteMode('suspect')}
                  title="メモ: 怪しい (?)"
                  className={`p-1.5 rounded-lg border text-xs transition ${
                    noteMode === 'suspect'
                      ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                      : 'bg-slate-800 border-slate-600/60 text-slate-400'
                  }`}
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleNoteMode('clear')}
                  title="メモ: ないはず (×)"
                  className={`p-1.5 rounded-lg border text-xs transition ${
                    noteMode === 'clear'
                      ? 'bg-slate-600/60 border-slate-300 text-white'
                      : 'bg-slate-800 border-slate-600/60 text-slate-400'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
                {showPinButton && (
                  <button
                    type="button"
                    onClick={onTogglePinMode}
                    title="作戦ピン"
                    className={`p-1.5 rounded-lg border text-xs transition ${
                      pinMode
                        ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300'
                        : 'bg-slate-800 border-slate-600/60 text-slate-400'
                    }`}
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* 下段: ガイド＆確定ボタン */}
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 text-xs text-slate-300 truncate">
                {pinMode ? (
                  <span className="text-cyan-300 font-bold">
                    ピンモード：仲間に合図する場所をタップ
                  </span>
                ) : noteMode !== 'none' ? (
                  <span className="text-amber-300 font-bold">
                    メモ（{noteMode === 'suspect' ? '?' : '×'}）：ビルをタップ
                  </span>
                ) : previewSummary ? (
                  <span className="text-emerald-300 font-bold">{previewSummary}</span>
                ) : !canInteract ? (
                  <span className="text-slate-400">
                    {publicState.phase === 'CULPRIT_TURN'
                      ? '犯人が潜伏先を選んでいます…'
                      : 'ほかのプレイヤーを待っています…'}
                  </span>
                ) : publicState.phase === 'POLICE_SETUP' ? (
                  <span>{setupHeliLabel}の初期位置（緑の交差点）を選択</span>
                ) : (
                  <span>移動（緑）または捜索（黄枠）をタップ</span>
                )}
              </div>

              {preview && canInteract && (
                <button
                  type="button"
                  onClick={onCancelPreview}
                  className="px-2.5 py-2.5 rounded-xl bg-slate-800 border border-slate-600/70 text-slate-200 text-xs font-bold"
                >
                  取消
                </button>
              )}

              <button
                type="button"
                disabled={!preview || !canInteract}
                onClick={onConfirm}
                className="btn-console px-4 py-2.5 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shrink-0"
              >
                <Check className="w-4 h-4" />
                確定
              </button>
            </div>
          </>
        ) : (
          /* 犯人用モバイルドック */
          <>
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-300 font-bold">
                  現在地：
                  {culpritCurrentPos
                    ? formatBuildingLabel(culpritCurrentPos.row, culpritCurrentPos.col)
                    : '未配置'}
                </span>
                <span className="text-slate-300">
                  移動候補：<strong className="text-white">{validCulpritMovesCount}</strong>棟
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-300">
                {publicState.round === 1
                  ? '黄色い痕跡'
                  : publicState.round === 6
                    ? '赤い痕跡'
                    : '青い痕跡'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 text-xs truncate">
                {previewSummary ? (
                  <span className="text-rose-300 font-bold">{previewSummary}</span>
                ) : !canInteract ? (
                  <span className="text-slate-400">警察が捜索・移動を実行中…</span>
                ) : (
                  <span className="text-slate-200">
                    {publicState.round === 1
                      ? '潜伏するビルを1棟えらんでください'
                      : '赤枠の隣接ビルから移動先をえらんでください'}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={!preview || !canInteract}
                onClick={onConfirm}
                className="btn-console px-4 py-2.5 rounded-xl bg-gradient-to-b from-rose-400 to-rose-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white font-black text-xs inline-flex items-center gap-1.5 shrink-0"
              >
                <Check className="w-4 h-4" />
                ここに潜伏する
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  /* PC / 横画面サイドバー用 */
  return (
    <div
      className={`rounded-2xl p-3.5 flex flex-col gap-3 ${
        isPolice ? 'console-panel' : 'console-panel-crimson'
      }`}
    >
      {isPolice ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-cyan-200 tracking-wide">
              警察ヘリコプター操作
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleNoteMode('suspect')}
                className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition ${
                  noteMode === 'suspect'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-slate-800 border-slate-600/60 text-slate-300 hover:text-white'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />?
              </button>
              <button
                type="button"
                onClick={() => onToggleNoteMode('clear')}
                className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition ${
                  noteMode === 'clear'
                    ? 'bg-slate-600/60 border-slate-300 text-white'
                    : 'bg-slate-800 border-slate-600/60 text-slate-300 hover:text-white'
                }`}
              >
                <X className="w-3.5 h-3.5" />×
              </button>
              {showPinButton && (
                <button
                  type="button"
                  onClick={onTogglePinMode}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition ${
                    pinMode
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                      : 'bg-slate-800 border-slate-600/60 text-slate-300 hover:text-white'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  ピン
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {ALL_HELI_IDS.map((id) => {
              const cfg = HELI_CONFIG[id];
              const heli = publicState.helis[id];
              const owned = myHelis.includes(id);
              const active =
                publicState.phase === 'POLICE_SETUP'
                  ? setupHeliId === id
                  : selectedHeliId === id;
              const disabled =
                !owned ||
                (publicState.phase === 'POLICE_TURN' && heli.actedThisRound) ||
                publicState.phase === 'POLICE_SETUP';

              return (
                <button
                  key={id}
                  type="button"
                  disabled={disabled || !canInteract}
                  onClick={() => onSelectHeli(id)}
                  className={`p-2 rounded-xl border text-left transition ${
                    active
                      ? `${cfg.bgClass} ${cfg.borderClass} ${cfg.textClass}`
                      : 'console-subcard text-slate-300 hover:border-slate-500'
                  } ${
                    heli.actedThisRound && publicState.phase === 'POLICE_TURN'
                      ? 'opacity-45'
                      : !owned
                        ? 'opacity-50'
                        : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-black text-xs">{cfg.label}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: cfg.color }}
                    />
                  </div>
                  <div className="text-[11px] font-mono mt-1 opacity-90">
                    {heli.pos ? formatIntersectionLabel(heli.pos.row, heli.pos.col) : '未配置'}
                  </div>
                  <div className="text-[10px] mt-0.5 opacity-80 font-bold">
                    {publicState.phase === 'POLICE_SETUP'
                      ? heli.pos
                        ? '配置済'
                        : setupHeliId === id
                          ? '配置中'
                          : '待機'
                      : heli.actedThisRound
                        ? '行動済'
                        : owned
                          ? '待機中'
                          : '他担当'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl console-subcard px-3 py-2 text-xs text-slate-200 min-h-[40px] flex items-center gap-2">
            {preview?.kind === 'SEARCH' ? (
              <Crosshair className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Navigation className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
            <span className="truncate font-medium">
              {pinMode
                ? 'ピンモード：盤面タップで警察チームに合図'
                : noteMode !== 'none'
                  ? `メモモード（${noteMode === 'suspect' ? '?' : '×'}）：ビルをタップ`
                  : previewSummary
                    ? previewSummary
                    : !canInteract
                      ? publicState.phase === 'CULPRIT_TURN'
                        ? '犯人の行動を待っています…'
                        : 'ほかのプレイヤーの操作を待っています…'
                      : publicState.phase === 'POLICE_SETUP'
                        ? `${setupHeliLabel}の初期位置（緑の交差点）をタップ`
                        : '緑の交差点（移動）または黄枠ビル（捜索）をタップ'}
            </span>
          </div>

          <div className="flex gap-2">
            {preview && canInteract && (
              <button
                type="button"
                onClick={onCancelPreview}
                className="btn-console px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-600/70 text-slate-200 text-xs font-bold"
              >
                取消
              </button>
            )}
            <button
              type="button"
              disabled={!preview || !canInteract}
              onClick={onConfirm}
              className="btn-console flex-1 py-2.5 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              決定する
            </button>
          </div>
        </>
      ) : (
        /* 犯人用デスクトップサイドバー */
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-rose-200 tracking-wide">
              逃走ルートの指示
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-950/80 border border-rose-400/30 text-rose-200">
              {roundTraceText}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl console-subcard p-2.5">
              <div className="text-[10px] text-slate-400 font-bold">現在の潜伏ビル</div>
              <div className="font-mono font-black text-base text-white mt-0.5">
                {culpritCurrentPos
                  ? formatBuildingLabel(culpritCurrentPos.row, culpritCurrentPos.col)
                  : '未潜伏'}
              </div>
            </div>
            <div className="rounded-xl console-subcard p-2.5">
              <div className="text-[10px] text-slate-400 font-bold">移動できる候補</div>
              <div className="font-black text-base text-rose-300 mt-0.5">
                {validCulpritMovesCount} 棟
              </div>
            </div>
          </div>

          <div className="rounded-xl console-subcard px-3 py-2 text-xs text-slate-200 min-h-[40px] flex items-center">
            {previewSummary ? (
              <span className="text-rose-300 font-bold">{previewSummary}</span>
            ) : !canInteract ? (
              <span className="text-slate-400">警察が捜索・移動を行っています…</span>
            ) : (
              <span>
                {publicState.round === 1
                  ? '盤面から開始するビルを1棟えらんでください'
                  : '赤枠の未訪問隣接ビルから移動先をえらんでください'}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!preview || !canInteract}
            onClick={onConfirm}
            className="btn-console w-full py-3 rounded-xl bg-gradient-to-b from-rose-400 to-rose-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white font-black text-sm inline-flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            ここに潜伏する
          </button>
        </>
      )}
    </div>
  );
};
