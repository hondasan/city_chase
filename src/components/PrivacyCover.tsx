import React from 'react';
import { EyeOff, Shield, UserX } from 'lucide-react';
import { PlayerRole } from '../types/game';

interface PrivacyCoverProps {
  nextRole: PlayerRole;
  round: number;
  subtitle: string;
  onUnlock: () => void;
}

export const PrivacyCover: React.FC<PrivacyCoverProps> = ({
  nextRole,
  round,
  subtitle,
  onUnlock,
}) => {
  const isCulprit = nextRole === 'culprit';
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060A14]/98 backdrop-blur-xl px-6 text-center select-none">
      <div
        className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-5 border ${
          isCulprit
            ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
            : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300'
        }`}
      >
        {isCulprit ? <UserX className="w-8 h-8" /> : <Shield className="w-8 h-8" />}
      </div>

      <div className="text-xs font-mono tracking-[0.25em] text-slate-400 uppercase mb-2">
        ROUND {round} / 11 — OFFLINE PASS &amp; PLAY
      </div>

      <h2 className="text-2xl sm:text-3xl font-extrabold text-white mb-2">
        {isCulprit ? '犯人に端末を渡してください' : '警察に端末を渡してください'}
      </h2>

      <p className="text-sm text-slate-300 max-w-sm mb-8 leading-relaxed">{subtitle}</p>

      <button
        type="button"
        onClick={onUnlock}
        className={`inline-flex items-center gap-2.5 px-7 py-4 rounded-2xl font-bold text-base shadow-lg active:scale-95 transition ${
          isCulprit
            ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-rose-500/25'
            : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-cyan-500/25'
        }`}
      >
        <EyeOff className="w-5 h-5" />
        本人が確認したらタップして開始
      </button>
    </div>
  );
};
