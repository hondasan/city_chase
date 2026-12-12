import React, { useMemo } from 'react';
import {
  ALL_HELI_IDS,
  BuildingInfo,
  BuildingPos,
  ClueColor,
  CulpritStep,
  HELI_CONFIG,
  HeliId,
  HeliState,
  IntersectionPos,
  NoteMark,
  PingEvent,
  PlayerRole,
  PublicGameState,
} from '../types/game';
import { bKey, iKey } from '../engine/rules';

export type BoardSelectionPreview =
  | { kind: 'MOVE'; heliId: HeliId; to: IntersectionPos }
  | { kind: 'SEARCH'; heliId: HeliId; target: BuildingPos }
  | { kind: 'SETUP'; heliId: HeliId; pos: IntersectionPos }
  | { kind: 'CULPRIT_MOVE'; pos: BuildingPos }
  | null;

export interface ReplayFrameView {
  round: number;
  label: string;
  helis: Record<HeliId, IntersectionPos | null>;
  culpritHistoryVisible: CulpritStep[];
  activeSearch?: {
    heliId: HeliId;
    target: BuildingPos;
    result: 'ARREST' | 'CLUE' | 'EMPTY';
    nearMiss: boolean;
  };
  showAllTrails: boolean;
}

interface GameBoardProps {
  publicState: PublicGameState;
  viewerRole: PlayerRole;
  canInteract: boolean;
  selectedHeliId: HeliId | null;
  setupHeliId: HeliId | null;
  validSetupPositions: IntersectionPos[];
  validHeliMoves: IntersectionPos[];
  validHeliSearches: BuildingPos[];
  validCulpritMoves: BuildingPos[];
  culpritHistory: CulpritStep[];
  preview: BoardSelectionPreview;
  noteMode: 'none' | 'suspect' | 'clear';
  pinMode: boolean;
  notes: Record<string, NoteMark>;
  activePings: PingEvent[];
  scanTarget: { row: number; col: number; result?: 'ARREST' | 'CLUE' | 'EMPTY' } | null;
  replayFrame: ReplayFrameView | null;
  onSelectHeli: (heliId: HeliId) => void;
  onClickBuilding: (pos: BuildingPos) => void;
  onClickIntersection: (pos: IntersectionPos) => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;
const ROW_LABELS = ['1', '2', '3', '4', '5'] as const;

const PITCH = 110;
const B_SIZE = 76;
const B_START = 42;

function buildingRect(row: number, col: number) {
  const x = B_START + col * PITCH;
  const y = B_START + row * PITCH;
  return { x, y, cx: x + B_SIZE / 2, cy: y + B_SIZE / 2 };
}

function intersectionCenter(row: number, col: number) {
  return {
    x: 135 + col * PITCH,
    y: 135 + row * PITCH,
  };
}

function clueFill(color: ClueColor): { fill: string; stroke: string; text: string } {
  switch (color) {
    case 'yellow':
      return { fill: '#FACC15', stroke: '#FEF08A', text: '#0F172A' };
    case 'red':
      return { fill: '#EF4444', stroke: '#FCA5A5', text: '#FFFFFF' };
    case 'blue':
      return { fill: '#38BDF8', stroke: '#BAE6FD', text: '#0F172A' };
  }
}

function generateWindowPattern(seed: number, isHighRise: boolean): boolean[] {
  const count = 9;
  const arr: boolean[] = [];
  let s = seed + 17;
  for (let i = 0; i < count; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    arr.push((s % 100) < (isHighRise ? 58 : 38));
  }
  return arr;
}

const BuildingTile: React.FC<{ info: BuildingInfo }> = React.memo(({ info }) => {
  const { x, y } = buildingRect(info.row, info.col);
  const depth = info.heightLevel === 3 ? 11 : info.heightLevel === 2 ? 7 : 3;
  const windows = useMemo(
    () => generateWindowPattern(info.windowSeed, info.isHighRise),
    [info.windowSeed, info.isHighRise],
  );

  // 2.5D 風の影と側面壁押し出し
  const roofX = x - depth * 0.55;
  const roofY = y - depth * 0.85;

  const baseColor = info.isHighRise ? '#18253F' : '#111A2E';
  const sideBottom = info.isHighRise ? '#0B1222' : '#090F1C';
  const sideRight = info.isHighRise ? '#101B32' : '#0B1324';
  const roofStroke = info.isHighRise ? 'rgba(148, 163, 184, 0.34)' : 'rgba(100, 116, 139, 0.24)';

  return (
    <g>
      {/* 接地影 */}
      <rect
        x={x + 5}
        y={y + 6}
        width={B_SIZE}
        height={B_SIZE}
        rx={7}
        fill="rgba(2, 6, 16, 0.72)"
      />

      {/* 下側面（奥行き壁） */}
      <polygon
        points={`${roofX},${roofY + B_SIZE} ${roofX + B_SIZE},${roofY + B_SIZE} ${x + B_SIZE},${y + B_SIZE} ${x},${y + B_SIZE}`}
        fill={sideBottom}
      />

      {/* 右側面（奥行き壁） */}
      <polygon
        points={`${roofX + B_SIZE},${roofY} ${x + B_SIZE},${y} ${x + B_SIZE},${y + B_SIZE} ${roofX + B_SIZE},${roofY + B_SIZE}`}
        fill={sideRight}
      />

      {/* 屋上本体 */}
      <rect
        x={roofX}
        y={roofY}
        width={B_SIZE}
        height={B_SIZE}
        rx={6}
        fill={baseColor}
        stroke={roofStroke}
        strokeWidth={1.2}
      />

      {/* 屋上設備（高層はヘリパッド風枠や塔屋、低層は空調ユニット風） */}
      {info.isHighRise ? (
        <>
          <rect
            x={roofX + 8}
            y={roofY + 8}
            width={B_SIZE - 16}
            height={B_SIZE - 16}
            rx={4}
            fill="rgba(15, 23, 42, 0.55)"
            stroke="rgba(56, 189, 248, 0.14)"
            strokeWidth={1}
          />
          {info.heightLevel === 3 && (
            <rect
              x={roofX + 16}
              y={roofY + 14}
              width={16}
              height={12}
              rx={2}
              fill="rgba(30, 41, 59, 0.9)"
              stroke="rgba(148, 163, 184, 0.22)"
              strokeWidth={0.8}
            />
          )}
        </>
      ) : (
        <rect
          x={roofX + 12}
          y={roofY + 12}
          width={18}
          height={10}
          rx={2}
          fill="rgba(30, 41, 59, 0.75)"
        />
      )}

      {/* 窓明かりドット（控えめな都市の夜景） */}
      {windows.map((lit, idx) => {
        const wr = Math.floor(idx / 3);
        const wc = idx % 3;
        return (
          <rect
            key={idx}
            x={roofX + 14 + wc * 18}
            y={roofY + 34 + wr * 11}
            width={8}
            height={4}
            rx={1}
            fill={
              lit
                ? info.isHighRise
                  ? 'rgba(253, 224, 71, 0.42)'
                  : 'rgba(125, 211, 252, 0.28)'
                : 'rgba(15, 23, 42, 0.65)'
            }
          />
        );
      })}
    </g>
  );
});

export const GameBoard: React.FC<GameBoardProps> = ({
  publicState,
  viewerRole,
  canInteract,
  selectedHeliId,
  setupHeliId,
  validSetupPositions,
  validHeliMoves,
  validHeliSearches,
  validCulpritMoves,
  culpritHistory,
  preview,
  noteMode,
  pinMode,
  notes,
  activePings,
  scanTarget,
  replayFrame,
  onSelectHeli,
  onClickBuilding,
  onClickIntersection,
}) => {
  const validSetupSet = useMemo(
    () => new Set(validSetupPositions.map((p) => iKey(p.row, p.col))),
    [validSetupPositions],
  );
  const validMoveSet = useMemo(
    () => new Set(validHeliMoves.map((p) => iKey(p.row, p.col))),
    [validHeliMoves],
  );
  const validSearchSet = useMemo(
    () => new Set(validHeliSearches.map((p) => bKey(p.row, p.col))),
    [validHeliSearches],
  );
  const validCulpritSet = useMemo(
    () => new Set(validCulpritMoves.map((p) => bKey(p.row, p.col))),
    [validCulpritMoves],
  );

  const clueMap = useMemo(() => {
    const map = new Map<string, (typeof publicState.discoveredClues)[number]>();
    for (const c of publicState.discoveredClues) {
      map.set(bKey(c.row, c.col), c);
    }
    return map;
  }, [publicState.discoveredClues]);

  const emptyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of publicState.emptySearches) {
      map.set(bKey(e.row, e.col), e.lastSearchedRound);
    }
    return map;
  }, [publicState.emptySearches]);

  const culpritStepMap = useMemo(() => {
    const map = new Map<string, CulpritStep>();
    const list = replayFrame ? replayFrame.culpritHistoryVisible : culpritHistory;
    for (const step of list) {
      map.set(bKey(step.row, step.col), step);
    }
    return map;
  }, [culpritHistory, replayFrame]);

  const displayedHelis: Record<HeliId, HeliState> = useMemo(() => {
    if (!replayFrame) return publicState.helis;
    return {
      H1: { id: 'H1', pos: replayFrame.helis.H1, actedThisRound: false },
      H2: { id: 'H2', pos: replayFrame.helis.H2, actedThisRound: false },
      H3: { id: 'H3', pos: replayFrame.helis.H3, actedThisRound: false },
    };
  }, [publicState.helis, replayFrame]);

  const activeSearchlightHeli = useMemo(() => {
    if (replayFrame) return null;
    if (publicState.phase === 'POLICE_TURN' && selectedHeliId) {
      return displayedHelis[selectedHeliId]?.pos ? selectedHeliId : null;
    }
    return null;
  }, [displayedHelis, publicState.phase, replayFrame, selectedHeliId]);

  const isReplay = replayFrame !== null;
  const visibleTrail: CulpritStep[] = replayFrame
    ? replayFrame.culpritHistoryVisible
    : viewerRole === 'culprit' || publicState.phase === 'GAME_OVER'
      ? culpritHistory
      : [];

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <svg
        viewBox="0 0 600 600"
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full max-w-full max-h-full block rounded-2xl shadow-[0_0_60px_rgba(6,182,212,0.12)] border border-white/10 bg-[#070C17]"
        role="img"
        aria-label="シティチェイス都市盤面"
      >
        <defs>
          <radialGradient id="boardAmbient" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#121E36" />
            <stop offset="100%" stopColor="#060A13" />
          </radialGradient>

          <radialGradient id="searchlightGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(254, 249, 195, 0.26)" />
            <stop offset="55%" stopColor="rgba(56, 189, 248, 0.08)" />
            <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
          </radialGradient>

          <marker
            id="trailArrow"
            markerWidth="7"
            markerHeight="7"
            refX="5"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#FB7185" />
          </marker>

          <marker
            id="previewArrow"
            markerWidth="7"
            markerHeight="7"
            refX="5"
            refY="3.5"
            orient="auto"
          >
            <polygon points="0 0.8, 6 3.5, 0 6.2" fill="#34D399" />
          </marker>
        </defs>

        {/* 背景 */}
        <rect x={0} y={0} width={600} height={600} fill="url(#boardAmbient)" />

        {/* 道路ネットワーク（縦横の大通り） */}
        {[0, 1, 2, 3].map((idx) => {
          const roadCenter = 135 + idx * PITCH;
          return (
            <g key={`road-${idx}`}>
              {/* 横道路 */}
              <rect x={24} y={roadCenter - 17} width={552} height={34} fill="#0A101D" />
              <line
                x1={32}
                y1={roadCenter}
                x2={568}
                y2={roadCenter}
                stroke="rgba(148, 163, 184, 0.14)"
                strokeWidth={1.2}
                strokeDasharray="10 10"
              />
              {/* 縦道路 */}
              <rect x={roadCenter - 17} y={24} width={34} height={552} fill="#0A101D" />
              <line
                x1={roadCenter}
                y1={32}
                x2={roadCenter}
                y2={568}
                stroke="rgba(148, 163, 184, 0.14)"
                strokeWidth={1.2}
                strokeDasharray="10 10"
              />
            </g>
          );
        })}

        {/* 交差点の路側マーク */}
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3].map((c) => {
            const pt = intersectionCenter(r, c);
            return (
              <circle
                key={`cross-base-${r}-${c}`}
                cx={pt.x}
                cy={pt.y}
                r={12}
                fill="#0D1628"
                stroke="rgba(148, 163, 184, 0.16)"
                strokeWidth={1}
              />
            );
          }),
        )}

        {/* 座標ラベル (A-E, 1-5) */}
        {COL_LABELS.map((label, c) => (
          <text
            key={`col-${label}`}
            x={B_START + c * PITCH + B_SIZE / 2}
            y={20}
            textAnchor="middle"
            className="fill-slate-400/75 text-[11px] font-mono font-semibold"
          >
            {label}
          </text>
        ))}
        {ROW_LABELS.map((label, r) => (
          <text
            key={`row-${label}`}
            x={17}
            y={B_START + r * PITCH + B_SIZE / 2 + 4}
            textAnchor="middle"
            className="fill-slate-400/75 text-[11px] font-mono font-semibold"
          >
            {label}
          </text>
        ))}

        {/* 選択中ヘリのサーチライト（周囲4ビルへの淡い光） */}
        {activeSearchlightHeli &&
          (() => {
            const pos = displayedHelis[activeSearchlightHeli].pos;
            if (!pos) return null;
            const center = intersectionCenter(pos.row, pos.col);
            return (
              <g pointerEvents="none">
                <circle cx={center.x} cy={center.y} r={118} fill="url(#searchlightGrad)" />
                {/* 4方向への薄いサーチライト扇 */}
                {[
                  [-1, -1],
                  [1, -1],
                  [-1, 1],
                  [1, 1],
                ].map(([dx, dy], idx) => (
                  <polygon
                    key={idx}
                    points={`${center.x},${center.y} ${center.x + dx * 86},${center.y + dy * 28} ${center.x + dx * 28},${center.y + dy * 86}`}
                    fill="rgba(254, 240, 138, 0.08)"
                  />
                ))}
              </g>
            );
          })()}

        {/* 25棟のビル描画 */}
        {publicState.buildings.map((b) => (
          <BuildingTile key={`b-${b.row}-${b.col}`} info={b} />
        ))}

        {/* 犯人移動軌跡ライン（犯人視点・ゲーム終了後・リプレイ時） */}
        {visibleTrail.length >= 2 && (
          <g pointerEvents="none">
            {visibleTrail.slice(0, -1).map((step, i) => {
              const next = visibleTrail[i + 1];
              const p1 = buildingRect(step.row, step.col);
              const p2 = buildingRect(next.row, next.col);
              return (
                <line
                  key={`trail-${step.round}-${next.round}`}
                  x1={p1.cx}
                  y1={p1.cy}
                  x2={p2.cx}
                  y2={p2.cy}
                  stroke="#FB7185"
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeOpacity={0.85}
                  markerEnd="url(#trailArrow)"
                />
              );
            })}
          </g>
        )}

        {/* ビル上のステータスオーバーレイ & インタラクション層 */}
        {publicState.buildings.map((b) => {
          const key = bKey(b.row, b.col);
          const { x, y, cx, cy } = buildingRect(b.row, b.col);
          const isValidCulprit =
            !isReplay &&
            canInteract &&
            viewerRole === 'culprit' &&
            publicState.phase === 'CULPRIT_TURN' &&
            validCulpritSet.has(key);
          const isValidSearch =
            !isReplay &&
            canInteract &&
            viewerRole === 'police' &&
            publicState.phase === 'POLICE_TURN' &&
            !pinMode &&
            noteMode === 'none' &&
            validSearchSet.has(key);

          const isPreviewedCulprit =
            preview?.kind === 'CULPRIT_MOVE' &&
            preview.pos.row === b.row &&
            preview.pos.col === b.col;
          const isPreviewedSearch =
            preview?.kind === 'SEARCH' &&
            preview.target.row === b.row &&
            preview.target.col === b.col;

          const discoveredClue = clueMap.get(key);
          const emptyRound = emptyMap.get(key);
          const culpritStep = culpritStepMap.get(key);
          const currentCulpritStep =
            visibleTrail.length > 0 ? visibleTrail[visibleTrail.length - 1] : null;
          const isCulpritCurrent =
            currentCulpritStep &&
            currentCulpritStep.row === b.row &&
            currentCulpritStep.col === b.col;

          const noteMark = viewerRole === 'police' && !isReplay ? notes[key] : undefined;
          const isScanning = scanTarget && scanTarget.row === b.row && scanTarget.col === b.col;
          const isReplaySearched =
            replayFrame?.activeSearch &&
            replayFrame.activeSearch.target.row === b.row &&
            replayFrame.activeSearch.target.col === b.col;
          const isReplayNearMiss = isReplaySearched && replayFrame?.activeSearch?.nearMiss;

          const clickable =
            !isReplay &&
            (isValidCulprit ||
              isValidSearch ||
              (viewerRole === 'police' && (noteMode !== 'none' || pinMode)));

          return (
            <g
              key={`overlay-${key}`}
              onClick={() => clickable && onClickBuilding({ row: b.row, col: b.col })}
              className={clickable ? 'cursor-pointer' : 'cursor-default'}
            >
              {/* 犯人ターン中の移動可能マスハイライト */}
              {isValidCulprit && (
                <rect
                  x={x - 1}
                  y={y - 1}
                  width={B_SIZE + 2}
                  height={B_SIZE + 2}
                  rx={7}
                  fill="rgba(244, 63, 94, 0.16)"
                  stroke={isPreviewedCulprit ? '#FDA4AF' : '#FB7185'}
                  strokeWidth={isPreviewedCulprit ? 3 : 2}
                  strokeDasharray={isPreviewedCulprit ? undefined : '5 3'}
                />
              )}

              {/* 警察ターン中の捜索可能マスハイライト（アンバー） */}
              {isValidSearch && (
                <rect
                  x={x - 1}
                  y={y - 1}
                  width={B_SIZE + 2}
                  height={B_SIZE + 2}
                  rx={7}
                  fill={isPreviewedSearch ? 'rgba(245, 158, 11, 0.28)' : 'rgba(245, 158, 11, 0.11)'}
                  stroke={isPreviewedSearch ? '#FDE68A' : '#F59E0B'}
                  strokeWidth={isPreviewedSearch ? 3.2 : 1.8}
                />
              )}

              {/* 発見された痕跡（公開情報） */}
              {!isReplay && discoveredClue && (() => {
                const style = clueFill(discoveredClue.color);
                return (
                  <g pointerEvents="none">
                    <circle
                      cx={cx}
                      cy={cy}
                      r={16}
                      fill={style.fill}
                      fillOpacity={0.22}
                      stroke={style.stroke}
                      strokeWidth={1.6}
                    />
                    <circle cx={cx} cy={cy} r={10} fill={style.fill} />
                    <text
                      x={cx}
                      y={cy + 3.5}
                      textAnchor="middle"
                      fill={style.text}
                      className="text-[10px] font-bold font-mono"
                    >
                      {discoveredClue.clueRound !== undefined
                        ? `R${discoveredClue.clueRound}`
                        : '★'}
                    </text>
                  </g>
                );
              })()}

              {/* 犯人自分の痕跡 / リプレイ上の犯人経路バッジ */}
              {culpritStep && (viewerRole === 'culprit' || isReplay || publicState.phase === 'GAME_OVER') && (() => {
                const style = clueFill(culpritStep.color);
                return (
                  <g pointerEvents="none">
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isCulpritCurrent ? 18 : 13}
                      fill={style.fill}
                      stroke={isCulpritCurrent ? '#FFFFFF' : style.stroke}
                      strokeWidth={isCulpritCurrent ? 2.5 : 1.5}
                    />
                    {isCulpritCurrent ? (
                      <>
                        {/* 逃走車両シルエット */}
                        <rect
                          x={cx - 10}
                          y={cy - 5}
                          width={20}
                          height={10}
                          rx={3}
                          fill="#0F172A"
                        />
                        <circle cx={cx - 5} cy={cy + 5} r={2.2} fill="#F8FAFC" />
                        <circle cx={cx + 5} cy={cy + 5} r={2.2} fill="#F8FAFC" />
                        <text
                          x={cx}
                          y={cy - 10}
                          textAnchor="middle"
                          className="fill-white text-[9px] font-bold font-mono"
                        >
                          R{culpritStep.round}
                        </text>
                      </>
                    ) : (
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fill={style.text}
                        className="text-[10px] font-bold font-mono"
                      >
                        {culpritStep.round}
                      </text>
                    )}
                  </g>
                );
              })()}

              {/* 空振り捜索済みマーク（控えめに表示） */}
              {!isReplay && emptyRound !== undefined && !discoveredClue && (
                <g pointerEvents="none">
                  <rect
                    x={x + B_SIZE - 36}
                    y={y + B_SIZE - 19}
                    width={33}
                    height={15}
                    rx={4}
                    fill="rgba(15, 23, 42, 0.85)"
                    stroke="rgba(148, 163, 184, 0.3)"
                    strokeWidth={0.8}
                  />
                  <text
                    x={x + B_SIZE - 19.5}
                    y={y + B_SIZE - 8.5}
                    textAnchor="middle"
                    className="fill-slate-300 text-[9px] font-mono"
                  >
                    空 R{emptyRound}
                  </text>
                </g>
              )}

              {/* 警察のローカルメモ (? / ×) */}
              {noteMark && (
                <g pointerEvents="none">
                  <circle
                    cx={x + 14}
                    cy={y + 14}
                    r={10}
                    fill={noteMark === 'suspect' ? 'rgba(245, 158, 11, 0.92)' : 'rgba(51, 65, 85, 0.92)'}
                    stroke="#0F172A"
                    strokeWidth={1.2}
                  />
                  <text
                    x={x + 14}
                    y={y + 18}
                    textAnchor="middle"
                    className={`text-[12px] font-extrabold ${
                      noteMark === 'suspect' ? 'fill-slate-950' : 'fill-slate-300'
                    }`}
                  >
                    {noteMark === 'suspect' ? '?' : '×'}
                  </text>
                </g>
              )}

              {/* 捜索スキャン演出 */}
              {isScanning && (
                <g pointerEvents="none">
                  <rect
                    x={x - 2}
                    y={y - 2}
                    width={B_SIZE + 4}
                    height={B_SIZE + 4}
                    rx={8}
                    fill="rgba(6, 182, 212, 0.16)"
                    stroke="#22D3EE"
                    strokeWidth={2.5}
                  />
                  <rect
                    x={x + 4}
                    y={cy - 2}
                    width={B_SIZE - 8}
                    height={4}
                    rx={2}
                    fill="#67E8F9"
                    className="animate-scan-beam"
                  />
                </g>
              )}

              {/* リプレイ中の捜索対象・ニアミス強調 */}
              {isReplaySearched && (
                <g pointerEvents="none">
                  <rect
                    x={x - 3}
                    y={y - 3}
                    width={B_SIZE + 6}
                    height={B_SIZE + 6}
                    rx={8}
                    fill="none"
                    stroke={
                      replayFrame?.activeSearch?.result === 'ARREST'
                        ? '#F43F5E'
                        : isReplayNearMiss
                          ? '#FACC15'
                          : '#38BDF8'
                    }
                    strokeWidth={3}
                  />
                  {isReplayNearMiss && (
                    <g>
                      <rect
                        x={cx - 34}
                        y={y - 12}
                        width={68}
                        height={16}
                        rx={4}
                        fill="#FACC15"
                      />
                      <text
                        x={cx}
                        y={y - 0.5}
                        textAnchor="middle"
                        className="fill-slate-950 text-[9px] font-black tracking-wider"
                      >
                        NEAR MISS!
                      </text>
                    </g>
                  )}
                </g>
              )}

              {/* 透明ヒットエリア（タップしやすさ向上） */}
              <rect x={x} y={y} width={B_SIZE} height={B_SIZE} fill="transparent" />
            </g>
          );
        })}

        {/* プレビュー線（ヘリ移動・捜索のターゲットライン） */}
        {!isReplay && preview && (preview.kind === 'MOVE' || preview.kind === 'SEARCH') && (() => {
          const fromPos = displayedHelis[preview.heliId]?.pos;
          if (!fromPos) return null;
          const p1 = intersectionCenter(fromPos.row, fromPos.col);
          let tx: number;
          let ty: number;
          if (preview.kind === 'MOVE') {
            const pt = intersectionCenter(preview.to.row, preview.to.col);
            tx = pt.x;
            ty = pt.y;
          } else {
            const br = buildingRect(preview.target.row, preview.target.col);
            tx = br.cx;
            ty = br.cy;
          }
          return (
            <line
              x1={p1.x}
              y1={p1.y}
              x2={tx}
              y2={ty}
              stroke={preview.kind === 'MOVE' ? '#34D399' : '#FBBF24'}
              strokeWidth={3}
              strokeDasharray="6 4"
              markerEnd="url(#previewArrow)"
              pointerEvents="none"
            />
          );
        })()}

        {/* 交差点の有効移動ハイライト & タップ領域 */}
        {!isReplay &&
          [0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3].map((c) => {
              const key = iKey(r, c);
              const pt = intersectionCenter(r, c);
              const isSetupValid =
                canInteract &&
                viewerRole === 'police' &&
                publicState.phase === 'POLICE_SETUP' &&
                setupHeliId !== null &&
                validSetupSet.has(key);
              const isMoveValid =
                canInteract &&
                viewerRole === 'police' &&
                publicState.phase === 'POLICE_TURN' &&
                !pinMode &&
                noteMode === 'none' &&
                validMoveSet.has(key);
              const isPreviewed =
                (preview?.kind === 'SETUP' && preview.pos.row === r && preview.pos.col === c) ||
                (preview?.kind === 'MOVE' && preview.to.row === r && preview.to.col === c);

              const clickable =
                isSetupValid || isMoveValid || (viewerRole === 'police' && pinMode);

              return (
                <g
                  key={`int-${key}`}
                  onClick={() =>
                    clickable &&
                    onClickIntersection({
                      row: r as 0 | 1 | 2 | 3,
                      col: c as 0 | 1 | 2 | 3,
                    })
                  }
                  className={clickable ? 'cursor-pointer' : 'cursor-default'}
                >
                  {(isSetupValid || isMoveValid) && (
                    <>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isPreviewed ? 22 : 18}
                        fill={isPreviewed ? 'rgba(52, 211, 153, 0.28)' : 'rgba(52, 211, 153, 0.14)'}
                        stroke={isPreviewed ? '#A7F3D0' : '#34D399'}
                        strokeWidth={isPreviewed ? 3 : 2}
                        className="animate-pulse-glow"
                      />
                      <circle cx={pt.x} cy={pt.y} r={5} fill="#34D399" />
                    </>
                  )}
                  <circle cx={pt.x} cy={pt.y} r={24} fill="transparent" />
                </g>
              );
            }),
          )}

        {/* 作戦ピン波紋エフェクト */}
        {activePings.map((ping) => {
          const pt =
            ping.kind === 'intersection'
              ? intersectionCenter(ping.row, ping.col)
              : (() => {
                  const b = buildingRect(ping.row, ping.col);
                  return { x: b.cx, y: b.cy };
                })();
          return (
            <g key={ping.id} pointerEvents="none">
              <circle
                cx={pt.x}
                cy={pt.y}
                r={22}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={3}
                className="animate-ping-ripple"
              />
              <circle cx={pt.x} cy={pt.y} r={6} fill="#38BDF8" />
            </g>
          );
        })}

        {/* 警察ヘリ3機 */}
        {ALL_HELI_IDS.map((id) => {
          const heli = displayedHelis[id];
          if (!heli.pos) return null;
          const pt = intersectionCenter(heli.pos.row, heli.pos.col);
          const cfg = HELI_CONFIG[id];
          const isSelected = !isReplay && selectedHeliId === id;
          const acted = !isReplay && publicState.phase === 'POLICE_TURN' && heli.actedThisRound;
          const canSelectHeli =
            !isReplay &&
            canInteract &&
            viewerRole === 'police' &&
            publicState.phase === 'POLICE_TURN' &&
            !heli.actedThisRound;

          return (
            <g
              key={id}
              transform={`translate(${pt.x}, ${pt.y})`}
              style={{ transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              onClick={(e) => {
                if (canSelectHeli) {
                  e.stopPropagation();
                  onSelectHeli(id);
                }
              }}
              className={canSelectHeli ? 'cursor-pointer' : 'cursor-default'}
            >
              {/* 選択リング */}
              {isSelected && (
                <circle
                  cx={0}
                  cy={0}
                  r={24}
                  fill="none"
                  stroke={cfg.color}
                  strokeWidth={2.4}
                  strokeDasharray="5 3"
                />
              )}

              {/* 機体シャドウ */}
              <ellipse cx={2} cy={5} rx={14} ry={10} fill="rgba(0,0,0,0.55)" />

              {/* ヘリ機体 */}
              <g opacity={acted ? 0.52 : 1}>
                {/* テールブーム */}
                <line
                  x1={0}
                  y1={4}
                  x2={0}
                  y2={17}
                  stroke={cfg.color}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
                <line
                  x1={-4}
                  y1={16}
                  x2={4}
                  y2={16}
                  stroke={cfg.color}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                {/* キャビン */}
                <ellipse
                  cx={0}
                  cy={0}
                  rx={8}
                  ry={11}
                  fill="#0F172A"
                  stroke={cfg.color}
                  strokeWidth={2.2}
                />
                {/* コックピット */}
                <ellipse cx={0} cy={-4} rx={4.5} ry={4} fill={cfg.color} fillOpacity={0.75} />

                {/* 回転ローター */}
                <g className="animate-rotor">
                  <line
                    x1={-19}
                    y1={0}
                    x2={19}
                    y2={0}
                    stroke="#E2E8F0"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeOpacity={0.85}
                  />
                  <line
                    x1={0}
                    y1={-19}
                    x2={0}
                    y2={19}
                    stroke="#E2E8F0"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeOpacity={0.85}
                  />
                </g>
                <circle cx={0} cy={0} r={2.8} fill="#F8FAFC" />
              </g>

              {/* 号機バッジ */}
              <rect
                x={10}
                y={-21}
                width={19}
                height={13}
                rx={4}
                fill={acted ? '#334155' : cfg.color}
              />
              <text
                x={19.5}
                y={-11.5}
                textAnchor="middle"
                className="fill-slate-950 text-[8.5px] font-black font-mono"
              >
                {id}
              </text>
            </g>
          );
        })}

      </svg>
    </div>
  );
};
