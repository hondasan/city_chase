import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  History,
  MessageSquare,
  Radio,
  Shield,
  UserX,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ALL_HELI_IDS,
  BuildingPos,
  ConnectionStatus,
  CulpritStep,
  GameSettings,
  HeliId,
  IntersectionPos,
  LobbyPlayer,
  MAX_ROUNDS,
  NoteMark,
  P2PMessage,
  PingEvent,
  PlayMode,
  PlayerRole,
  PublicGameState,
  StampEvent,
} from './types/game';
import {
  applyCulpritEscaped,
  applyCulpritMoved,
  applyCulpritTrapped,
  applyPoliceMove,
  applyPoliceSetup,
  applySearchResult,
  bKey,
  createInitialPublicState,
  evaluateSearch,
  formatBuildingLabel,
  getClueColorForRound,
  getHeliDisplayName,
  getNextSetupHeli,
  getValidCulpritMoves,
  getValidHeliMoves,
  getValidHeliSearches,
  getValidHeliSetupPositions,
  isCulpritTrapped,
} from './engine/rules';
import {
  chooseCpuCulpritMove,
  chooseCpuPoliceAction,
  chooseCpuPoliceSetup,
} from './engine/cpuAI';
import { sound } from './engine/sound';
import {
  autoAssignHelis,
  createDefaultLobbyPlayers,
  getOrCreatePlayerId,
  P2PManager,
} from './network/p2pManager';
import { BoardSelectionPreview, GameBoard } from './components/GameBoard';
import { ActionDock } from './components/ActionDock';
import { buildReplayFrames, ReplayControls } from './components/ReplayControls';
import { CutinData, CutinOverlay } from './components/CutinOverlay';
import { PrivacyCover } from './components/PrivacyCover';
import { LobbyScreen } from './components/LobbyScreen';

const QUICK_STAMPS = ['ナイス！', '怪しい…', '逃がさない', 'ヒヤッとした…'] as const;

function getInitialRoomParam(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase().slice(0, 4);
  } catch {
    return '';
  }
}

function clearSavedCulpritHistory(code: string): void {
  if (!code) return;
  try {
    sessionStorage.removeItem(`citychase_culprit_${code}`);
  } catch {
    // ignore
  }
}

function getConnectionTitleJa(status: ConnectionStatus): string {
  switch (status) {
    case 'connected':
      return '通信状態：接続完了';
    case 'connecting':
      return '通信状態：接続中';
    case 'reconnecting':
      return '通信状態：再接続中';
    case 'disconnected':
      return '通信状態：切断';
    case 'error':
      return '通信状態：エラー';
    default:
      return '通信状態：待機中';
  }
}

function describeBuildingForViewer(
  pos: BuildingPos,
  publicState: PublicGameState,
  viewerRole: PlayerRole,
  culpritHistory: CulpritStep[],
  notes: Record<string, NoteMark>,
): string {
  const bLabel = formatBuildingLabel(pos.row, pos.col);
  const key = bKey(pos.row, pos.col);
  const isGameOver = publicState.phase === 'GAME_OVER';
  const revealed = publicState.revealedCulpritHistory ?? [];
  const activeHistory = isGameOver && revealed.length > 0 ? revealed : culpritHistory;

  if (isGameOver) {
    const step = activeHistory.find((s) => s.row === pos.row && s.col === pos.col);
    if (step) {
      const colorJa =
        step.color === 'yellow'
          ? '黄色い痕跡'
          : step.color === 'red'
            ? '赤い痕跡'
            : '青い痕跡';
      const isLast =
        activeHistory.length > 0 &&
        activeHistory[activeHistory.length - 1].round === step.round;
      const suffix =
        isLast && publicState.winReason === 'ARREST'
          ? '【現行犯逮捕地点】'
          : isLast && publicState.winReason === 'ESCAPED'
            ? '【最終逃走地点】'
            : '';
      return `ビル ${bLabel}：犯人が第${step.round}ラウンドに潜伏した場所（${colorJa}）${suffix}`;
    }
    const empty = publicState.emptySearches.find(
      (e) => e.row === pos.row && e.col === pos.col,
    );
    if (empty) {
      return `ビル ${bLabel}：犯人は通過せず（第${empty.lastSearchedRound}ラウンドに捜索→異常なし）`;
    }
    return `ビル ${bLabel}：犯人は通過していないビル`;
  }

  if (viewerRole === 'culprit') {
    const step = activeHistory.find((s) => s.row === pos.row && s.col === pos.col);
    if (step) {
      const isCurr =
        activeHistory.length > 0 &&
        activeHistory[activeHistory.length - 1].round === step.round;
      if (isCurr) {
        return `ビル ${bLabel}：現在の潜伏先（第${step.round}ラウンド）`;
      }
      const discovered = publicState.discoveredClues.some(
        (c) => c.row === pos.row && c.col === pos.col,
      );
      return `ビル ${bLabel}：第${step.round}ラウンドの通過跡（${discovered ? '警察に発見済み' : '未発見・再訪問不可'}）`;
    }
    return `ビル ${bLabel}：まだ通っていないビル`;
  }

  // 警察視点
  const note = notes[key];
  const noteSuffix =
    note === 'suspect' ? '［メモ：怪しい(?)］' : note === 'clear' ? '［メモ：ないはず(×)］' : '';

  const clue = publicState.discoveredClues.find(
    (c) => c.row === pos.row && c.col === pos.col,
  );
  if (clue) {
    if (clue.clueRound !== undefined) {
      const colorJa =
        clue.color === 'yellow'
          ? '黄色い痕跡'
          : clue.color === 'red'
            ? '赤い痕跡'
            : '青い痕跡';
      return `ビル ${bLabel}：${colorJa}（犯人が第${clue.clueRound}ラウンドにいた場所）${noteSuffix}`;
    }
    if (clue.color === 'yellow') {
      return `ビル ${bLabel}：黄色い痕跡（犯人が第1ラウンドにいた場所）${noteSuffix}`;
    }
    if (clue.color === 'red') {
      return `ビル ${bLabel}：赤い痕跡（犯人が第6ラウンドにいた場所）${noteSuffix}`;
    }
    return `ビル ${bLabel}：青い痕跡（第2〜5・7〜11ラウンドのどこかで通過）${noteSuffix}`;
  }

  const empty = publicState.emptySearches.find(
    (e) => e.row === pos.row && e.col === pos.col,
  );
  if (empty) {
    return `ビル ${bLabel}：第${empty.lastSearchedRound}ラウンドに捜索済み・異常なし（第${empty.lastSearchedRound + 1}ラウンド以降に入った可能性あり）${noteSuffix}`;
  }

  return `ビル ${bLabel}：まだ捜索していないビル${noteSuffix}`;
}

