import React from 'react';
import {
  BookOpen,
  BookOpenCheck,
  Gamepad2,
  GraduationCap,
  LogIn,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { AtmosphericAudioPanel } from './AtmosphericAudioPanel';
import { useLearnerAuth } from '../contexts/LearnerAuthContext';

export type ActiveView =
  | 'home'
  | 'abhyasa'
  | 'leaderboard'
  | 'map'
  | 'speak'
  | 'daily'
  | 'game'
  | 'wordbook'
  | 'stars'
  | 'admin-audio';

interface HeaderProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
}

const AVATAR_EMBLEMS = ['🐸', '🪷', '☀️', '🦚', '🐘', '🌙', '⭐', '📚'];

const MOBILE_TABS: {
  id: 'home' | 'abhyasa' | 'leaderboard' | 'wordbook' | 'stars';
  label: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'home', label: 'Arcade', Icon: Gamepad2 },
  { id: 'abhyasa', label: 'अभ्यासः', Icon: BookOpenCheck },
  { id: 'leaderboard', label: 'Ranks', Icon: Trophy },
  { id: 'wordbook', label: 'Words', Icon: BookOpen },
  { id: 'stars', label: 'Study', Icon: GraduationCap },
];

export const Header: React.FC<HeaderProps> = ({ activeView, onNavigate }) => {
  const { firebaseUser, profile, needsOnboarding, needsEmailVerification, openAuthModal } =
    useLearnerAuth();
  const isGamesActive = activeView === 'home' || activeView === 'game';

  return (
    <>
      {/* Translucent Apple HIG Top Navigation Bar (52px mobile, 60px tablet/desktop) */}
      <header className="sticky top-0 z-40 apple-chrome border-b border-slate-900/[0.08] dark:border-white/[0.11] pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[52px] md:h-[60px] flex items-center justify-between gap-2 md:gap-4">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#007AFF] dark:text-[#0A84FF] hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 min-h-[44px] flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#007AFF] rounded-lg cursor-pointer"
          >
            ShabdaFun
          </button>

          {/* Zone 2: Clean single-line text nav links (Tablet & Desktop >= 768px) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-semibold text-slate-600 dark:text-zinc-400"
          >
            <button
              type="button"
              aria-current={isGamesActive ? 'page' : undefined}
              onClick={() => onNavigate('home')}
              className={`min-h-[44px] flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isGamesActive
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              Arcade
            </button>
            <button
              type="button"
              aria-current={activeView === 'abhyasa' ? 'page' : undefined}
              onClick={() => onNavigate('abhyasa')}
              className={`min-h-[44px] flex items-center gap-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'abhyasa'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <span className="font-devanagari font-bold text-[#007AFF] dark:text-[#0A84FF]">
                अभ्यासः
              </span>
            </button>
            <button
              type="button"
              aria-current={activeView === 'leaderboard' ? 'page' : undefined}
              onClick={() => onNavigate('leaderboard')}
              className={`min-h-[44px] flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'leaderboard'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              Ranks
            </button>
            <button
              type="button"
              aria-current={activeView === 'map' ? 'page' : undefined}
              onClick={() => onNavigate('map')}
              className={`hidden lg:flex min-h-[44px] items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'map'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              Map
            </button>
            <button
              type="button"
              aria-current={activeView === 'speak' ? 'page' : undefined}
              onClick={() => onNavigate('speak')}
              className={`hidden lg:flex min-h-[44px] items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'speak'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              Speak
            </button>
            <button
              type="button"
              aria-current={activeView === 'wordbook' ? 'page' : undefined}
              onClick={() => onNavigate('wordbook')}
              className={`min-h-[44px] flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'wordbook'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              Wordbook
            </button>
            <button
              type="button"
              aria-current={activeView === 'stars' ? 'page' : undefined}
              onClick={() => onNavigate('stars')}
              className={`min-h-[44px] flex items-center gap-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'stars'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <span className="font-devanagari">मम अध्ययनम्</span>
            </button>
          </nav>

          {/* Zone 3: Audio/Theme + Learner Account + Daily Quiz */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <AtmosphericAudioPanel />

            {firebaseUser ? (
              <button
                type="button"
                onClick={() =>
                  openAuthModal(needsOnboarding ? 'onboarding' : 'settings')
                }
                aria-label="Learner account settings"
                className="relative inline-flex items-center gap-1.5 min-h-[40px] max-w-[140px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-[#3A3A3C] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="text-sm leading-none shrink-0" aria-hidden="true">
                  {profile
                    ? AVATAR_EMBLEMS[profile.avatarSeed % AVATAR_EMBLEMS.length]
                    : '🐸'}
                </span>
                <span className="truncate hidden sm:inline">
                  {profile?.nickname || 'Profile'}
                </span>
                {!profile && <UserCheck className="w-3.5 h-3.5 sm:hidden" />}
                {(needsOnboarding || needsEmailVerification) && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                  />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-[#3A3A3C] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('daily')}
              className={`min-h-[40px] px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${
                activeView === 'daily'
                  ? 'bg-[#FF9500] dark:bg-[#FF9F0A] text-white shadow-sm'
                  : 'bg-[#007AFF] hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#389BFF] text-white shadow-xs'
              }`}
            >
              Daily
            </button>
          </div>
        </div>
      </header>

      {/* iOS-Style Fixed Bottom Tab Bar for Mobile Phones (< 768px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 apple-chrome border-t border-slate-900/[0.08] dark:border-white/[0.11] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-[58px] px-1">
          {MOBILE_TABS.map(({ id, label, Icon }) => {
            const active = id === 'home' ? isGamesActive : activeView === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[#007AFF] ${
                  active
                    ? 'text-[#007AFF] dark:text-[#0A84FF]'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.4 : 1.9} />
                <span
                  className={`text-[10.5px] leading-none whitespace-nowrap ${
                    id === 'abhyasa' ? 'font-devanagari ' : ''
                  }${active ? 'font-bold' : 'font-medium'}`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
