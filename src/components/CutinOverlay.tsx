import React from 'react';

export interface CutinData {
  id: string;
  title: string;
  subtitle: string;
  tone: 'police' | 'culprit' | 'clue' | 'alert' | 'arrest';
}

interface CutinOverlayProps {
  cutin: CutinData | null;
}

export const CutinOverlay: React.FC<CutinOverlayProps> = ({ cutin }) => {
  if (!cutin) return null;

  const toneStyle = (() => {
    switch (cutin.tone) {
      case 'arrest':
        return 'bg-slate-950/90 border-2 animate-patlite text-white';
      case 'culprit':
        return 'bg-rose-950/85 border border-rose-400/60 text-rose-100 shadow-[0_0_50px_rgba(244,63,94,0.45)]';
      case 'clue':
        return 'bg-amber-950/85 border border-amber-400/60 text-amber-100 shadow-[0_0_40px_rgba(250,204,21,0.35)]';
      case 'alert':
        return 'bg-red-950/85 border border-red-400/60 text-red-100 shadow-[0_0_40px_rgba(239,68,68,0.4)]';
      default:
        return 'bg-slate-900/90 border border-cyan-400/50 text-cyan-50 shadow-[0_0_40px_rgba(6,182,212,0.35)]';
    }
  })();

  return (
    <div
      key={cutin.id}
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center px-4"
    >
      <div
        className={`animate-cutin max-w-md w-full rounded-2xl px-6 py-5 text-center backdrop-blur-md ${toneStyle}`}
      >
        <div className="text-xs font-mono uppercase tracking-[0.28em] opacity-80 mb-1">
          {cutin.tone === 'arrest' ? 'SIREN ALERT' : 'CITY CHASE'}
        </div>
        <div className="text-2xl sm:text-3xl font-black tracking-wider">{cutin.title}</div>
        <div className="text-sm mt-1.5 opacity-90">{cutin.subtitle}</div>
      </div>
    </div>
  );
};
