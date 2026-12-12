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
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060A14] px-6 text-center select-none">
      <div
        className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-5 border-2 ${
          isCulprit
            ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
            : 'bg-cyan-500/15 border-cyan-400/50 text-cyan-300'
        }`}
      >
        {isCulprit ? <UserX className="w-8 h-8" /> : <Shield className="w-8 h-8" />}
      </div>

      <div className="text-xs font-bold tracking-widest text-slate-400 mb-2">
        第{round}ラウンド（全11）— 1台で交互に対戦
      </div>

      <h2 className="text-2xl sm:text-3xl font-black text-white mb-2">
        {isCulprit ? '犯人に端末を渡してください' : '警察に端末を渡してください'}
      </h2>

      <p className="text-sm text-slate-300 max-w-sm mb-8 leading-relaxed">{subtitle}</p>

      <button
        type="button"
        onClick={onUnlock}
        className={`btn-console inline-flex items-center gap-2.5 px-7 py-4 rounded-2xl font-black text-base ${
          isCulprit
            ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white'
            : 'bg-gradient-to-b from-cyan-400 to-cyan-600 text-slate-950'
        }`}
      >
        <EyeOff className="w-5 h-5" />
        本人が確認したらタップして開始
      </button>
    </div>
  );
};
