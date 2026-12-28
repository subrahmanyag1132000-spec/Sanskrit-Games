import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Award, Download, Printer, X, CheckCircle2 } from 'lucide-react';
import type { LearningLevel, PlayerProgress } from '../utils/progress';
import { MandukaFrog } from './MandukaFrog';
import { MODAL_OVERLAY_VARIANTS, MODAL_PANEL_VARIANTS } from '../utils/motionTokens';

interface CertificateModalProps {
  level: LearningLevel | null;
  studentName: string;
  progress: PlayerProgress;
  onClose: () => void;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  level,
  studentName,
  progress,
  onClose,
}) => {
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (!level) return;
    setDownloaded(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [level, onClose]);

  const displayName = studentName.trim() || 'Young Sanskrit Scholar';
  const issuedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const handleDownloadPng = () => {
    if (!level) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1400;
    canvas.height = 980;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm parchment background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 1400, 980);
    bgGrad.addColorStop(0, '#FFFDF7');
    bgGrad.addColorStop(0.5, '#FFFBEB');
    bgGrad.addColorStop(1, '#F0FDF4');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1400, 980);

    // Outer & inner ornate borders
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 14;
    ctx.strokeRect(36, 36, 1328, 908);

    ctx.strokeStyle = level.sealColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(58, 58, 1284, 864);

    // Corner golden accents
    const corners = [
      [76, 76],
      [1324, 76],
      [76, 904],
      [1324, 904],
    ];
    ctx.fillStyle = '#F59E0B';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';

    // Top Sanskrit Crest
    ctx.fillStyle = '#B45309';
    ctx.font = 'bold 34px "Noto Sans Devanagari", sans-serif';
    ctx.fillText('प्रशस्ति-पत्रम्  ·  SHABDAFUN SANSKRIT ARCADE', 700, 152);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 56px system-ui, -apple-system, sans-serif';
    ctx.fillText('Certificate of Sanskrit Achievement', 700, 232);

    // Decorative divider line
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(410, 264);
    ctx.lineTo(990, 264);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '600 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('This official honour is proudly awarded to', 700, 332);

    // Student Name
    ctx.fillStyle = '#0369A1';
    ctx.font = '800 66px system-ui, -apple-system, sans-serif';
    ctx.fillText(displayName, 700, 424);

    // Underline under name
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(320, 448);
    ctx.lineTo(1080, 448);
    ctx.stroke();

    // Achievement statement
    ctx.fillStyle = '#334155';
    ctx.font = '600 27px system-ui, -apple-system, sans-serif';
    ctx.fillText('for successfully completing Learning Level ' + level.level + ' with dedication and accuracy:', 700, 514);

    // Level Emblem Banner
    ctx.fillStyle = level.sealColor;
    ctx.font = '800 48px "Noto Sans Devanagari", system-ui, sans-serif';
    ctx.fillText(`${level.sanskritTitle}  ·  ${level.englishTitle}`, 700, 594);

    ctx.fillStyle = '#475569';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(level.description, 700, 646);

    // Real stats row
    const statsText = `${progress.stars} Stars Earned   •   ${progress.learnedWordIds.length} Words Learned   •   ${progress.practicedPronunciationIds.length} Words Spoken Clearly`;
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(statsText, 700, 720);

    // Official Seal Circle
    ctx.fillStyle = level.sealColor;
    ctx.beginPath();
    ctx.arc(700, 822, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "Noto Sans Devanagari", sans-serif';
    ctx.fillText('उत्तमम्!', 700, 818);
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(`LVL ${level.level}`, 700, 844);

    // Footer signatures
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(`Awarded on ${issuedDate}`, 120, 845);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F766E';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('Manduka · Learning Companion', 1280, 845);

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `ShabdaFun-Level-${level.level}-Certificate.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setDownloaded(true);
  };

  return (
    <AnimatePresence>
      {level && (
        <motion.div
          variants={MODAL_OVERLAY_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[6px] flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            variants={MODAL_PANEL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="glass-modal w-full max-w-3xl rounded-[28px] p-4 sm:p-6 space-y-5 my-auto"
          >
            {/* Modal Toolbar */}
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-sm font-extrabold text-amber-800 dark:text-amber-300">
                <Award className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                Official Level {level.level} Certificate
              </div>
              <button
                type="button"
                onClick={onClose}
                className="glass-control arcade-press w-9 h-9 rounded-xl text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                aria-label="Close certificate"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Ornate Printable Certificate Frame */}
            <div
              id="sanskrit-certificate-canvas"
              className="relative rounded-[22px] border-[6px] border-amber-400 bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/60 p-6 sm:p-9 text-center shadow-inner overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-2.5 rounded-[16px] border-2 border-amber-500/40"
              />

              <div className="relative space-y-4">
                <div className="text-xs sm:text-sm font-extrabold tracking-widest text-amber-700 uppercase leading-relaxed">
                  <span lang="sa" className="sf-sanskrit-title-sm text-base tracking-normal normal-case mr-2">प्रशस्ति-पत्रम्</span>
                  <span aria-hidden="true">·</span> ShabdaFun Sanskrit Learning Arcade
                </div>

                <h2 className="text-2xl sm:text-4xl font-extrabold leading-relaxed">
                  <span lang="sa" className="sf-sanskrit-title">संस्कृतसाफल्यप्रशस्तिपत्रम्</span>
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-slate-500">
                  Certificate of Sanskrit Achievement
                </p>

                <p className="text-sm text-slate-600 font-medium">
                  This certificate is proudly presented to
                </p>

                <div className="font-display text-3xl sm:text-5xl font-extrabold text-sky-700 py-1 border-b-2 border-amber-200 max-w-lg mx-auto">
                  {displayName}
                </div>

                <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                  for outstanding progress in spoken Sanskrit, grammar (एकवचनम् & बहुवचनम्), and completing:
                </p>

                <div className="py-2">
                  <div className="text-3xl mb-1" aria-hidden="true">
                    {level.emoji}
                  </div>
                  <div className="font-devanagari text-2xl sm:text-3xl font-extrabold text-slate-900">
                    {level.sanskritTitle}{' '}
                    <span className="font-display text-xl sm:text-2xl text-amber-700">
                      · {level.englishTitle}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-500 mt-1">
                    Learning Level {level.level} of 6
                  </div>
                </div>

                {/* Verified Achievement Metrics */}
                <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm font-bold text-slate-700 pt-2 tabular-nums">
                  <span>{progress.stars} Stars Earned</span>
                  <span aria-hidden="true">·</span>
                  <span>{progress.learnedWordIds.length} Words Learned</span>
                  <span aria-hidden="true">·</span>
                  <span>{progress.practicedPronunciationIds.length} Spoken Words</span>
                </div>

                {/* Official Manduka Seal & Date */}
                <div className="pt-4 mt-4 border-t border-amber-200/70 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-bold text-slate-600">
                  <div>Awarded on {issuedDate}</div>
                  <div className="flex items-center gap-2.5">
                    <MandukaFrog pose="happy" className="w-12 h-10" />
                    <div className="text-left">
                      <div className="font-devanagari text-sm font-extrabold text-emerald-700">
                        उत्तमम्! Official Seal
                      </div>
                      <div className="text-[11px] text-slate-500">Manduka · ShabdaFun</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons: Download PNG + Print */}
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold rounded-xl cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Certificate
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-b from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-sm font-extrabold rounded-xl shadow-[0_4px_0_#C2410C] cursor-pointer"
              >
                {downloaded ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Downloaded PNG!
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Download PNG
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