export default function App() {
  const myPlayerId = useMemo(() => getOrCreatePlayerId(), []);
  const initialRoom = useMemo(() => getInitialRoomParam(), []);

  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('citychase_name') || 'プレイヤー';
    } catch {
      return 'プレイヤー';
    }
  });
  const [playMode, setPlayMode] = useState<PlayMode>(initialRoom ? 'online' : 'cpu');
  const [settings, setSettings] = useState<GameSettings>({
    beginnerMode: false,
    cpuDifficulty: 'hard',
    humanSide: 'police',
  });

  // オンライン状態
  const [roomCode, setRoomCode] = useState<string>('');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isHost, setIsHost] = useState<boolean>(false);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>(() =>
    createDefaultLobbyPlayers(myPlayerId, 'プレイヤー'),
  );

  // ゲーム状態
  const [publicState, setPublicState] = useState<PublicGameState | null>(null);
  const [culpritHistory, setCulpritHistory] = useState<CulpritStep[]>([]);
  const [offlineActiveRole, setOfflineActiveRole] = useState<PlayerRole>('police');
  const [privacyCover, setPrivacyCover] = useState<{
    role: PlayerRole;
    subtitle: string;
  } | null>(null);

  // 操作UI状態
  const [selectedHeliId, setSelectedHeliId] = useState<HeliId | null>('H1');
  const [preview, setPreview] = useState<BoardSelectionPreview>(null);
  const [inspectedBuilding, setInspectedBuilding] = useState<BuildingPos | null>(null);
  const [noteMode, setNoteMode] = useState<'none' | 'suspect' | 'clear'>('none');
  const [pinMode, setPinMode] = useState<boolean>(false);
  const [notes, setNotes] = useState<Record<string, NoteMark>>({});
  const [activePings, setActivePings] = useState<PingEvent[]>([]);
  const [stamps, setStamps] = useState<StampEvent[]>([]);
  const [scanTarget, setScanTarget] = useState<{
    row: number;
    col: number;
    result?: 'ARREST' | 'CLUE' | 'EMPTY';
  } | null>(null);
  const [cutin, setCutin] = useState<CutinData | null>(null);
  const [replayFrameIndex, setReplayFrameIndex] = useState<number>(0);

  // モバイル用ドロワー・モーダル
  const [showLogDrawer, setShowLogDrawer] = useState<boolean>(false);
  const [showRulesModal, setShowRulesModal] = useState<boolean>(false);
  const [showStampMenu, setShowStampMenu] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());

  // 最新状態参照用Ref（P2Pコールバックや非同期タイマー内から安全に参照するため）
  const publicStateRef = useRef<PublicGameState | null>(null);
  const culpritHistoryRef = useRef<CulpritStep[]>([]);
  const lobbyPlayersRef = useRef<LobbyPlayer[]>(lobbyPlayers);
  const settingsRef = useRef<GameSettings>(settings);
  const isHostRef = useRef<boolean>(isHost);
  const roomCodeRef = useRef<string>(roomCode);
  const p2pRef = useRef<P2PManager | null>(null);

  publicStateRef.current = publicState;
  culpritHistoryRef.current = culpritHistory;
  lobbyPlayersRef.current = lobbyPlayers;
  settingsRef.current = settings;
  isHostRef.current = isHost;
  roomCodeRef.current = roomCode;

  const triggerCutin = useCallback(
    (title: string, subtitle: string, tone: CutinData['tone']) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setCutin({ id, title, subtitle, tone });
      window.setTimeout(() => {
        setCutin((curr) => (curr?.id === id ? null : curr));
      }, 1850);
    },
    [],
  );

  const pushPing = useCallback((ping: PingEvent) => {
    setActivePings((prev) => [...prev, ping]);
    sound.playPing();
    window.setTimeout(() => {
      setActivePings((prev) => prev.filter((p) => p.id !== ping.id));
    }, 2400);
  }, []);

  const pushStamp = useCallback((stamp: StampEvent) => {
    setStamps((prev) => [...prev.slice(-2), stamp]);
    sound.playStamp();
    window.setTimeout(() => {
      setStamps((prev) => prev.filter((s) => s.id !== stamp.id));
    }, 3200);
  }, []);

  // 役割判定
  const myOnlinePlayer = useMemo(
    () => lobbyPlayers.find((p) => p.id === myPlayerId),
    [lobbyPlayers, myPlayerId],
  );

  const viewerRole: PlayerRole = useMemo(() => {
    if (playMode === 'online') {
      return myOnlinePlayer?.role ?? 'police';
    }
    if (playMode === 'cpu') {
      return settings.humanSide ?? 'police';
    }
    return offlineActiveRole;
  }, [playMode, myOnlinePlayer, settings.humanSide, offlineActiveRole]);

  const myHelis: HeliId[] = useMemo(() => {
    if (viewerRole !== 'police') return [];
    if (playMode === 'online') {
      return myOnlinePlayer?.assignedHelis ?? [];
    }
    return ALL_HELI_IDS;
  }, [viewerRole, playMode, myOnlinePlayer]);

  // 犯人履歴のsessionStorage保護（オンライン再接続復旧用）
  useEffect(() => {
    if (playMode === 'online' && roomCode && viewerRole === 'culprit') {
      try {
        sessionStorage.setItem(
          `citychase_culprit_${roomCode}`,
          JSON.stringify(culpritHistory),
        );
      } catch {
        // ignore
      }
    }
  }, [playMode, roomCode, viewerRole, culpritHistory]);

  // 検索結果のアニメーション＆状態反映（React 19 の自動バッチングでも確実に後続処理を実行する）
  const commitSearchResult = useCallback(
    (
      params: {
        heliId: HeliId;
        target: BuildingPos;
        round: number;
        result: 'ARREST' | 'CLUE' | 'EMPTY';
        clueColor?: 'yellow' | 'red' | 'blue';
        clueRound?: number;
        fullHistory?: CulpritStep[];
        fullHistoryOnEscape?: CulpritStep[];
      },
      onCommitted?: (nextState: PublicGameState) => void,
    ) => {
      setScanTarget({
        row: params.target.row,
        col: params.target.col,
        result: params.result,
      });
      sound.playScan();

      window.setTimeout(() => {
        setScanTarget(null);
        const latest = publicStateRef.current;
        if (!latest) return;

        const alreadyDiscovered = latest.discoveredClues.some(
          (c) => c.row === params.target.row && c.col === params.target.col,
        );
        const predictedNext = applySearchResult(latest, params);

        setPublicState((curr) => (curr ? applySearchResult(curr, params) : curr));

        const heliName = getHeliDisplayName(params.heliId);

        if (params.result === 'ARREST') {
          sound.playArrest();
          triggerCutin('現行犯逮捕！', `${heliName}が犯人を確保しました！`, 'arrest');
        } else if (params.result === 'CLUE') {
          sound.playClueFound();
          const colorJa =
            params.clueColor === 'yellow'
              ? '黄色い痕跡'
              : params.clueColor === 'red'
                ? '赤い痕跡'
                : '青い痕跡';
          if (alreadyDiscovered) {
            triggerCutin('痕跡を再確認', `${colorJa}（発見済みの場所）`, 'police');
          } else {
            triggerCutin('手がかり発見！', `${colorJa}を見つけました！`, 'clue');
          }
        } else {
          sound.playEmpty();
        }

        if (predictedNext.phase === 'GAME_OVER' && predictedNext.winReason === 'ESCAPED') {
          sound.playEscape();
          triggerCutin('逃走成功！', '犯人が11ラウンド逃げ切りました！', 'culprit');
        } else if (
          predictedNext.phase === 'CULPRIT_TURN' &&
          predictedNext.round >= 9 &&
          predictedNext.round !== params.round
        ) {
          sound.playLateRoundAlert();
        }

        onCommitted?.(predictedNext);
      }, 480);
    },
    [triggerCutin],
  );

  // P2P メッセージハンドリング
  const handleP2PMessage = useCallback(
    (msg: P2PMessage, fromPlayerId?: string) => {
      const hostNow = isHostRef.current;
      const p2p = p2pRef.current;
      const state = publicStateRef.current;
      const players = lobbyPlayersRef.current;

      switch (msg.type) {
        case 'JOIN_REQUEST': {
          if (!hostNow || !p2p) return;
          setLobbyPlayers((prev) => {
            const exists = prev.find((p) => p.id === msg.playerId);
            let next: LobbyPlayer[];
            if (exists) {
              next = prev.map((p) =>
                p.id === msg.playerId
                  ? { ...p, name: msg.playerName, connected: true }
                  : p,
              );
            } else {
              if (prev.length >= 4) return prev;
              const hasCulprit = prev.some((p) => p.role === 'culprit');
              const newPlayer: LobbyPlayer = {
                id: msg.playerId,
                name: msg.playerName,
                isHost: false,
                role: hasCulprit ? 'police' : 'culprit',
                assignedHelis: [],
                connected: true,
              };
              next = autoAssignHelis([...prev, newPlayer]);
            }
            p2p.broadcast({
              type: 'LOBBY_UPDATE',
              players: next,
              settings: settingsRef.current,
            });
            if (state && state.phase !== 'LOBBY') {
              p2p.sendToPlayer(msg.playerId, {
                type: 'SYNC_STATE',
                publicState: state,
                players: next,
              });
            }
            return next;
          });
          break;
        }

        case 'LOBBY_UPDATE': {
          setLobbyPlayers(msg.players);
          setSettings(msg.settings);
          break;
        }

        case 'GAME_START': {
          clearSavedCulpritHistory(roomCodeRef.current);
          setLobbyPlayers(msg.players);
          setPublicState(msg.publicState);
          setCulpritHistory([]);
          setNotes({});
          setPreview(null);
          setReplayFrameIndex(0);
          triggerCutin('捜査開始！', '警察ヘリ3機の初期配置を行います', 'police');
          break;
        }

        case 'SYNC_STATE': {
          setLobbyPlayers(msg.players);
          setPublicState(msg.publicState);
          if (msg.publicState.phase !== 'GAME_OVER') {
            try {
              const saved = sessionStorage.getItem(
                `citychase_culprit_${roomCodeRef.current}`,
              );
              if (saved) {
                const parsed = JSON.parse(saved) as CulpritStep[];
                if (
                  Array.isArray(parsed) &&
                  parsed.length <= msg.publicState.round
                ) {
                  setCulpritHistory(parsed);
                }
              }
            } catch {
              // ignore
            }
          }
          break;
        }

        case 'RETURN_TO_LOBBY': {
          clearSavedCulpritHistory(roomCodeRef.current);
          setPublicState(null);
          setCulpritHistory([]);
          setPreview(null);
          setNotes({});
          break;
        }

        case 'POLICE_SETUP_PLACE': {
          if (!state || state.phase !== 'POLICE_SETUP') return;
          const next = applyPoliceSetup(state, msg.heliId, msg.pos);
          setPublicState(next);
          sound.playHeliMove();
          if (hostNow && p2p) {
            p2p.broadcast(msg, fromPlayerId);
          }
          if (next.phase === 'CULPRIT_TURN') {
            triggerCutin('第1ラウンド', '犯人が最初の潜伏先を選んでいます', 'culprit');
          }
          break;
        }

        case 'CULPRIT_MOVED': {
          if (!state || state.phase !== 'CULPRIT_TURN') return;
          const next = applyCulpritMoved(state, msg.round);
          setPublicState(next);
          sound.playCulpritHide();
          if (hostNow && p2p) {
            p2p.broadcast(msg, fromPlayerId);
          }
          if (msg.round === 6) {
            triggerCutin('第6ラウンド', '犯人が赤い痕跡を残して移動しました！', 'alert');
          }
          break;
        }

        case 'CULPRIT_TRAPPED': {
          if (!state) return;
          const next = applyCulpritTrapped(state, msg.round, msg.fullHistory);
          setPublicState(next);
          sound.playArrest();
          triggerCutin('完全包囲！', '犯人は動けず逮捕されました！', 'arrest');
          if (hostNow && p2p) {
            p2p.broadcast(msg, fromPlayerId);
          }
          break;
        }

        case 'POLICE_MOVE': {
          if (!state || state.phase !== 'POLICE_TURN') return;
          const next = applyPoliceMove(state, msg.heliId, msg.to);
          setPublicState(next);
          sound.playHeliMove();
          if (hostNow && p2p) {
            p2p.broadcast(msg, fromPlayerId);
          }
          const amCulprit =
            players.find((p) => p.id === myPlayerId)?.role === 'culprit';
          if (next.phase === 'GAME_OVER' && next.winReason === 'ESCAPED' && amCulprit) {
            const escapedMsg: P2PMessage = {
              type: 'CULPRIT_ESCAPED',
              fullHistory: culpritHistoryRef.current,
            };
            setPublicState(applyCulpritEscaped(next, culpritHistoryRef.current));
            if (hostNow) {
              p2p?.broadcast(escapedMsg);
            } else {
              p2p?.sendToHost(escapedMsg);
            }
          }
          break;
        }

        case 'POLICE_SEARCH': {
          if (!state || state.phase !== 'POLICE_TURN') return;
          const myRole = players.find((p) => p.id === myPlayerId)?.role;
          if (myRole === 'culprit') {
            const ev = evaluateSearch(
              { row: msg.row, col: msg.col },
              culpritHistoryRef.current,
              state.settings.beginnerMode,
            );
            const resultMsg: P2PMessage = {
              type: 'SEARCH_RESULT',
              heliId: msg.heliId,
              row: msg.row,
              col: msg.col,
              round: msg.round,
              result: ev.result,
              clueColor: ev.clueColor,
              clueRound: ev.clueRound,
              fullHistory:
                ev.result === 'ARREST' ? culpritHistoryRef.current : undefined,
            };
            commitSearchResult(
              {
                heliId: msg.heliId,
                target: { row: msg.row, col: msg.col },
                round: msg.round,
                result: ev.result,
                clueColor: ev.clueColor,
                clueRound: ev.clueRound,
                fullHistory: resultMsg.fullHistory,
              },
              (nextState) => {
                if (
                  nextState.phase === 'GAME_OVER' &&
                  nextState.winReason === 'ESCAPED'
                ) {
                  const escapedMsg: P2PMessage = {
                    type: 'CULPRIT_ESCAPED',
                    fullHistory: culpritHistoryRef.current,
                  };
                  setPublicState((curr) =>
                    curr ? applyCulpritEscaped(curr, culpritHistoryRef.current) : curr,
                  );
                  if (hostNow) {
                    p2p?.broadcast(escapedMsg);
                  } else {
                    p2p?.sendToHost(escapedMsg);
                  }
                }
              },
            );
            if (hostNow && p2p) {
              p2p.broadcast(resultMsg);
            } else {
              p2p?.sendToHost(resultMsg);
            }
          } else if (hostNow && p2p) {
            p2p.sendToCulprit(players, msg);
          }
          break;
        }

        case 'SEARCH_RESULT': {
          if (!state || state.phase !== 'POLICE_TURN') return;
          if (hostNow && p2p) {
            p2p.broadcast(msg, fromPlayerId);
          }
          const myRole = players.find((p) => p.id === myPlayerId)?.role;
          commitSearchResult(
            {
              heliId: msg.heliId,
              target: { row: msg.row, col: msg.col },
              round: msg.round,
              result: msg.result,
              clueColor: msg.clueColor,
              clueRound: msg.clueRound,
              fullHistory: msg.fullHistory,
            },
            (nextState) => {
              if (
                nextState.phase === 'GAME_OVER' &&
                nextState.winReason === 'ESCAPED' &&
                myRole === 'culprit'
              ) {
                const escapedMsg: P2PMessage = {
                  type: 'CULPRIT_ESCAPED',
                  fullHistory: culpritHistoryRef.current,
                };
                setPublicState((curr) =>
                  curr ? applyCulpritEscaped(curr, culpritHistoryRef.current) : curr,
                );
                if (hostNow) {
                  p2p?.broadcast(escapedMsg);
                } else {
                  p2p?.sendToHost(escapedMsg);
                }
              }
            },
          );
          break;
        }

        case 'CULPRIT_ESCAPED': {
          setPublicState((curr) =>
            curr ? applyCulpritEscaped(curr, msg.fullHistory) : curr,
          );
          if (hostNow && p2p) {
            p2p.broadcast(msg, fromPlayerId);
          }
          break;
        }

        case 'POLICE_PING': {
          const myRole = players.find((p) => p.id === myPlayerId)?.role;
          if (myRole === 'police') {
            pushPing(msg.ping);
          }
          if (hostNow && p2p) {
            p2p.broadcastToPolice(players, msg, fromPlayerId);
          }
          break;
        }

        case 'QUICK_STAMP': {
          pushStamp(msg.stamp);
          if (hostNow && p2p) {
            p2p.broadcast(msg, fromPlayerId);
          }
          break;
        }

        default:
          break;
      }
    },
    [commitSearchResult, myPlayerId, pushPing, pushStamp, triggerCutin],
  );

  // P2P インスタンスの初期化
  const getOrInitP2P = useCallback(() => {
    if (!p2pRef.current) {
      p2pRef.current = new P2PManager({
        onStatusChange: (status, err) => {
          setConnectionStatus(status);
          setConnectionError(err ?? null);
        },
        onMessage: (msg, from) => handleP2PMessage(msg, from),
        onGuestConnected: (pid) => {
          setLobbyPlayers((prev) =>
            prev.map((p) => (p.id === pid ? { ...p, connected: true } : p)),
          );
        },
        onGuestDisconnected: (pid) => {
          setLobbyPlayers((prev) => {
            const next = prev.map((p) =>
              p.id === pid ? { ...p, connected: false } : p,
            );
            p2pRef.current?.broadcast({
              type: 'LOBBY_UPDATE',
              players: next,
              settings: settingsRef.current,
            });
            return next;
          });
        },
      });
    }
    return p2pRef.current;
  }, [handleP2PMessage]);

  useEffect(() => {
    return () => {
      p2pRef.current?.cleanup();
    };
  }, []);

  // ルーム作成・参加
  const handleCreateOnlineRoom = async () => {
    const cleanName = playerName.trim() || 'プレイヤー';
    try {
      localStorage.setItem('citychase_name', cleanName);
    } catch {
      // ignore
    }
    const p2p = getOrInitP2P();
    setIsHost(true);
    setConnectionError(null);
    const initialList = createDefaultLobbyPlayers(myPlayerId, cleanName);
    setLobbyPlayers(initialList);
    try {
      const code = await p2p.createRoom(myPlayerId, cleanName);
      setRoomCode(code);
    } catch {
      setIsHost(false);
    }
  };

  const handleJoinOnlineRoom = async (code: string) => {
    const cleanName = playerName.trim() || 'プレイヤー';
    try {
      localStorage.setItem('citychase_name', cleanName);
    } catch {
      // ignore
    }
    const p2p = getOrInitP2P();
    setIsHost(false);
    setConnectionError(null);
    try {
      await p2p.joinRoom(code, myPlayerId, cleanName);
      setRoomCode(code);
    } catch {
      // error status handled in callback
    }
  };

  const handleLeaveOnlineRoom = () => {
    clearSavedCulpritHistory(roomCode);
    p2pRef.current?.cleanup();
    setRoomCode('');
    setIsHost(false);
    setPublicState(null);
    setConnectionStatus('idle');
    setLobbyPlayers(createDefaultLobbyPlayers(myPlayerId, playerName));
  };

  const handleUpdateLobbySettings = (nextSettings: GameSettings) => {
    setSettings(nextSettings);
    if (playMode === 'online' && isHost && roomCode) {
      p2pRef.current?.broadcast({
        type: 'LOBBY_UPDATE',
        players: lobbyPlayers,
        settings: nextSettings,
      });
    }
  };

  const handleUpdatePlayerRole = (targetId: string, role: PlayerRole) => {
    if (!isHost) return;
    const next = autoAssignHelis(
      lobbyPlayers.map((p) => (p.id === targetId ? { ...p, role } : p)),
    );
    setLobbyPlayers(next);
    p2pRef.current?.broadcast({
      type: 'LOBBY_UPDATE',
      players: next,
      settings,
    });
  };

  const handleTogglePlayerHeli = (targetId: string, heliId: HeliId) => {
    if (!isHost) return;
    const next = lobbyPlayers.map((p) => {
      if (p.role !== 'police') return p;
      if (p.id === targetId) {
        const has = p.assignedHelis.includes(heliId);
        return {
          ...p,
          assignedHelis: has
            ? p.assignedHelis
            : [...p.assignedHelis, heliId].sort(),
        };
      }
      return {
        ...p,
        assignedHelis: p.assignedHelis.filter((h) => h !== heliId),
      };
    });
    setLobbyPlayers(next);
    p2pRef.current?.broadcast({
      type: 'LOBBY_UPDATE',
      players: next,
      settings,
    });
  };

  // ゲーム開始
  const startNewGame = useCallback(
    (customPlayers?: LobbyPlayer[], customSettings?: GameSettings) => {
      clearSavedCulpritHistory(roomCode);
      const activeSettings = customSettings ?? settings;
      const seed = Math.floor(Math.random() * 1_000_000) + 1;
      const init = createInitialPublicState(seed, activeSettings);

      setCulpritHistory([]);
      setNotes({});
      setPreview(null);
      setInspectedBuilding(null);
      setNoteMode('none');
      setPinMode(false);
      setReplayFrameIndex(0);
      setSelectedHeliId('H1');

      if (playMode === 'online') {
        const activePlayers = customPlayers ?? lobbyPlayers;
        setPublicState(init);
        p2pRef.current?.broadcast({
          type: 'GAME_START',
          publicState: init,
          players: activePlayers,
        });
        triggerCutin('捜査開始！', '警察ヘリ3機の初期配置を行います', 'police');
      } else if (playMode === 'offline') {
        setPublicState(init);
        setOfflineActiveRole('police');
        setPrivacyCover({
          role: 'police',
          subtitle: '警察ヘリ3機の初期位置（交差点3箇所）を配置します。',
        });
      } else {
        setPublicState(init);
        triggerCutin(
          activeSettings.humanSide === 'culprit' ? '逃走開始！' : '捜査開始！',
          activeSettings.humanSide === 'culprit'
            ? 'あなたは犯人です。警察ヘリの配置を待っています'
            : '警察ヘリ3機を交差点に配置してください',
          activeSettings.humanSide === 'culprit' ? 'culprit' : 'police',
        );
      }
    },
    [lobbyPlayers, playMode, roomCode, settings, triggerCutin],
  );

  // 未行動ヘリの自動選択
  useEffect(() => {
    if (!publicState || publicState.phase !== 'POLICE_TURN' || viewerRole !== 'police') {
      return;
    }
    const curr = selectedHeliId ? publicState.helis[selectedHeliId] : null;
    if (
      !curr ||
      curr.actedThisRound ||
      (playMode === 'online' && !myHelis.includes(curr.id))
    ) {
      const nextAvailable = myHelis.find((id) => !publicState.helis[id].actedThisRound);
      setSelectedHeliId(nextAvailable ?? null);
    }
  }, [publicState, viewerRole, myHelis, playMode, selectedHeliId]);

  // 犯人包囲詰み自動判定
  useEffect(() => {
    if (!publicState || publicState.phase !== 'CULPRIT_TURN') return;
    const humanIsCulprit =
      (playMode === 'cpu' && (settings.humanSide ?? 'police') === 'culprit') ||
      playMode === 'offline' ||
      (playMode === 'online' && viewerRole === 'culprit');

    if (!humanIsCulprit) return;
    if (publicState.round > 1 && isCulpritTrapped(publicState.round, culpritHistory)) {
      const next = applyCulpritTrapped(publicState, publicState.round, culpritHistory);
      setPublicState(next);
      setPrivacyCover(null);
      sound.playArrest();
      triggerCutin('完全包囲！', '移動できるビルがなく包囲されました！', 'arrest');
      if (playMode === 'online') {
        const msg: P2PMessage = {
          type: 'CULPRIT_TRAPPED',
          round: publicState.round,
          fullHistory: culpritHistory,
        };
        if (isHost) p2pRef.current?.broadcast(msg);
        else p2pRef.current?.sendToHost(msg);
      }
    }
  }, [publicState, culpritHistory, playMode, settings.humanSide, viewerRole, isHost, triggerCutin]);

  // CPU 自動ターン実行
  useEffect(() => {
    if (playMode !== 'cpu' || !publicState || publicState.phase === 'GAME_OVER') return;
    const humanSide = settings.humanSide ?? 'police';
    const diff = settings.cpuDifficulty ?? 'hard';

    // CPU警察の初期配置
    if (publicState.phase === 'POLICE_SETUP' && humanSide === 'culprit') {
      const timer = window.setTimeout(() => {
        const nextHeli = getNextSetupHeli(publicState.helis);
        if (!nextHeli) return;
        const setupMap = chooseCpuPoliceSetup(diff);
        let chosen = setupMap[nextHeli];
        const valid = getValidHeliSetupPositions(publicState.helis);
        if (!valid.some((v) => v.row === chosen.row && v.col === chosen.col)) {
          chosen = valid[0];
        }
        const next = applyPoliceSetup(publicState, nextHeli, chosen);
        sound.playHeliMove();
        setPublicState(next);
        if (next.phase === 'CULPRIT_TURN') {
          triggerCutin('第1ラウンド', '潜伏するビルを1棟えらんでください', 'culprit');
        }
      }, 480);
      return () => window.clearTimeout(timer);
    }

    // CPU犯人の移動
    if (publicState.phase === 'CULPRIT_TURN' && humanSide === 'police') {
      const timer = window.setTimeout(() => {
        if (culpritHistory.length >= publicState.round) return;
        if (isCulpritTrapped(publicState.round, culpritHistory)) {
          const next = applyCulpritTrapped(publicState, publicState.round, culpritHistory);
          setPublicState(next);
          sound.playArrest();
          triggerCutin('完全包囲！', '犯人は包囲され動けません！', 'arrest');
          return;
        }
        const nextPos = chooseCpuCulpritMove(
          publicState,
          culpritHistory,
          publicState.round,
          diff,
        );
        const step: CulpritStep = {
          round: publicState.round,
          row: nextPos.row,
          col: nextPos.col,
          color: getClueColorForRound(publicState.round),
        };
        setCulpritHistory((prev) =>
          prev.length >= publicState.round ? prev : [...prev, step],
        );
        const next = applyCulpritMoved(publicState, publicState.round);
        sound.playCulpritHide();
        setPublicState(next);
        if (publicState.round === 6) {
          triggerCutin('第6ラウンド', '犯人が赤い痕跡を残して移動しました！', 'alert');
        }
      }, 650);
      return () => window.clearTimeout(timer);
    }

    // CPU警察の移動・捜索
    if (publicState.phase === 'POLICE_TURN' && humanSide === 'culprit' && !scanTarget) {
      const activeHeli = ALL_HELI_IDS.find((id) => !publicState.helis[id].actedThisRound);
      if (!activeHeli) return;

      const timer = window.setTimeout(() => {
        const decision = chooseCpuPoliceAction(publicState, activeHeli, diff);
        if (decision.action === 'MOVE') {
          const next = applyPoliceMove(
            publicState,
            activeHeli,
            decision.to,
            culpritHistory,
          );
          sound.playHeliMove();
          setPublicState(next);
          if (next.phase === 'GAME_OVER' && next.winReason === 'ESCAPED') {
            sound.playEscape();
            triggerCutin('逃走成功！', '11ラウンド逃げ切りに成功しました！', 'culprit');
          }
        } else {
          const ev = evaluateSearch(
            decision.target,
            culpritHistory,
            publicState.settings.beginnerMode,
          );
          commitSearchResult(
            {
              heliId: activeHeli,
              target: decision.target,
              round: publicState.round,
              result: ev.result,
              clueColor: ev.clueColor,
              clueRound: ev.clueRound,
              fullHistory: ev.result === 'ARREST' ? culpritHistory : undefined,
              fullHistoryOnEscape: culpritHistory,
            },
          );
        }
      }, 720);
      return () => window.clearTimeout(timer);
    }
  }, [
    playMode,
    publicState,
    settings.humanSide,
    settings.cpuDifficulty,
    culpritHistory,
    scanTarget,
    commitSearchResult,
    triggerCutin,
  ]);

  // 現在自分が操作可能か判定
  const setupHeliId = useMemo(() => {
    if (!publicState || publicState.phase !== 'POLICE_SETUP') return null;
    return getNextSetupHeli(publicState.helis);
  }, [publicState]);

  const canInteract = useMemo(() => {
    if (!publicState || publicState.phase === 'GAME_OVER' || scanTarget || privacyCover) {
      return false;
    }
    if (publicState.phase === 'POLICE_SETUP') {
      if (viewerRole !== 'police') return false;
      if (playMode === 'online' && setupHeliId) {
        return myHelis.includes(setupHeliId);
      }
      return true;
    }
    if (publicState.phase === 'CULPRIT_TURN') {
      return viewerRole === 'culprit';
    }
    if (publicState.phase === 'POLICE_TURN') {
      if (viewerRole !== 'police') return false;
      if (!selectedHeliId) return false;
      const h = publicState.helis[selectedHeliId];
      if (!h || h.actedThisRound) return false;
      if (playMode === 'online') return myHelis.includes(selectedHeliId);
      return true;
    }
    return false;
  }, [
    publicState,
    scanTarget,
    privacyCover,
    viewerRole,
    playMode,
    setupHeliId,
    myHelis,
    selectedHeliId,
  ]);

  const validSetupPositions = useMemo(() => {
    if (!publicState || publicState.phase !== 'POLICE_SETUP') return [];
    return getValidHeliSetupPositions(publicState.helis);
  }, [publicState]);

  const validHeliMoves = useMemo(() => {
    if (!publicState || publicState.phase !== 'POLICE_TURN' || !selectedHeliId) return [];
    return getValidHeliMoves(selectedHeliId, publicState.helis);
  }, [publicState, selectedHeliId]);

  const validHeliSearches = useMemo(() => {
    if (!publicState || publicState.phase !== 'POLICE_TURN' || !selectedHeliId) return [];
    return getValidHeliSearches(selectedHeliId, publicState.helis);
  }, [publicState, selectedHeliId]);

  const validCulpritMoves = useMemo(() => {
    if (!publicState || publicState.phase !== 'CULPRIT_TURN') return [];
    return getValidCulpritMoves(publicState.round, culpritHistory);
  }, [publicState, culpritHistory]);

  // プレビューの確定実行
  const executePreview = useCallback(
    (targetPreview: BoardSelectionPreview) => {
      if (!publicState || !targetPreview) return;
      setPreview(null);

      if (targetPreview.kind === 'SETUP') {
        const next = applyPoliceSetup(
          publicState,
          targetPreview.heliId,
          targetPreview.pos,
        );
        sound.playHeliMove();
        setPublicState(next);

        if (playMode === 'online') {
          const msg: P2PMessage = {
            type: 'POLICE_SETUP_PLACE',
            playerId: myPlayerId,
            heliId: targetPreview.heliId,
            pos: targetPreview.pos,
          };
          if (isHost) p2pRef.current?.broadcast(msg);
          else p2pRef.current?.sendToHost(msg);
        }

        if (next.phase === 'CULPRIT_TURN') {
          if (playMode === 'offline') {
            setOfflineActiveRole('culprit');
            setPrivacyCover({
              role: 'culprit',
              subtitle: '警察の初期配置が終わりました。第1ラウンドの潜伏先をえらびます。',
            });
          } else {
            triggerCutin('第1ラウンド', '犯人が最初の潜伏先を選んでいます…', 'culprit');
          }
        }
        return;
      }

      if (targetPreview.kind === 'CULPRIT_MOVE') {
        // 1ラウンド1件の不変条件ガード
        if (culpritHistory.length >= publicState.round) return;
        const step: CulpritStep = {
          round: publicState.round,
          row: targetPreview.pos.row,
          col: targetPreview.pos.col,
          color: getClueColorForRound(publicState.round),
        };
        const nextHistory = [...culpritHistory, step];
        setCulpritHistory(nextHistory);
        const next = applyCulpritMoved(publicState, publicState.round);
        sound.playCulpritHide();
        setPublicState(next);

        if (playMode === 'online') {
          const msg: P2PMessage = {
            type: 'CULPRIT_MOVED',
            round: publicState.round,
          };
          if (isHost) p2pRef.current?.broadcast(msg);
          else p2pRef.current?.sendToHost(msg);
        } else if (playMode === 'offline') {
          setOfflineActiveRole('police');
          setPrivacyCover({
            role: 'police',
            subtitle: `犯人が第${publicState.round}ラウンドの移動を終えました。警察の捜査フェーズです。`,
          });
        }
        return;
      }

      if (targetPreview.kind === 'MOVE') {
        const next = applyPoliceMove(
          publicState,
          targetPreview.heliId,
          targetPreview.to,
          playMode !== 'online' ? culpritHistory : undefined,
        );
        sound.playHeliMove();
        setPublicState(next);

        if (playMode === 'online') {
          const msg: P2PMessage = {
            type: 'POLICE_MOVE',
            playerId: myPlayerId,
            heliId: targetPreview.heliId,
            to: targetPreview.to,
            round: publicState.round,
          };
          if (isHost) p2pRef.current?.broadcast(msg);
          else p2pRef.current?.sendToHost(msg);
        } else {
          if (next.phase === 'GAME_OVER' && next.winReason === 'ESCAPED') {
            sound.playEscape();
            triggerCutin('逃走成功！', '犯人が11ラウンド逃げ切りました！', 'culprit');
          } else if (playMode === 'offline' && next.phase === 'CULPRIT_TURN') {
            setOfflineActiveRole('culprit');
            setPrivacyCover({
              role: 'culprit',
              subtitle: `警察のすべてのヘリが行動完了しました。第${next.round}ラウンドの移動先をえらびます。`,
            });
          }
        }
        return;
      }

      if (targetPreview.kind === 'SEARCH') {
        if (playMode === 'online') {
          const msg: P2PMessage = {
            type: 'POLICE_SEARCH',
            playerId: myPlayerId,
            heliId: targetPreview.heliId,
            row: targetPreview.target.row,
            col: targetPreview.target.col,
            round: publicState.round,
          };
          sound.playScan();
          setScanTarget({
            row: targetPreview.target.row,
            col: targetPreview.target.col,
          });
          if (isHost) {
            p2pRef.current?.sendToCulprit(lobbyPlayers, msg);
          } else {
            p2pRef.current?.sendToHost(msg);
          }
        } else {
          const ev = evaluateSearch(
            targetPreview.target,
            culpritHistory,
            publicState.settings.beginnerMode,
          );
          commitSearchResult(
            {
              heliId: targetPreview.heliId,
              target: targetPreview.target,
              round: publicState.round,
              result: ev.result,
              clueColor: ev.clueColor,
              clueRound: ev.clueRound,
              fullHistory: ev.result === 'ARREST' ? culpritHistory : undefined,
              fullHistoryOnEscape: culpritHistory,
            },
            (nextState) => {
              if (playMode === 'offline' && nextState.phase === 'CULPRIT_TURN') {
                // オフライン時は最後の捜索結果や痕跡発見を確認してから画面隠しカバーを出す
                const delayMs = ev.result === 'CLUE' ? 1400 : 750;
                window.setTimeout(() => {
                  setOfflineActiveRole('culprit');
                  setPrivacyCover({
                    role: 'culprit',
                    subtitle: `警察の捜査が終了しました。第${nextState.round}ラウンドの移動先をえらびます。`,
                  });
                }, delayMs);
              }
            },
          );
        }
      }
    },
    [
      publicState,
      playMode,
      myPlayerId,
      isHost,
      culpritHistory,
      lobbyPlayers,
      commitSearchResult,
      triggerCutin,
    ],
  );

  // 盤面タップハンドラ（どのビルをタップしても詳細説明を表示し、有効手ならプレビュー/確定）
  const handleClickBuilding = (pos: BuildingPos) => {
    if (!publicState) return;

    if (viewerRole === 'police' && pinMode) {
      const ping: PingEvent = {
        id: `ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'building',
        row: pos.row,
        col: pos.col,
        senderName: playerName,
        createdAt: Date.now(),
      };
      pushPing(ping);
      setPinMode(false);
      if (playMode === 'online') {
        const msg: P2PMessage = { type: 'POLICE_PING', ping };
        if (isHost) p2pRef.current?.broadcastToPolice(lobbyPlayers, msg);
        else p2pRef.current?.sendToHost(msg);
      }
      return;
    }

    if (viewerRole === 'police' && noteMode !== 'none') {
      const k = bKey(pos.row, pos.col);
      sound.playTap();
      setNotes((prev) => {
        const next = { ...prev };
        if (next[k] === noteMode) delete next[k];
        else next[k] = noteMode;
        return next;
      });
      setInspectedBuilding(pos);
      return;
    }

    // どのビルでもタップで意味・状態の詳細説明を表示
    setInspectedBuilding(pos);

    if (!canInteract) {
      sound.playTap();
      return;
    }

    if (viewerRole === 'culprit' && publicState.phase === 'CULPRIT_TURN') {
      const isValid = validCulpritMoves.some(
        (m) => m.row === pos.row && m.col === pos.col,
      );
      if (!isValid) {
        sound.playTap();
        return;
      }
      if (
        preview?.kind === 'CULPRIT_MOVE' &&
        preview.pos.row === pos.row &&
        preview.pos.col === pos.col
      ) {
        executePreview(preview);
      } else {
        sound.playTap();
        setPreview({ kind: 'CULPRIT_MOVE', pos });
      }
      return;
    }

    if (viewerRole === 'police' && publicState.phase === 'POLICE_TURN' && selectedHeliId) {
      const isValid = validHeliSearches.some(
        (b) => b.row === pos.row && b.col === pos.col,
      );
      if (!isValid) {
        sound.playTap();
        return;
      }
      if (
        preview?.kind === 'SEARCH' &&
        preview.heliId === selectedHeliId &&
        preview.target.row === pos.row &&
        preview.target.col === pos.col
      ) {
        executePreview(preview);
      } else {
        sound.playTap();
        setPreview({ kind: 'SEARCH', heliId: selectedHeliId, target: pos });
      }
    } else {
      sound.playTap();
    }
  };

  const handleClickIntersection = (pos: IntersectionPos) => {
    if (!publicState) return;

    if (viewerRole === 'police' && pinMode) {
      const ping: PingEvent = {
        id: `ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'intersection',
        row: pos.row,
        col: pos.col,
        senderName: playerName,
        createdAt: Date.now(),
      };
      pushPing(ping);
      setPinMode(false);
      if (playMode === 'online') {
        const msg: P2PMessage = { type: 'POLICE_PING', ping };
        if (isHost) p2pRef.current?.broadcastToPolice(lobbyPlayers, msg);
        else p2pRef.current?.sendToHost(msg);
      }
      return;
    }

    if (!canInteract || viewerRole !== 'police') return;

    if (publicState.phase === 'POLICE_SETUP' && setupHeliId) {
      if (
        preview?.kind === 'SETUP' &&
        preview.heliId === setupHeliId &&
        preview.pos.row === pos.row &&
        preview.pos.col === pos.col
      ) {
        executePreview(preview);
      } else {
        sound.playTap();
        setPreview({ kind: 'SETUP', heliId: setupHeliId, pos });
      }
      return;
    }

    if (publicState.phase === 'POLICE_TURN' && selectedHeliId) {
      if (
        preview?.kind === 'MOVE' &&
        preview.heliId === selectedHeliId &&
        preview.to.row === pos.row &&
        preview.to.col === pos.col
      ) {
        executePreview(preview);
      } else {
        sound.playTap();
        setPreview({ kind: 'MOVE', heliId: selectedHeliId, to: pos });
      }
    }
  };

  const handleSendStamp = (text: string) => {
    const stamp: StampEvent = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      senderName: playerName,
      role: viewerRole,
      createdAt: Date.now(),
    };
    pushStamp(stamp);
    setShowStampMenu(false);
    if (playMode === 'online') {
      const msg: P2PMessage = { type: 'QUICK_STAMP', stamp };
      if (isHost) p2pRef.current?.broadcast(msg);
      else p2pRef.current?.sendToHost(msg);
    }
  };

  // 再戦ハンドラ
  const handleRematch = (swapRoles: boolean) => {
    if (playMode === 'cpu') {
      const nextSide: PlayerRole = swapRoles
        ? (settings.humanSide ?? 'police') === 'police'
          ? 'culprit'
          : 'police'
        : settings.humanSide ?? 'police';
      const nextSettings = { ...settings, humanSide: nextSide };
      setSettings(nextSettings);
      startNewGame(undefined, nextSettings);
      return;
    }

    if (playMode === 'offline') {
      startNewGame();
      return;
    }

    if (playMode === 'online' && isHost) {
      if (!swapRoles) {
        startNewGame(lobbyPlayers, settings);
      } else {
        const culprit = lobbyPlayers.find((p) => p.role === 'culprit');
        const policeList = lobbyPlayers.filter((p) => p.role === 'police');
        const nextCulpritTarget = policeList[0];
        if (!culprit || !nextCulpritTarget) {
          startNewGame(lobbyPlayers, settings);
          return;
        }
        const swapped = autoAssignHelis(
          lobbyPlayers.map((p) => {
            if (p.id === culprit.id) return { ...p, role: 'police' as const };
            if (p.id === nextCulpritTarget.id) return { ...p, role: 'culprit' as const };
            return p;
          }),
        );
        setLobbyPlayers(swapped);
        startNewGame(swapped, settings);
      }
    }
  };

  const handleBackToLobby = () => {
    clearSavedCulpritHistory(roomCode);
    if (playMode === 'online') {
      if (isHost) {
        p2pRef.current?.broadcast({ type: 'RETURN_TO_LOBBY' });
      } else {
        handleLeaveOnlineRoom();
        return;
      }
    }
    setPublicState(null);
    setCulpritHistory([]);
    setPreview(null);
    setInspectedBuilding(null);
    setPrivacyCover(null);
  };

  // オンライン対戦時の逃走成功履歴送信の安全ネット
  useEffect(() => {
    if (
      playMode === 'online' &&
      publicState?.phase === 'GAME_OVER' &&
      publicState.winReason === 'ESCAPED' &&
      !publicState.revealedCulpritHistory &&
      viewerRole === 'culprit' &&
      culpritHistory.length > 0
    ) {
      const escapedMsg: P2PMessage = {
        type: 'CULPRIT_ESCAPED',
        fullHistory: culpritHistory,
      };
      setPublicState((curr) =>
        curr ? applyCulpritEscaped(curr, culpritHistory) : curr,
      );
      if (isHost) {
        p2pRef.current?.broadcast(escapedMsg);
      } else {
        p2pRef.current?.sendToHost(escapedMsg);
      }
    }
  }, [playMode, publicState, viewerRole, culpritHistory, isHost]);

  const inspectedDescription = useMemo(() => {
    if (!publicState || !inspectedBuilding) return null;
    return describeBuildingForViewer(
      inspectedBuilding,
      publicState,
      viewerRole,
      culpritHistory,
      notes,
    );
  }, [inspectedBuilding, publicState, viewerRole, culpritHistory, notes]);

  // リプレイフレーム生成
  const replayData = useMemo(() => {
    if (!publicState || publicState.phase !== 'GAME_OVER') return null;
    return buildReplayFrames(publicState);
  }, [publicState]);

  const currentReplayFrame = useMemo(() => {
    if (!replayData) return null;
    return replayData.frames[replayFrameIndex] ?? replayData.frames[0] ?? null;
  }, [replayData, replayFrameIndex]);

  // ロビー表示
  if (!publicState) {
    return (
      <LobbyScreen
        initialRoomCode={initialRoom}
        playerName={playerName}
        myPlayerId={myPlayerId}
        playMode={playMode}
        roomCode={roomCode}
        connectionStatus={connectionStatus}
        connectionError={connectionError}
        isHost={isHost}
        lobbyPlayers={lobbyPlayers}
        settings={settings}
        muted={muted}
        onChangeName={setPlayerName}
        onChangeMode={setPlayMode}
        onChangeSettings={handleUpdateLobbySettings}
        onCreateOnlineRoom={handleCreateOnlineRoom}
        onJoinOnlineRoom={handleJoinOnlineRoom}
        onLeaveOnlineRoom={handleLeaveOnlineRoom}
        onUpdatePlayerRole={handleUpdatePlayerRole}
        onTogglePlayerHeli={handleTogglePlayerHeli}
        onStartGame={() => startNewGame()}
        onToggleMute={() => setMuted(sound.toggleMute())}
      />
    );
  }

  const policeCountOnline = lobbyPlayers.filter((p) => p.role === 'police').length;
  const showPinButton = playMode === 'online' && viewerRole === 'police' && policeCountOnline >= 2;
  const isOpponentThinking =
    publicState.phase !== 'GAME_OVER' && !canInteract && !privacyCover;

  const phaseLabel = (() => {
    if (publicState.phase === 'GAME_OVER') return '試合終了・ふりかえり';
    if (publicState.phase === 'POLICE_SETUP') return '警察 初期配置';
    if (publicState.phase === 'CULPRIT_TURN') return '犯人のターン';
    return '警察のターン';
  })();

  const culpritCurrentPos =
    culpritHistory.length > 0 ? culpritHistory[culpritHistory.length - 1] : null;

  return (
    <div className="h-[100dvh] w-screen overflow-hidden select-none touch-none bg-[#060A13] text-slate-100 flex flex-col lg:flex-row relative">
      {/* モバイル上部ヘッダー */}
      <header className="lg:hidden h-12 shrink-0 px-3 console-panel border-x-0 border-t-0 flex items-center justify-between gap-2 relative overflow-hidden">
        {isOpponentThinking && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-slate-800 overflow-hidden">
            <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-radar-sweep" />
          </div>
        )}

        <div className="flex items-center gap-1.5 min-w-0">
          <span className="px-2 py-0.5 rounded-md console-subcard text-xs font-black text-white shrink-0">
            第{publicState.round} / {MAX_ROUNDS}回
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
              viewerRole === 'police'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/35'
                : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
            }`}
          >
            {viewerRole === 'police' ? <Shield className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
            {viewerRole === 'police' ? '警察' : '犯人'}
          </span>
          <span className="text-[11px] text-slate-200 font-semibold truncate">{phaseLabel}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {playMode === 'online' && (
            <span
              className="p-1.5 rounded-lg bg-slate-800 text-xs"
              title={getConnectionTitleJa(connectionStatus)}
            >
              {connectionStatus === 'connected' ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              )}
            </span>
          )}
          {playMode === 'online' && (
            <button
              type="button"
              onClick={() => setShowStampMenu((v) => !v)}
              className="p-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200"
              aria-label="スタンプを送る"
            >
              <MessageSquare className="w-3.5 h-3.5 text-cyan-300" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowLogDrawer(true)}
            className="p-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200"
            aria-label="捜査記録"
          >
            <History className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMuted(sound.toggleMute())}
            className="p-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200"
            aria-label="音のオンオフ"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="p-1.5 rounded-lg bg-slate-800 border border-slate-600/60 text-slate-200"
            aria-label="あそび方"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* メイン盤面エリア（常に1画面内に正方形でフィット） */}
      <main className="flex-1 min-h-0 min-w-0 p-2 sm:p-3 lg:p-4 flex items-center justify-center relative">
        <div className="w-full h-full flex items-center justify-center">
          <div className="aspect-square max-h-full max-w-full w-full h-full flex items-center justify-center">
            <GameBoard
              publicState={publicState}
              viewerRole={viewerRole}
              canInteract={canInteract}
              selectedHeliId={selectedHeliId}
              setupHeliId={setupHeliId}
              validSetupPositions={validSetupPositions}
              validHeliMoves={validHeliMoves}
              validHeliSearches={validHeliSearches}
              validCulpritMoves={validCulpritMoves}
              culpritHistory={
                publicState.phase === 'GAME_OVER' && publicState.revealedCulpritHistory
                  ? publicState.revealedCulpritHistory
                  : culpritHistory
              }
              preview={preview}
              inspectedBuilding={inspectedBuilding}
              noteMode={noteMode}
              pinMode={pinMode}
              notes={notes}
              activePings={activePings}
              scanTarget={scanTarget}
              replayFrame={currentReplayFrame}
              onSelectHeli={(id) => {
                sound.playTap();
                setSelectedHeliId(id);
                setPreview(null);
              }}
              onClickBuilding={handleClickBuilding}
              onClickIntersection={handleClickIntersection}
            />
          </div>
        </div>

        {/* ビル詳細説明バー（盤面タップで表示・ノースクロール維持のフローティング1行バー） */}
        {inspectedDescription && (
          <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[94%] sm:max-w-[85%] console-panel rounded-full px-3.5 py-1.5 flex items-center gap-2 text-[11px] sm:text-xs text-slate-100 shadow-xl">
            <span className="truncate font-semibold">{inspectedDescription}</span>
            <button
              type="button"
              onClick={() => setInspectedBuilding(null)}
              className="p-0.5 rounded-full bg-slate-800 text-slate-300 hover:text-white shrink-0"
              aria-label="説明を閉じる"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* スタンプトースト通知 */}
        {stamps.length > 0 && (
          <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-col gap-1.5">
            {stamps.map((s) => (
              <div
                key={s.id}
                className="console-panel px-3 py-1.5 rounded-xl text-xs flex items-center gap-2"
              >
                <span
                  className={`font-bold ${
                    s.role === 'culprit' ? 'text-rose-300' : 'text-cyan-300'
                  }`}
                >
                  {s.senderName}：
                </span>
                <span className="text-white font-bold">{s.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* モバイル用スタンプ選択ポップオーバー */}
        {showStampMenu && (
          <div className="lg:hidden absolute top-2 right-2 z-30 console-panel rounded-2xl p-2 flex flex-col gap-1">
            {QUICK_STAMPS.map((txt) => (
              <button
                key={txt}
                type="button"
                onClick={() => handleSendStamp(txt)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-cyan-500/20 text-xs font-bold text-white text-left"
              >
                {txt}
              </button>
            ))}
          </div>
        )}
      </main>

      {/* モバイル下部ドック */}
      <div className="lg:hidden shrink-0">
        {publicState.phase === 'GAME_OVER' && replayData ? (
          <ReplayControls
            layout="mobile"
            publicState={publicState}
            playMode={playMode}
            isHost={isHost}
            frameIndex={replayFrameIndex}
            frames={replayData.frames}
            totalSearches={replayData.totalSearches}
            onChangeFrame={setReplayFrameIndex}
            onRematch={handleRematch}
            onBackToLobby={handleBackToLobby}
          />
        ) : (
          <ActionDock
            layout="mobile"
            publicState={publicState}
            playMode={playMode}
            viewerRole={viewerRole}
            canInteract={canInteract}
            myHelis={myHelis}
            selectedHeliId={selectedHeliId}
            setupHeliId={setupHeliId}
            validCulpritMovesCount={validCulpritMoves.length}
            culpritCurrentPos={culpritCurrentPos}
            preview={preview}
            noteMode={noteMode}
            pinMode={pinMode}
            showPinButton={showPinButton}
            onSelectHeli={(id) => {
              sound.playTap();
              setSelectedHeliId(id);
              setPreview(null);
            }}
            onToggleNoteMode={(mode) => {
              setPinMode(false);
              setPreview(null);
              setNoteMode((curr) => (curr === mode ? 'none' : mode));
            }}
            onTogglePinMode={() => {
              setNoteMode('none');
              setPreview(null);
              setPinMode((v) => !v);
            }}
            onConfirm={() => executePreview(preview)}
            onCancelPreview={() => setPreview(null)}
          />
        )}
      </div>

      {/* PC / 横画面 右サイドバー */}
      <aside className="hidden lg:flex lg:w-[348px] xl:w-[372px] shrink-0 h-full border-l border-cyan-400/20 bg-[#080E1C] p-4 flex-col gap-3 overflow-hidden">
        {/* 状況パネル */}
        <div className="console-panel rounded-2xl p-3.5 relative overflow-hidden">
          {isOpponentThinking && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-slate-800 overflow-hidden">
              <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-radar-sweep" />
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-extrabold tracking-widest text-cyan-300">
                シティチェイス
              </div>
              <div className="text-xl font-black text-white flex items-baseline gap-1.5 mt-0.5">
                <span>第{publicState.round}ラウンド</span>
                <span className="text-xs font-bold text-slate-400">/ 全{MAX_ROUNDS}回</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMuted(sound.toggleMute())}
                className="btn-console p-2 rounded-xl bg-slate-800 border border-slate-600/60 text-slate-100"
                title="音のオンオフ"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-cyan-300" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowRulesModal(true)}
                className="btn-console p-2 rounded-xl bg-slate-800 border border-slate-600/60 text-slate-100"
                title="あそび方"
              >
                <BookOpen className="w-4 h-4 text-cyan-300" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded-lg font-extrabold inline-flex items-center gap-1.5 border ${
                viewerRole === 'police'
                  ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200'
                  : 'bg-rose-500/20 border-rose-400/45 text-rose-200'
              }`}
            >
              {viewerRole === 'police' ? <Shield className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
              担当：{viewerRole === 'police' ? '警察' : '犯人'}
            </span>

            <span className="text-slate-200 font-bold flex items-center gap-1.5">
              {isOpponentThinking && <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />}
              {phaseLabel}
            </span>
          </div>
        </div>

        {/* 操作パネル / ふりかえりパネル */}
        {publicState.phase === 'GAME_OVER' && replayData ? (
          <ReplayControls
            layout="desktop"
            publicState={publicState}
            playMode={playMode}
            isHost={isHost}
            frameIndex={replayFrameIndex}
            frames={replayData.frames}
            totalSearches={replayData.totalSearches}
            onChangeFrame={setReplayFrameIndex}
            onRematch={handleRematch}
            onBackToLobby={handleBackToLobby}
          />
        ) : (
          <ActionDock
            layout="desktop"
            publicState={publicState}
            playMode={playMode}
            viewerRole={viewerRole}
            canInteract={canInteract}
            myHelis={myHelis}
            selectedHeliId={selectedHeliId}
            setupHeliId={setupHeliId}
            validCulpritMovesCount={validCulpritMoves.length}
            culpritCurrentPos={culpritCurrentPos}
            preview={preview}
            noteMode={noteMode}
            pinMode={pinMode}
            showPinButton={showPinButton}
            onSelectHeli={(id) => {
              sound.playTap();
              setSelectedHeliId(id);
              setPreview(null);
            }}
            onToggleNoteMode={(mode) => {
              setPinMode(false);
              setPreview(null);
              setNoteMode((curr) => (curr === mode ? 'none' : mode));
            }}
            onTogglePinMode={() => {
              setNoteMode('none');
              setPreview(null);
              setPinMode((v) => !v);
            }}
            onConfirm={() => executePreview(preview)}
            onCancelPreview={() => setPreview(null)}
          />
        )}

        {/* コンパクト捜査記録 */}
        <div className="flex-1 min-h-0 console-panel rounded-2xl p-3 flex flex-col">
          <div className="text-xs font-extrabold text-slate-300 mb-2 flex items-center justify-between">
            <span>捜査記録</span>
            {publicState.settings.beginnerMode && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                初心者モード
              </span>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1.5 pr-1">
            {[...publicState.logs].reverse().map((log) => (
              <div
                key={log.id}
                className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                  log.tone === 'clue'
                    ? 'bg-amber-500/15 border-amber-400/35 text-amber-200 font-semibold'
                    : log.tone === 'success'
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 font-bold'
                      : log.tone === 'alert'
                        ? 'bg-rose-500/15 border-rose-400/35 text-rose-200 font-semibold'
                        : log.tone === 'empty'
                          ? 'bg-slate-950/60 border-slate-800 text-slate-400'
                          : 'console-subcard text-slate-200'
                }`}
              >
                {log.text}
              </div>
            ))}
          </div>
        </div>

        {/* フッター: クイックスタンプ / 退出 */}
        <div className="shrink-0 flex flex-col gap-2">
          {playMode === 'online' && (
            <div className="grid grid-cols-4 gap-1">
              {QUICK_STAMPS.map((txt) => (
                <button
                  key={txt}
                  type="button"
                  onClick={() => handleSendStamp(txt)}
                  className="btn-console py-1.5 px-1 rounded-lg bg-slate-800 border border-slate-600/60 text-[10px] font-bold text-slate-100 truncate"
                >
                  {txt}
                </button>
              ))}
            </div>
          )}
          {publicState.phase !== 'GAME_OVER' && (
            <button
              type="button"
              onClick={handleBackToLobby}
              className="btn-console w-full py-2 rounded-xl bg-slate-800/90 border border-slate-600/60 text-xs font-bold text-slate-300 hover:text-white"
            >
              試合を中断して戻る
            </button>
          )}
        </div>
      </aside>

      {/* モバイル用捜査記録ドロワー */}
      {showLogDrawer && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md max-h-[75dvh] console-panel rounded-3xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-white">捜査記録</span>
              <div className="flex items-center gap-2">
                {publicState.phase !== 'GAME_OVER' && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowLogDrawer(false);
                      handleBackToLobby();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-bold"
                  >
                    中断して戻る
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowLogDrawer(false)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
                  aria-label="閉じる"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {[...publicState.logs].reverse().map((log) => (
                <div
                  key={log.id}
                  className="text-xs px-3 py-2 rounded-xl console-subcard text-slate-200"
                >
                  {log.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ゲーム中ルールモーダル */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="max-w-md w-full console-panel rounded-3xl p-5 text-xs text-slate-200 leading-relaxed flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="text-base font-black text-white">操作とルール早見表</h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
                aria-label="閉じる"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>・警察は1ラウンドごとに3機すべて「隣の交差点へ移動」または「周囲4棟のうち1つを捜索」します。</div>
            <div>・犯人は2ラウンド目以降、上下左右の未訪問ビルへ1マス移動し、痕跡（1回目：黄 / 6回目：赤 / その他：青）を残します。</div>
            <div>・盤面の緑リング（移動）や黄枠ビル（捜索）を1回タップで確認表示し、同じ場所をもう1回タップ（または決定ボタン）で実行します。</div>
          </div>
        </div>
      )}

      {/* カットイン・プライバシーカバー */}
      <CutinOverlay cutin={cutin} />
      {privacyCover && (
        <PrivacyCover
          nextRole={privacyCover.role}
          round={publicState.round}
          subtitle={privacyCover.subtitle}
          onUnlock={() => setPrivacyCover(null)}
        />
      )}
    </div>
  );
}
