import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  BookOpen,
  Check,
  Copy,
  Cpu,
  Globe,
  Play,
  QrCode,
  Shield,
  Users,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALL_HELI_IDS,
  ConnectionStatus,
  CpuDifficulty,
  GameSettings,
  HELI_CONFIG,
  HeliId,
  LobbyPlayer,
  PlayMode,
  PlayerRole,
} from '../types/game';
import { validatePoliceAssignments } from '../network/p2pManager';

interface LobbyScreenProps {
  initialRoomCode: string;
  playerName: string;
  myPlayerId: string;
  playMode: PlayMode;
  roomCode: string;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  isHost: boolean;
  lobbyPlayers: LobbyPlayer[];
  settings: GameSettings;
  muted: boolean;
  onChangeName: (name: string) => void;
  onChangeMode: (mode: PlayMode) => void;
  onChangeSettings: (settings: GameSettings) => void;
  onCreateOnlineRoom: () => void;
  onJoinOnlineRoom: (code: string) => void;
  onLeaveOnlineRoom: () => void;
  onUpdatePlayerRole: (targetId: string, role: PlayerRole) => void;
  onTogglePlayerHeli: (targetId: string, heliId: HeliId) => void;
  onStartGame: () => void;
  onToggleMute: () => void;
}

function getConnectionStatusJa(status: ConnectionStatus): string {
  switch (status) {
    case 'connected':
      return '接続完了';
    case 'connecting':
      return '接続中…';
    case 'reconnecting':
      return '再接続中…';
    case 'disconnected':
      return '切断';
    case 'error':
      return '接続エラー';
    default:
      return '待機中';
  }
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  initialRoomCode,
  playerName,
  myPlayerId,
  playMode,
  roomCode,
  connectionStatus,
  connectionError,
  isHost,
  lobbyPlayers,
  settings,
  muted,
  onChangeName,
  onChangeMode,
  onChangeSettings,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onLeaveOnlineRoom,
  onUpdatePlayerRole,
  onTogglePlayerHeli,
  onStartGame,
  onToggleMute,
}) => {
  const [joinInput, setJoinInput] = useState(initialRoomCode);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showQr, setShowQr] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const shareUrl = roomCode
    ? `${window.location.origin}${window.location.pathname}?room=${roomCode}`
    : '';

  useEffect(() => {
    if (!shareUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0F172A', light: '#F8FAFC' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [shareUrl]);

  const handleCopyInvite = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const canStartOnline =
    isHost &&
    lobbyPlayers.length >= 2 &&
    lobbyPlayers.length <= 4 &&
    validatePoliceAssignments(lobbyPlayers);

  const onlineValidationMsg = (() => {
    if (lobbyPlayers.length < 2) return '2〜4人そろうと開始できます（現在1人）';
    const culprits = lobbyPlayers.filter((p) => p.role === 'culprit').length;
    if (culprits !== 1) return '犯人は必ず1人だけ選んでください';
    if (!validatePoliceAssignments(lobbyPlayers)) {
      return '1号機・2号機・3号機をすべて警察へ割り当ててください';
    }
    return null;
  })();

  return (
    <div className="min-h-[100dvh] w-full bg-[#060A13] text-slate-100 flex flex-col items-center justify-center p-3 sm:p-5 relative overflow-y-auto">
      {/* 軽量SVG背景：深夜の摩天楼シルエット＋サーチライト */}
      <svg
        viewBox="0 0 1200 720"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none fixed inset-0 w-full h-full opacity-75"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skyBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#050811" />
            <stop offset="65%" stopColor="#0B152A" />
            <stop offset="100%" stopColor="#0E1B36" />
          </linearGradient>
          <linearGradient id="titleBeamCyan" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="titleBeamRose" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="1200" height="720" fill="url(#skyBg)" />
        {/* サーチライト光条 */}
        <polygon points="160,0 440,720 640,720" fill="url(#titleBeamCyan)" />
        <polygon points="1020,0 560,720 750,720" fill="url(#titleBeamRose)" />
        {/* 星空ドット */}
        <g fill="#94A3B8" opacity="0.45">
          <circle cx="120" cy="80" r="1.4" />
          <circle cx="290" cy="52" r="1.2" />
          <circle cx="510" cy="95" r="1.6" />
          <circle cx="770" cy="48" r="1.3" />
          <circle cx="940" cy="110" r="1.5" />
          <circle cx="1110" cy="70" r="1.2" />
        </g>
        {/* 摩天楼シルエット */}
        <g fill="#070E1D">
          <rect x="0" y="500" width="95" height="220" />
          <rect x="85" y="440" width="80" height="280" />
          <rect x="160" y="520" width="70" height="200" />
          <rect x="225" y="410" width="95" height="310" />
          <rect x="315" y="485" width="85" height="235" />
          <rect x="395" y="455" width="90" height="265" />
          <rect x="720" y="460" width="85" height="260" />
          <rect x="800" y="395" width="95" height="325" />
          <rect x="890" y="490" width="75" height="230" />
          <rect x="960" y="430" width="105" height="290" />
          <rect x="1060" y="475" width="80" height="245" />
          <rect x="1135" y="510" width="65" height="210" />
        </g>
        {/* さりげないビルの明かり */}
        <g fill="#FDE047" opacity="0.35">
          <rect x="105" y="465" width="7" height="5" />
          <rect x="125" y="482" width="7" height="5" />
          <rect x="245" y="440" width="8" height="5" />
          <rect x="270" y="460" width="8" height="5" />
          <rect x="820" y="425" width="8" height="5" />
          <rect x="845" y="452" width="8" height="5" />
          <rect x="985" y="465" width="8" height="5" />
          <rect x="1015" y="490" width="8" height="5" />
        </g>
      </svg>

      <div className="relative z-10 w-full max-w-xl console-panel rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
        {/* ゲームタイトルヘッダー */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-cyan-400/20">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-[11px] font-bold text-cyan-300 mb-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
              深夜の都市追跡推理ボードゲーム
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-wider text-white drop-shadow-[0_3px_0_rgba(6,182,212,0.45)]">
              シティチェイス
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="btn-console px-3 py-2 rounded-xl bg-slate-800 border border-slate-600/60 text-xs font-bold text-slate-100 inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4 text-cyan-300" />
              あそび方
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="btn-console p-2 rounded-xl bg-slate-800 border border-slate-600/60 text-slate-100"
              aria-label={muted ? '音をオンにする' : '音を消す'}
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-cyan-300" />
              )}
            </button>
          </div>
        </div>

        {/* モードタブ（ゲーム機メニュー風） */}
        <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl console-subcard">
          {[
            { id: 'cpu' as const, label: 'ひとりで遊ぶ', icon: Cpu },
            { id: 'online' as const, label: 'オンライン対戦', icon: Globe },
            { id: 'offline' as const, label: '1台で交互', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = playMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeMode(tab.id)}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  active
                    ? 'btn-console bg-gradient-to-b from-cyan-400 to-cyan-600 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ひとりで遊ぶ（コンピュータ対戦） */}
        {playMode === 'cpu' && (
          <div className="flex flex-col gap-3.5">
            <div>
              <div className="text-xs font-bold text-slate-300 mb-2">担当する陣営をえらぶ</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, humanSide: 'police' })}
                  className={`p-3 rounded-2xl border-2 text-left transition ${
                    (settings.humanSide ?? 'police') === 'police'
                      ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-[0_0_20px_rgba(6,182,212,0.2)]'
                      : 'console-subcard border-slate-700/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-2 font-black text-sm text-cyan-300">
                    <Shield className="w-4 h-4" />
                    警察（ヘリ3機）
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1">
                    痕跡をたどり11回以内に逮捕する
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, humanSide: 'culprit' })}
                  className={`p-3 rounded-2xl border-2 text-left transition ${
                    settings.humanSide === 'culprit'
                      ? 'bg-rose-500/15 border-rose-400 text-white shadow-[0_0_20px_rgba(244,63,94,0.2)]'
                      : 'console-subcard border-slate-700/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-2 font-black text-sm text-rose-300">
                    <UserX className="w-4 h-4" />
                    犯人（逃走車）
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1">
                    包囲網をくぐり抜け11回逃げ切る
                  </div>
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-300 mb-2">コンピュータの強さ</div>
              <div className="grid grid-cols-2 gap-2">
                {(['easy', 'hard'] as CpuDifficulty[]).map((diff) => {
                  const active = (settings.cpuDifficulty ?? 'hard') === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, cpuDifficulty: diff })}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition ${
                        active
                          ? 'bg-slate-700/90 border-cyan-400 text-white'
                          : 'console-subcard border-slate-700/60 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {diff === 'easy' ? '初級（かんたん）' : '上級（本格推理）'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 1台で交互に遊ぶ */}
        {playMode === 'offline' && (
          <div className="rounded-2xl console-subcard p-4 text-xs text-slate-300 leading-relaxed">
            <div className="font-black text-white text-sm mb-1">1台で交互に遊ぶモード</div>
            犯人と警察のターンが切り替わるたびに、盤面を隠す確認画面が表示されます。
            対面で1台のスマホやタブレットを順番に渡しながら対戦できます。
          </div>
        )}

        {/* オンライン対戦 */}
        {playMode === 'online' && (
          <div className="flex flex-col gap-3">
            {!roomCode ? (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    あなたの名前
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => onChangeName(e.target.value)}
                    placeholder="刑事 / 探偵 / 怪盗など"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#060A14] border border-slate-600/70 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={connectionStatus === 'connecting'}
                    onClick={onCreateOnlineRoom}
                    className="btn-console py-3 px-4 rounded-xl bg-gradient-to-b from-cyan-400 to-cyan-600 disabled:opacity-50 text-slate-950 font-black text-sm"
                  >
                    {connectionStatus === 'connecting' ? '作成中…' : 'ルームを作成する'}
                  </button>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={4}
                      value={joinInput}
                      onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                      placeholder="4桁コード"
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-600/70 text-sm font-mono uppercase tracking-widest text-white focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      disabled={joinInput.trim().length !== 4 || connectionStatus === 'connecting'}
                      onClick={() => onJoinOnlineRoom(joinInput.trim())}
                      className="btn-console px-4 py-2.5 rounded-xl bg-slate-700 disabled:opacity-45 border border-slate-500/60 text-white font-bold text-xs shrink-0"
                    >
                      参加する
                    </button>
                  </div>
                </div>

                {connectionError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 px-3 py-2 text-xs text-rose-200">
                    {connectionError}
                  </div>
                )}
              </>
            ) : (
              /* ルーム接続後ロビー */
              <div className="flex flex-col gap-3">
                <div className="rounded-2xl console-subcard border border-cyan-400/35 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-slate-400">あいことば</div>
                    <div className="text-2xl font-mono font-black tracking-[0.22em] text-cyan-300">
                      {roomCode}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="btn-console px-3 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'コピー完了' : '招待リンク'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQr((v) => !v)}
                      className="btn-console px-2.5 py-2 rounded-xl bg-slate-800 border border-slate-600/60 text-slate-200 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      表示
                    </button>
                    <button
                      type="button"
                      onClick={onLeaveOnlineRoom}
                      className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 border border-slate-600/60 text-slate-300 text-xs font-bold"
                    >
                      退出
                    </button>
                  </div>
                </div>

                {showQr && qrDataUrl && (
                  <div className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white text-slate-900 self-center">
                    <img src={qrDataUrl} alt="招待バーコード" className="w-40 h-40" />
                    <div className="text-[11px] font-bold">スマホで読み取って参加</div>
                  </div>
                )}

                {/* 参加者一覧 */}
                <div className="flex flex-col gap-2">
                  <div className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span>参加者（{lobbyPlayers.length} / 4人）</span>
                    <span className="text-[11px] text-cyan-300 font-semibold">
                      {getConnectionStatusJa(connectionStatus)}
                    </span>
                  </div>

                  {lobbyPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl console-subcard p-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            p.connected ? 'bg-emerald-400' : 'bg-rose-500'
                          }`}
                        />
                        <span className="text-xs font-bold text-white truncate">
                          {p.name}
                          {p.id === myPlayerId && '（あなた）'}
                          {p.isHost && ' ★主催'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isHost ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdatePlayerRole(
                                  p.id,
                                  p.role === 'culprit' ? 'police' : 'culprit',
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                p.role === 'culprit'
                                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                                  : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                              }`}
                            >
                              {p.role === 'culprit' ? '犯人' : '警察'}
                            </button>

                            {p.role === 'police' &&
                              ALL_HELI_IDS.map((hid) => {
                                const assigned = p.assignedHelis.includes(hid);
                                return (
                                  <button
                                    key={hid}
                                    type="button"
                                    onClick={() => onTogglePlayerHeli(p.id, hid)}
                                    className={`px-2 py-1 rounded text-[10px] font-bold border ${
                                      assigned
                                        ? `${HELI_CONFIG[hid].bgClass} ${HELI_CONFIG[hid].borderClass} ${HELI_CONFIG[hid].textClass}`
                                        : 'bg-slate-900 border-slate-700 text-slate-500'
                                    }`}
                                  >
                                    {HELI_CONFIG[hid].label}
                                  </button>
                                );
                              })}
                          </>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                p.role === 'culprit'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-cyan-500/20 text-cyan-300'
                              }`}
                            >
                              {p.role === 'culprit' ? '犯人' : '警察'}
                            </span>
                            {p.assignedHelis.map((hid) => (
                              <span
                                key={hid}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${HELI_CONFIG[hid].bgClass} ${HELI_CONFIG[hid].textClass}`}
                              >
                                {HELI_CONFIG[hid].label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 初心者モード */}
        {(playMode !== 'online' || (roomCode && isHost)) && (
          <label className="flex items-center justify-between gap-3 rounded-xl console-subcard px-3.5 py-2.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-slate-100">
                初心者モード（青い痕跡にもラウンド数を表示）
              </div>
              <div className="text-[11px] text-slate-400">
                通常のままでは、黄色（1回目）・赤（6回目）・青（番号なし）になります
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.beginnerMode}
              onChange={(e) =>
                onChangeSettings({ ...settings, beginnerMode: e.target.checked })
              }
              className="w-4 h-4 accent-cyan-400 shrink-0"
            />
          </label>
        )}

        {/* 開始ボタン */}
        {playMode !== 'online' ? (
          <button
            type="button"
            onClick={onStartGame}
            className="btn-console w-full py-3.5 rounded-2xl bg-gradient-to-b from-cyan-400 to-cyan-600 text-slate-950 font-black text-base inline-flex items-center justify-center gap-2"
          >
            <Play className="w-5 h-5 fill-current" />
            作戦を開始する
          </button>
        ) : roomCode ? (
          isHost ? (
            <div className="flex flex-col gap-1.5">
              {onlineValidationMsg && (
                <div className="text-xs text-amber-300 text-center font-semibold">
                  {onlineValidationMsg}
                </div>
              )}
              <button
                type="button"
                disabled={!canStartOnline}
                onClick={onStartGame}
                className="btn-console w-full py-3.5 rounded-2xl bg-gradient-to-b from-cyan-400 to-cyan-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-base inline-flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" />
                オンライン対戦を開始
              </button>
            </div>
          ) : (
            <div className="text-center text-xs text-cyan-300 py-2 font-bold">
              主催者がゲームを開始するのを待っています…
            </div>
          )
        ) : null}
      </div>

      {/* あそび方モーダル */}
      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="max-w-lg w-full max-h-[85dvh] overflow-y-auto console-panel rounded-3xl p-5 sm:p-6 text-xs text-slate-200 leading-relaxed flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h2 className="text-lg font-black text-white">シティチェイス 基本ルール</h2>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                aria-label="閉じる"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p>
              <strong>1人の「犯人」</strong>と<strong>ヘリ3機を操る「警察」</strong>に分かれて行う、全11ラウンドの追跡推理ゲームです。
            </p>
            <div className="rounded-xl console-subcard p-3 space-y-1.5">
              <div className="font-black text-cyan-300">街の構成</div>
              <div>・ビル 5×5（25棟）：犯人が隠れながら移動するマス</div>
              <div>・交差点 4×4（16箇所）：警察ヘリが止まり、周囲4棟を捜索するマス</div>
            </div>
            <div className="rounded-xl console-subcard p-3 space-y-1.5">
              <div className="font-black text-rose-300">犯人の逃げ方と痕跡</div>
              <div>・1ラウンド目は好きなビル1棟に潜伏し、2ラウンド目以降は上下左右の未訪問ビルへ1マス移動します。</div>
              <div>
                ・通り過ぎたビルには痕跡が残ります：1回目は
                <span className="text-yellow-300 font-bold">黄色</span>、6回目は
                <span className="text-red-400 font-bold">赤色</span>、その他は
                <span className="text-sky-300 font-bold">青色</span>。
              </div>
              <div>・移動できる未訪問ビルがなくなると完全包囲で警察の勝ちになります。</div>
            </div>
            <div className="rounded-xl console-subcard p-3 space-y-1.5">
              <div className="font-black text-emerald-300">警察の捜査と勝ち負け</div>
              <div>・毎ラウンド、1〜3号機のすべてで「隣の交差点へ移動」または「周囲4棟の1つを捜索」を行います。</div>
              <div>
                ・捜索で犯人のいるビルを当てれば<strong>現行犯逮捕（警察の勝ち）</strong>！
                11ラウンド終了まで逃げ切れば<strong>犯人の勝ち</strong>です。
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
