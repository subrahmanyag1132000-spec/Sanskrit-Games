import React from 'react';
import { ArrowLeft, Lock, Sparkles } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { PRONUNCIATION_STUDIO_COMING_SOON_IMAGE } from '../utils/featureFlags';

interface PronunciationStudioComingSoonProps {
  variant: 'tile' | 'page';
  practicedCount?: number;
  onBack?: () => void;
}

export const PronunciationStudioComingSoon: React.FC<PronunciationStudioComingSoonProps> = ({
  variant,
  practicedCount = 0,
  onBack,
}) => {
  if (variant === 'tile') {
    return (
      <div
        role="group"
        aria-label="Pronunciation Studio — Coming Soon"
        aria-disabled="true"
        className="relative overflow-hidden text-left rounded-[18px] sm:rounded-[22px] border-2 border-dashed border-violet-300/90 dark:border-violet-500/45 bg-gradient-to-br from-[#F5F3FF] via-[#FFF7FB] to-[#EFF6FF] dark:from-[#1F1A36] dark:via-[#231B2E] dark:to-[#162038] p-3 sm:p-4 flex items-center gap-3 sm:gap-3.5 select-none shadow-[0_6px_18px_-12px_rgba(109,40,217,0.22)]"
      >
        <div className="relative w-20 sm:w-24 aspect-[4/3] rounded-2xl overflow-hidden shrink-0 border border-violet-200/80 dark:border-violet-400/30 bg-sky-50 dark:bg-slate-800 shadow-xs">
          <SafeImage
            src={PRONUNCIATION_STUDIO_COMING_SOON_IMAGE}
            alt="Friendly child smiling and speaking into a studio microphone"
            fallbackTitle="वाक्-अभ्यासः"
            fallbackAccent="#7C3AED"
            className="w-full h-full object-cover object-center block opacity-95"
          />
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-white/92 dark:bg-slate-900/90 text-violet-700 dark:text-violet-300 shadow-sm flex items-center justify-center"
          >
            <Lock className="w-3.5 h-3.5" />
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gradient-to-r from-[#7C3AED] to-[#DB2777] text-white text-[10px] font-extrabold tracking-wide shadow-xs whitespace-nowrap">
              <Lock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              COMING SOON
            </span>
          </div>

          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold leading-relaxed text-slate-900 dark:text-white truncate">
              <span lang="sa" className="sf-sanskrit-title-sm">वाक्-अभ्यासः</span>
            </h3>
            <p className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 leading-snug">
              Pronunciation Studio
              {practicedCount > 0 ? ` · ${practicedCount} saved` : ''}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
              Voice practice is being improved and will reopen soon.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Pronunciation Studio Coming Soon"
      className="max-w-xl mx-auto my-4 sm:my-8 rounded-[26px] border-2 border-violet-200/90 dark:border-violet-500/35 bg-gradient-to-br from-[#F5F3FF] via-white to-[#EFF6FF] dark:from-[#1D1833] dark:via-[#171E30] dark:to-[#132238] p-5 sm:p-7 text-center shadow-[0_14px_34px_-16px_rgba(109,40,217,0.28)] space-y-4"
    >
      <div className="relative mx-auto w-full max-w-[300px] aspect-[4/3] rounded-[22px] overflow-hidden border-2 border-white dark:border-violet-400/25 shadow-md bg-sky-50 dark:bg-slate-800">
        <SafeImage
          src={PRONUNCIATION_STUDIO_COMING_SOON_IMAGE}
          alt="Friendly child smiling and speaking into a studio microphone"
          fallbackTitle="वाक्-अभ्यासः"
          fallbackAccent="#7C3AED"
          className="w-full h-full object-cover object-center block"
        />
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-xl bg-white/95 dark:bg-slate-900/90 text-violet-700 dark:text-violet-300 shadow flex items-center justify-center"
        >
          <Lock className="w-4 h-4" />
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#DB2777] text-white text-xs font-extrabold tracking-wide shadow-sm">
          <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          COMING SOON
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold leading-relaxed pt-1">
          <span lang="sa" className="sf-sanskrit-title">वाक्-अभ्यासः</span>
        </h1>
        <p className="text-sm font-bold text-violet-700 dark:text-violet-300">
          Pronunciation Studio
        </p>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
          We are making voice practice even better for you! Your previous recordings and progress are safely saved, and this feature will be back soon.
        </p>
      </div>

      {onBack && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onBack}
            className="arcade-press inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#1E3A8A] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            Go Back
          </button>
        </div>
      )}
    </section>
  );
};
