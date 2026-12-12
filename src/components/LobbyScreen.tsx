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
    if (lobbyPlayers.length < 2) return '2〜4人揃うと開始できます（現在1人）';
    const culprits = lobbyPlayers.filter((p) => p.role === 'culprit').length;
    if (culprits !== 1) return '犯人は必ず1人だけ選択してください';
    if (!validatePoliceAssignments(lobbyPlayers)) return 'H1・H2・H3をすべて警察へ割り当ててください';
    return null;
  })();

  return (
    <div className="min-h-[100dvh] w-full bg-[#070B14] text-slate-100 flex flex-col items-center justify-center p-4 relative overflow-y-auto">
      {/* 背景アンビエント光 */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 w-96 h-96 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-rose-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-xl rounded-3xl bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl p-5 sm:p-7 flex flex-col gap-5">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono tracking-[0.28em] text-cyan-400 uppercase">
              ASYMMETRIC TACTICAL BOARDGAME
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-0.5">
              CITY CHASE
              <span className="ml-2 text-sm font-semibold text-slate-400">シティチェイス</span>
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4 text-cyan-400" />
              ルール
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-slate-200"
              aria-label={muted ? 'ミュート解除' : 'ミュート'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
            </button>
          </div>
        </div>

        {/* モードタブ */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-950/70 border border-white/10">
          {[
            { id: 'cpu' as const, label: '1人 vs CPU', icon: Cpu },
            { id: 'online' as const, label: 'オンラインP2P', icon: Globe },
            { id: 'offline' as const, label: '1端末オフライン', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = playMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeMode(tab.id)}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  active
                    ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* モード別設定 */}
        {playMode === 'cpu' && (
          <div className="flex flex-col gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">担当陣営を選択</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, humanSide: 'police' })}
                  className={`p-3 rounded-2xl border text-left transition ${
                    (settings.humanSide ?? 'police') === 'police'
                      ? 'bg-cyan-500/15 border-cyan-400 text-white'
                      : 'bg-slate-950/50 border-white/10 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-cyan-300">
                    <Shield className="w-4 h-4" />
                    警察（ヘリ3機）
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    痕跡を辿り11R以内に犯人を逮捕
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, humanSide: 'culprit' })}
                  className={`p-3 rounded-2xl border text-left transition ${
                    settings.humanSide === 'culprit'
                      ? 'bg-rose-500/15 border-rose-400 text-white'
                      : 'bg-slate-950/50 border-white/10 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-rose-300">
                    <UserX className="w-4 h-4" />
                    犯人（逃走車両）
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    包囲網を潜り抜け11R逃げ切る
                  </div>
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">CPU 強さ</div>
              <div className="grid grid-cols-2 gap-2">
                {(['easy', 'hard'] as CpuDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, cpuDifficulty: diff })}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                      (settings.cpuDifficulty ?? 'hard') === diff
                        ? 'bg-white/15 border-cyan-400 text-white'
                        : 'bg-slate-950/50 border-white/10 text-slate-400'
                    }`}
                  >
                    {diff === 'easy' ? '初級（カジュアル）' : '上級（確率推論AI）'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {playMode === 'offline' && (
          <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-4 text-xs text-slate-300 leading-relaxed">
            <div className="font-bold text-white mb-1">1端末パス＆プレイモード</div>
            犯人ターンと警察ターンの切替時に、画面を隠すプライバシーカバーが表示されます。
            対面で交互にスマホやタブレットを渡して遊べます。
          </div>
        )}

        {playMode === 'online' && (
          <div className="flex flex-col gap-3.5">
            {!roomCode ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    プレイヤー名
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => onChangeName(e.target.value)}
                    placeholder="探偵 / 刑事 / 怪盗..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={connectionStatus === 'connecting'}
                    onClick={onCreateOnlineRoom}
                    className="py-3 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm shadow-lg shadow-cyan-500/20"
                  >
                    {connectionStatus === 'connecting' ? '作成中...' : 'ルームを作成する'}
                  </button>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={4}
                      value={joinInput}
                      onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                      placeholder="4桁コード"
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm font-mono uppercase tracking-widest text-white focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      disabled={joinInput.trim().length !== 4 || connectionStatus === 'connecting'}
                      onClick={() => onJoinOnlineRoom(joinInput.trim())}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-white/15 text-white font-bold text-xs shrink-0"
                    >
                      参加
                    </button>
                  </div>
                </div>

                {connectionError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-xs text-rose-200">
                    {connectionError}
                  </div>
                )}
              </>
            ) : (
              /* ルーム接続後ロビー */
              <div className="flex flex-col gap-3">
                <div className="rounded-2xl bg-slate-950/70 border border-cyan-400/25 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono text-slate-400">ROOM CODE</div>
                    <div className="text-2xl font-mono font-black tracking-[0.22em] text-cyan-300">
                      {roomCode}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'コピー済' : '招待URL'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQr((v) => !v)}
                      className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs inline-flex items-center gap-1"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      QR
                    </button>
                    <button
                      type="button"
                      onClick={onLeaveOnlineRoom}
                      className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 border border-white/10 text-slate-300 text-xs"
                    >
                      退出
                    </button>
                  </div>
                </div>

                {showQr && qrDataUrl && (
                  <div className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-white text-slate-900 self-center">
                    <img src={qrDataUrl} alt="招待QRコード" className="w-40 h-40" />
                    <div className="text-[11px] font-bold">スマホで読み取って参加</div>
                  </div>
                )}

                {/* プレイヤー＆役割・ヘリ割当 */}
                <div className="flex flex-col gap-2">
                  <div className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>参加者 ({lobbyPlayers.length}/4)</span>
                    <span className="text-[11px] text-slate-400">
                      {connectionStatus === 'connected' ? '接続中' : connectionStatus}
                    </span>
                  </div>

                  {lobbyPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl bg-slate-950/60 border border-white/10 p-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            p.connected ? 'bg-emerald-400' : 'bg-rose-500'
                          }`}
                        />
                        <span className="text-xs font-bold text-white truncate">
                          {p.name}
                          {p.id === myPlayerId && ' (あなた)'}
                          {p.isHost && ' ★'}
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
                                    className={`px-1.5 py-1 rounded text-[10px] font-mono font-bold border ${
                                      assigned
                                        ? `${HELI_CONFIG[hid].bgClass} ${HELI_CONFIG[hid].borderClass} ${HELI_CONFIG[hid].textClass}`
                                        : 'bg-slate-900 border-white/10 text-slate-500'
                                    }`}
                                  >
                                    {hid}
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
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${HELI_CONFIG[hid].bgClass} ${HELI_CONFIG[hid].textClass}`}
                              >
                                {hid}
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

        {/* 共通オプション: 初心者モード */}
        {(playMode !== 'online' || (roomCode && isHost)) && (
          <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-white/10 px-3.5 py-2.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-slate-200">
                初心者モード（痕跡のラウンド番号を表示）
              </div>
              <div className="text-[11px] text-slate-400">
                OFF（デフォルト）では原作準拠の「色のみ」表示になります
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

        {/* ゲーム開始ボタン */}
        {playMode !== 'online' ? (
          <button
            type="button"
            onClick={onStartGame}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-400 hover:from-cyan-400 hover:to-sky-300 text-slate-950 font-black text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-cyan-500/20 active:scale-[0.99] transition"
          >
            <Play className="w-5 h-5 fill-current" />
            作戦を開始する
          </button>
        ) : roomCode ? (
          isHost ? (
            <div className="flex flex-col gap-1.5">
              {onlineValidationMsg && (
                <div className="text-xs text-amber-300 text-center">{onlineValidationMsg}</div>
              )}
              <button
                type="button"
                disabled={!canStartOnline}
                onClick={onStartGame}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-400 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-cyan-500/20 transition"
              >
                <Play className="w-5 h-5 fill-current" />
                オンライン対戦を開始
              </button>
            </div>
          ) : (
            <div className="text-center text-xs text-cyan-300 py-2 font-semibold">
              ホストがゲームを開始するのを待っています...
            </div>
          )
        ) : null}
      </div>

      {/* ルールモーダル */}
      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full max-h-[85dvh] overflow-y-auto rounded-3xl bg-slate-900 border border-white/15 p-5 sm:p-6 text-xs text-slate-300 leading-relaxed flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white">シティチェイス 基本ルール</h2>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p>
              <strong>1人の「犯人」</strong>と<strong>ヘリ3機を操る「警察」</strong>に分かれて行う、全11ラウンドの非対称・追跡推理ゲームです。
            </p>
            <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-1.5">
              <div className="font-bold text-cyan-300">盤面構成</div>
              <div>・ビル 5×5（25棟）：犯人が潜伏・移動するマス</div>
              <div>・交差点 4×4（16箇所）：警察ヘリが止まり周囲4棟を捜索するマス</div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-1.5">
              <div className="font-bold text-rose-300">犯人の移動と痕跡</div>
              <div>・R1は好きなビル1棟に潜伏し、R2以降は上下左右の未訪問ビルへ1マス移動。</div>
              <div>・通り過ぎたビルには痕跡が残ります：R1は<span className="text-yellow-300 font-bold">黄色</span>、R6は<span className="text-red-400 font-bold">赤色</span>、その他は<span className="text-sky-300 font-bold">青色</span>。</div>
              <div>・移動可能な未訪問ビルが0個になると包囲詰みで警察の勝利。</div>
            </div>
            <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-1.5">
              <div className="font-bold text-emerald-300">警察の捜査と勝利条件</div>
              <div>・各ラウンド、3機のヘリすべてが「隣接交差点へ移動」または「周囲4ビルの1棟を捜索」を実行。</div>
              <div>・捜索で犯人のいるビルを当てれば<strong>即逮捕（警察勝利）</strong>！R11終了まで逃げ切れば<strong>犯人勝利</strong>。</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
