import React from 'react';
import { Award, Clock, Flame, Medal, Play, Trophy } from 'lucide-react';
import type { DailyLeaderboardEntry } from '../utils/dailyLeaderboard';

interface DailyLeaderboardProps {
  entries: DailyLeaderboardEntry[];
  displayDate: string;
  challengeNumber: number;
  highlightEntryId?: string | null;
  onStartChallenge?: () => void;
  compact?: boolean;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(1, Math.round(seconds));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}m ${rem}s`;
}

export const DailyLeaderboard: React.FC<DailyLeaderboardProps> = ({
  entries,
  displayDate,
  challengeNumber,
  highlightEntryId = null,
  onStartChallenge,
  compact = false,
}) => {
  return (
    <section
      aria-label="Daily Leaderboard Top 5"
      className={`relative bg-gradient-to-b from-amber-50/60 via-white to-orange-50/40 dark:from-[#262015] dark:via-[#1C1C1E] dark:to-[#211A13] border-2 border-amber-200/90 dark:border-amber-500/35 rounded-[20px] sm:rounded-[24px] shadow-[0_5px_0_rgba(217,119,6,0.28),0_12px_22px_-10px_rgba(15,23,42,0.09)] ${compact ? 'p-3.5 sm:p-4 lg:p-5' : 'p-4 sm:p-5'} space-y-3`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-1.5 h-2 rounded-full bg-white/80 dark:bg-white/10 blur-[1.5px]"
      />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1">
        <div className="space-y-0.5">
          <p className="text-[11px] sm:text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums">
            Top 5 <span aria-hidden="true">·</span> {displayDate}{' '}
            <span aria-hidden="true">·</span> #{challengeNumber}
          </p>
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="font-display text-base sm:text-xl font-extrabold text-slate-900 dark:text-white">
              Daily Leaderboard
            </h3>
            <span className="font-devanagari text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-300">
              दैनिक अग्रणी सूची
            </span>
          </div>
        </div>

        <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
          Ranked by score &amp; speed
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="py-4 px-3.5 rounded-2xl bg-gradient-to-b from-amber-50/80 to-white dark:from-amber-950/30 dark:to-[#18181B] border-2 border-amber-100 dark:border-amber-500/20 text-center space-y-2 shadow-inner">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 dark:from-amber-900/60 dark:to-orange-900/60 border-2 border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-300 flex items-center justify-center mx-auto shadow-xs">
            <Trophy className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <p className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              No scores on today’s board yet!
            </p>
            <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
              Finish today’s 5-question quiz to claim the #1 spot.
            </p>
          </div>
          {onStartChallenge && (
            <button
              type="button"
              onClick={onStartChallenge}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-gradient-to-b from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 active:translate-y-0.5 text-white text-xs sm:text-sm font-bold rounded-xl sm:rounded-2xl shadow-[0_3px_0_#C2410C] transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Take Today’s Challenge
            </button>
          )}
        </div>
      ) : (
        <ol className="divide-y divide-slate-100 dark:divide-white/10" aria-label="Top 5 daily scores">
          {entries.slice(0, 5).map((entry, idx) => {
            const rank = idx + 1;
            const isHighlighted = highlightEntryId === entry.id;

            return (
              <li
                key={entry.id}
                className={`py-2 px-2.5 -mx-2.5 rounded-xl flex items-center justify-between gap-2.5 transition-colors ${
                  isHighlighted ? 'bg-amber-50/80 dark:bg-amber-500/15' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  {/* Rank Indicator */}
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-display text-xs sm:text-sm font-extrabold shrink-0 tabular-nums ${
                      rank === 1
                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : rank === 2
                          ? 'bg-slate-200/80 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200'
                          : rank === 3
                            ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300'
                            : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                    }`}
                    aria-label={`Rank ${rank}`}
                  >
                    {rank === 1 ? (
                      <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                    ) : rank === 2 ? (
                      <Medal className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                    ) : rank === 3 ? (
                      <Award className="w-4 h-4 text-orange-700 dark:text-orange-300" />
                    ) : (
                      `#${rank}`
                    )}
                  </div>

                  {/* Avatar + Name */}
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl shrink-0" aria-hidden="true">
                      {entry.avatarEmoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                          {entry.playerName}
                        </span>
                        {isHighlighted && (
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                            · You
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
                          {formatDuration(entry.timeSeconds)}
                        </span>
                        {entry.streak >= 2 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-300 font-medium">
                              <Flame className="w-3 h-3 text-amber-500" />
                              {entry.streak}d streak
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Score & Stars */}
                <div className="text-right shrink-0 tabular-nums">
                  <div className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    {entry.score}/{entry.total}
                  </div>
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    +{entry.bonusStars} ⭐
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};
