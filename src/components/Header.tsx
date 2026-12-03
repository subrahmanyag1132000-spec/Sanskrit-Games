import React from 'react';
import { BookOpen, BookOpenCheck, Gamepad2, Mic, Trophy } from 'lucide-react';
import { AtmosphericAudioPanel } from './AtmosphericAudioPanel';

export type ActiveView =
  | 'home'
  | 'abhyasa'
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

const MOBILE_TABS: {
  id: 'home' | 'abhyasa' | 'speak' | 'wordbook' | 'stars';
  label: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'home', label: 'Arcade', Icon: Gamepad2 },
  { id: 'abhyasa', label: 'अभ्यासः', Icon: BookOpenCheck },
  { id: 'speak', label: 'Speak', Icon: Mic },
  { id: 'wordbook', label: 'Words', Icon: BookOpen },
  { id: 'stars', label: 'Stats', Icon: Trophy },
];

export const Header: React.FC<HeaderProps> = ({ activeView, onNavigate }) => {
  const isGamesActive = activeView === 'home' || activeView === 'game';

  return (
    <>
      {/* Translucent Apple HIG Top Navigation Bar (52px mobile, 60px tablet/desktop) */}
      <header className="sticky top-0 z-40 apple-chrome border-b border-slate-900/[0.08] dark:border-white/[0.11] pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[52px] md:h-[60px] flex items-center justify-between gap-3 md:gap-6">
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
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-semibold text-slate-600 dark:text-zinc-400"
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
              className={`min-h-[44px] flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'abhyasa'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <span>Abhyāsa</span>
              <span className="font-devanagari text-xs font-bold text-[#007AFF] dark:text-[#0A84FF]">
                अभ्यासः
              </span>
            </button>
            <button
              type="button"
              aria-current={activeView === 'map' ? 'page' : undefined}
              onClick={() => onNavigate('map')}
              className={`min-h-[44px] flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`min-h-[44px] flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`min-h-[44px] flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'stars'
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-slate-900 dark:text-[#F5F5F7]'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              Dashboard
            </button>
          </nav>

          {/* Zone 3: Sound & Appearance Control + Primary Daily Quiz CTA */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <AtmosphericAudioPanel />
            <button
              type="button"
              onClick={() => onNavigate('daily')}
              className={`min-h-[40px] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${
                activeView === 'daily'
                  ? 'bg-[#FF9500] dark:bg-[#FF9F0A] text-white shadow-sm'
                  : 'bg-[#007AFF] hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#389BFF] text-white shadow-xs'
              }`}
            >
              Daily Quiz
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
