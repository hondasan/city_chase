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

  const { containerClass, tagLabel, accentClass } = (() => {
    switch (cutin.tone) {
      case 'arrest':
        return {
          containerClass: 'bg-[#090D1A] border-2 animate-patlite text-white',
          tagLabel: '緊急速報',
          accentClass: 'bg-rose-500 text-white',
        };
      case 'culprit':
        return {
          containerClass:
            'bg-[#1B0B14] border-2 border-rose-400/75 text-rose-50 shadow-[0_10px_34px_rgba(244,63,94,0.45)]',
          tagLabel: '追跡状況',
          accentClass: 'bg-rose-500 text-white',
        };
      case 'clue':
        return {
          containerClass:
            'bg-[#1B1406] border-2 border-amber-400/75 text-amber-50 shadow-[0_10px_34px_rgba(245,158,11,0.4)]',
          tagLabel: '鑑識報告',
          accentClass: 'bg-amber-400 text-slate-950',
        };
      case 'alert':
        return {
          containerClass:
            'bg-[#1D0B0D] border-2 border-red-400/75 text-red-50 shadow-[0_10px_34px_rgba(239,68,68,0.4)]',
          tagLabel: '重要情報',
          accentClass: 'bg-red-500 text-white',
        };
      default:
        return {
          containerClass:
            'bg-[#081326] border-2 border-cyan-400/70 text-cyan-50 shadow-[0_10px_34px_rgba(6,182,212,0.38)]',
          tagLabel: '捜査本部',
          accentClass: 'bg-cyan-400 text-slate-950',
        };
    }
  })();

  return (
    <div
      key={cutin.id}
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center px-4"
    >
      <div
        className={`animate-cutin relative overflow-hidden max-w-md w-full rounded-2xl px-6 py-5 text-center ${containerClass}`}
      >
        {/* 刑事ドラマ風の斜めアクセントライン（軽量SVG/CSS） */}
        <div
          className="pointer-events-none absolute -left-8 top-0 h-full w-14 opacity-20 -skew-x-12 bg-white"
          aria-hidden="true"
        />
        <div className="mb-2">
          <span className={`inline-block px-3 py-0.5 rounded-full text-[11px] font-black tracking-widest shadow-sm ${accentClass}`}>
            {tagLabel}
          </span>
        </div>
        <div className="text-2xl sm:text-3xl font-black tracking-wider">{cutin.title}</div>
        <div className="text-sm mt-1.5 opacity-95 font-semibold">{cutin.subtitle}</div>
      </div>
    </div>
  );
};
