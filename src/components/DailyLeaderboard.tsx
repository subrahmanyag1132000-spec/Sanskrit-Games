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
      className={`relative bg-gradient-to-b from-amber-50/60 via-white to-orange-50/40 border-2 border-amber-200/90 rounded-[28px] shadow-[0_7px_0_rgba(217,119,6,0.28),0_16px_28px_-10px_rgba(15,23,42,0.09)] ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'} space-y-5`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-1.5 h-2.5 rounded-full bg-white/80 blur-[1.5px]"
      />
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold text-amber-700 tabular-nums">
            Top 5 Scores <span aria-hidden="true">·</span> {displayDate}{' '}
            <span aria-hidden="true">·</span> Edition #{challengeNumber}
          </p>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h3 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              Daily Leaderboard
            </h3>
            <span className="font-devanagari text-sm font-bold text-amber-700">
              दैनिक अग्रणी सूची
            </span>
          </div>
        </div>

        <p className="text-xs font-medium text-slate-500">
          Ranked by score, then fastest finish
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="py-7 px-4 rounded-2xl bg-gradient-to-b from-amber-50/80 to-white border-2 border-amber-100 text-center space-y-3 shadow-inner">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 border-2 border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-sm">
            <Trophy className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="font-display text-base font-extrabold text-slate-900">
              No scores on today’s board yet!
            </p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Finish today’s 5-question Daily Sanskrit Challenge and save your explorer name to claim the #1 spot.
            </p>
          </div>
          {onStartChallenge && (
            <button
              type="button"
              onClick={onStartChallenge}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-b from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 active:translate-y-0.5 text-white text-sm font-bold rounded-2xl shadow-[0_4px_0_#C2410C] transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Take Today’s Challenge
            </button>
          )}
        </div>
      ) : (
        <ol className="divide-y divide-slate-100" aria-label="Top 5 daily scores">
          {entries.slice(0, 5).map((entry, idx) => {
            const rank = idx + 1;
            const isHighlighted = highlightEntryId === entry.id;

            return (
              <li
                key={entry.id}
                className={`py-3.5 px-3 -mx-3 rounded-xl flex items-center justify-between gap-4 transition-colors ${
                  isHighlighted ? 'bg-amber-50/80' : ''
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {/* Rank Indicator */}
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-display text-sm font-extrabold shrink-0 tabular-nums ${
                      rank === 1
                        ? 'bg-amber-100 text-amber-700'
                        : rank === 2
                          ? 'bg-slate-200/80 text-slate-700'
                          : rank === 3
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-slate-100 text-slate-500'
                    }`}
                    aria-label={`Rank ${rank}`}
                  >
                    {rank === 1 ? (
                      <Trophy className="w-4 h-4 text-amber-600" />
                    ) : rank === 2 ? (
                      <Medal className="w-4 h-4 text-slate-600" />
                    ) : rank === 3 ? (
                      <Award className="w-4 h-4 text-orange-700" />
                    ) : (
                      `#${rank}`
                    )}
                  </div>

                  {/* Avatar + Name */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-2xl shrink-0" aria-hidden="true">
                      {entry.avatarEmoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-bold text-slate-900 truncate">
                          {entry.playerName}
                        </span>
                        {isHighlighted && (
                          <span className="text-xs font-semibold text-amber-700 shrink-0">
                            · You
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {formatDuration(entry.timeSeconds)}
                        </span>
                        {entry.streak >= 2 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium">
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
                  <div className="font-display text-lg font-extrabold text-slate-900">
                    {entry.score}/{entry.total}
                  </div>
                  <div className="text-xs font-semibold text-amber-700">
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
