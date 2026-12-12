import type { AbhyasaTopicId } from '../../shared/abhyasaTypes';
import type { GameId, WordCategory } from '../data/sanskritData';
import type { ChitraMatchMode } from '../components/games/ChitraDragMatchGame';
import type { ActiveView } from '../components/Header';

export type ArcadeCategoryId = 'all' | 'vocabulary' | 'memory-script' | 'sandhi-search';

export interface AppRouteState {
  view: ActiveView;
  arcadeCategory?: ArcadeCategoryId;
  gameId?: GameId | null;
  chitraMode?: ChitraMatchMode;
  realmId?: string | null;
  abhyasaSection?: 1 | 2 | 3 | 4 | null;
  abhyasaExerciseId?: AbhyasaTopicId | null;
  wordCategory?: WordCategory | null;
  speakWordId?: string | null;
  dashboardSubTab?: 'study' | 'passport';
  adminTab?: 'audio' | 'abhyasa' | 'learners';
  returnToView?: ActiveView | null;
}

export interface ShabdaHistoryEntry {
  __sf: 'route' | 'exit-sentinel';
  key?: string;
  route?: AppRouteState;
}

export const EXIT_CONFIRM_WINDOW_MS = 2000;

export const HOME_ROUTE: AppRouteState = {
  view: 'home',
};

/**
 * Normalizes a route object so equivalent views always share a deterministic canonical key,
 * preventing duplicate browser history entries.
 */
export function normalizeRoute(input: AppRouteState): AppRouteState {
  switch (input.view) {
    case 'home':
      return { view: 'home' };
    case 'arcade':
      return {
        view: 'arcade',
        arcadeCategory: input.arcadeCategory && input.arcadeCategory !== 'all' ? input.arcadeCategory : 'all',
      };
    case 'game':
      return {
        view: 'game',
        gameId: input.gameId ?? null,
        chitraMode: input.gameId === 'chitra-match' ? (input.chitraMode ?? 'picture-match') : undefined,
        realmId: input.realmId ?? null,
        arcadeCategory: input.arcadeCategory ?? 'all',
        returnToView: input.returnToView ?? (input.realmId ? 'map' : 'arcade'),
      };
    case 'abhyasa':
      return {
        view: 'abhyasa',
        abhyasaSection: input.abhyasaSection ?? null,
        abhyasaExerciseId: input.abhyasaExerciseId ?? null,
      };
    case 'wordbook':
      return {
        view: 'wordbook',
        wordCategory: input.wordCategory ?? null,
      };
    case 'speak':
      return {
        view: 'speak',
        speakWordId: input.speakWordId ?? null,
        returnToView: input.returnToView ?? 'arcade',
      };
    case 'map':
      return { view: 'map' };
    case 'stars':
      return {
        view: 'stars',
        dashboardSubTab: input.dashboardSubTab ?? 'study',
      };
    case 'leaderboard':
      return { view: 'leaderboard' };
    case 'daily':
      return {
        view: 'daily',
        returnToView: input.returnToView ?? 'home',
      };
    case 'admin-audio':
      return {
        view: 'admin-audio',
        adminTab: input.adminTab ?? 'audio',
      };
    default:
      return { view: 'home' };
  }
}

export function getRouteKey(input: AppRouteState): string {
  const r = normalizeRoute(input);
  switch (r.view) {
    case 'home':
      return 'home';
    case 'arcade':
      return r.arcadeCategory && r.arcadeCategory !== 'all'
        ? `arcade/${r.arcadeCategory}`
        : 'arcade';
    case 'game':
      return `game/${r.gameId ?? 'none'}/${r.chitraMode ?? ''}/${r.realmId ?? ''}`;
    case 'abhyasa':
      if (r.abhyasaExerciseId) {
        return `abhyasa/sec-${r.abhyasaSection ?? 0}/ex-${r.abhyasaExerciseId}`;
      }
      if (r.abhyasaSection) {
        return `abhyasa/sec-${r.abhyasaSection}`;
      }
      return 'abhyasa';
    case 'wordbook':
      return r.wordCategory ? `wordbook/${r.wordCategory}` : 'wordbook';
    case 'speak':
      return r.speakWordId ? `speak/${r.speakWordId}` : 'speak';
    case 'stars':
      return `stars/${r.dashboardSubTab ?? 'study'}`;
    case 'admin-audio':
      return `admin/${r.adminTab ?? 'audio'}`;
    default:
      return r.view;
  }
}

/**
 * Resolves the exact parent page in ShabdaFun's navigation hierarchy:
 *   Main Homepage -> Main Category -> Subcategory -> Individual Game / Exercise
 */
export function getParentRoute(input: AppRouteState): AppRouteState | null {
  const r = normalizeRoute(input);
  switch (r.view) {
    case 'home':
      return null;

    case 'game':
      if (r.returnToView === 'map' || r.realmId) {
        return { view: 'map' };
      }
      return {
        view: 'arcade',
        arcadeCategory: r.arcadeCategory ?? 'all',
      };

    case 'arcade':
      if (r.arcadeCategory && r.arcadeCategory !== 'all') {
        return { view: 'arcade', arcadeCategory: 'all' };
      }
      return HOME_ROUTE;

    case 'abhyasa':
      if (r.abhyasaExerciseId) {
        return {
          view: 'abhyasa',
          abhyasaSection: r.abhyasaSection ?? null,
          abhyasaExerciseId: null,
        };
      }
      if (r.abhyasaSection) {
        return {
          view: 'abhyasa',
          abhyasaSection: null,
          abhyasaExerciseId: null,
        };
      }
      return HOME_ROUTE;

    case 'wordbook':
      if (r.wordCategory) {
        return { view: 'wordbook', wordCategory: null };
      }
      return HOME_ROUTE;

    case 'speak':
      if (r.returnToView === 'wordbook') return { view: 'wordbook', wordCategory: null };
      if (r.returnToView === 'map') return { view: 'map' };
      if (r.returnToView === 'stars') return { view: 'stars', dashboardSubTab: 'passport' };
      return { view: 'arcade', arcadeCategory: 'all' };

    case 'daily':
      if (r.returnToView === 'arcade') return { view: 'arcade', arcadeCategory: 'all' };
      return HOME_ROUTE;

    case 'map':
    case 'stars':
    case 'leaderboard':
    case 'admin-audio':
      return HOME_ROUTE;

    default:
      return HOME_ROUTE;
  }
}

/**
 * Builds the intermediate parent chain between the current route and a deeply nested target
 * (for example, jumping from Home directly into Section 3 Topic 3.4 pushes Section 3 first),
 * so pressing Device/Browser Back walks cleanly up the hierarchy instead of skipping parents.
 */
export function buildIntermediateChain(
  current: AppRouteState,
  target: AppRouteState,
): AppRouteState[] {
  const normCurrent = normalizeRoute(current);
  const normTarget = normalizeRoute(target);
  if (getRouteKey(normCurrent) === getRouteKey(normTarget)) {
    return [];
  }

  const chain: AppRouteState[] = [];
  let cursor: AppRouteState | null = normTarget;
  const visited = new Set<string>();

  while (cursor && !visited.has(getRouteKey(cursor))) {
    const key = getRouteKey(cursor);
    visited.add(key);
    if (key === getRouteKey(normCurrent)) {
      break;
    }
    chain.unshift(cursor);
    const parent = getParentRoute(cursor);
    if (!parent || getRouteKey(parent) === 'home') {
      break;
    }
    cursor = parent;
  }

  return chain;
}

export function buildHashUrl(input: AppRouteState): string {
  const r = normalizeRoute(input);
  switch (r.view) {
    case 'home':
      return '#/';
    case 'arcade':
      return r.arcadeCategory && r.arcadeCategory !== 'all'
        ? `#/arcade/${encodeURIComponent(r.arcadeCategory)}`
        : '#/arcade';
    case 'game':
      return `#/arcade/game/${encodeURIComponent(r.gameId ?? '')}`;
    case 'abhyasa':
      if (r.abhyasaExerciseId) {
        const secPart = r.abhyasaSection ? `section-${r.abhyasaSection}/` : '';
        return `#/abhyasa/${secPart}${encodeURIComponent(r.abhyasaExerciseId)}`;
      }
      if (r.abhyasaSection) {
        return `#/abhyasa/section-${r.abhyasaSection}`;
      }
      return '#/abhyasa';
    case 'wordbook':
      return r.wordCategory
        ? `#/words/${encodeURIComponent(r.wordCategory)}`
        : '#/words';
    case 'speak':
      return r.speakWordId
        ? `#/speak/${encodeURIComponent(r.speakWordId)}`
        : '#/speak';
    case 'map':
      return '#/map';
    case 'stars':
      return r.dashboardSubTab === 'passport' ? '#/study/passport' : '#/study';
    case 'leaderboard':
      return '#/ranks';
    case 'daily':
      return '#/daily';
    case 'admin-audio':
      return '#/admin';
    default:
      return '#/';
  }
}

export function parseRouteFromHash(hash: string): AppRouteState {
  const cleaned = (hash || '').replace(/^#\/?/, '').trim();
  if (!cleaned) return HOME_ROUTE;

  const parts = cleaned.split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });

  const [root, second, third] = parts;

  if (root === 'arcade') {
    if (second === 'game' && third) {
      return normalizeRoute({ view: 'game', gameId: third as GameId, returnToView: 'arcade' });
    }
    if (second === 'vocabulary' || second === 'memory-script' || second === 'sandhi-search') {
      return normalizeRoute({ view: 'arcade', arcadeCategory: second });
    }
    return normalizeRoute({ view: 'arcade', arcadeCategory: 'all' });
  }

  if (root === 'abhyasa') {
    if (second && second.startsWith('section-')) {
      const secNum = Number(second.replace('section-', ''));
      const validSec = secNum >= 1 && secNum <= 4 ? (secNum as 1 | 2 | 3 | 4) : null;
      return normalizeRoute({
        view: 'abhyasa',
        abhyasaSection: validSec,
        abhyasaExerciseId: (third as AbhyasaTopicId) || null,
      });
    }
    if (second) {
      return normalizeRoute({
        view: 'abhyasa',
        abhyasaExerciseId: second as AbhyasaTopicId,
      });
    }
    return normalizeRoute({ view: 'abhyasa' });
  }

  if (root === 'words') {
    return normalizeRoute({
      view: 'wordbook',
      wordCategory: (second as WordCategory) || null,
    });
  }

  if (root === 'speak') {
    return normalizeRoute({
      view: 'speak',
      speakWordId: second || null,
      returnToView: 'arcade',
    });
  }

  if (root === 'map') return { view: 'map' };
  if (root === 'study') {
    return normalizeRoute({
      view: 'stars',
      dashboardSubTab: second === 'passport' ? 'passport' : 'study',
    });
  }
  if (root === 'ranks') return { view: 'leaderboard' };
  if (root === 'daily') return { view: 'daily' };
  const rootLower = root.toLowerCase();
  if (
    rootLower === 'admin' ||
    rootLower === 'developer' ||
    rootLower === 'dev' ||
    rootLower === 'admin-audio' ||
    rootLower === 'settings' ||
    rootLower === 'audio-settings' ||
    rootLower === 'controls' ||
    rootLower === 'audio-controls' ||
    rootLower === 'appearance'
  ) {
    return { view: 'admin-audio' };
  }

  return HOME_ROUTE;
}

/**
 * Pure state machine for the Homepage two-press exit confirmation logic.
 * Enables deterministic unit testing without depending on real browser timers.
 */
export interface ExitPressResult {
  shouldAllowExit: boolean;
  showPrompt: boolean;
  armedUntilMs: number | null;
}

export function evaluateHomepageBackPress(
  nowMs: number,
  armedUntilMs: number | null,
  windowMs = EXIT_CONFIRM_WINDOW_MS,
): ExitPressResult {
  if (armedUntilMs !== null && nowMs <= armedUntilMs) {
    return {
      shouldAllowExit: true,
      showPrompt: false,
      armedUntilMs: null,
    };
  }
  return {
    shouldAllowExit: false,
    showPrompt: true,
    armedUntilMs: nowMs + windowMs,
  };
}

export type RouteTransitionMode = 'enter-game' | 'exit-game' | 'default';

/**
 * Returns true when a route represents an active interactive play/game screen.
 */
export function isGameLikeRoute(input: AppRouteState): boolean {
  const r = normalizeRoute(input);
  if (r.view === 'game' || r.view === 'daily' || r.view === 'speak') {
    return true;
  }
  if (r.view === 'abhyasa' && Boolean(r.abhyasaExerciseId)) {
    return true;
  }
  return false;
}

/**
 * Classifies the visual transition direction between two routes so both in-app
 * navigation and browser/Android Back button presses trigger matching
 * zoom-out (entering games) and zoom-in (returning from games) transitions.
 */
export function classifyNavigationTransition(
  from: AppRouteState,
  to: AppRouteState,
): RouteTransitionMode {
  const normFrom = normalizeRoute(from);
  const normTo = normalizeRoute(to);
  if (getRouteKey(normFrom) === getRouteKey(normTo)) {
    return 'default';
  }

  const fromIsGame = isGameLikeRoute(normFrom);
  const toIsGame = isGameLikeRoute(normTo);

  if (toIsGame) {
    return 'enter-game';
  }
  if (fromIsGame && !toIsGame) {
    return 'exit-game';
  }
  if (normFrom.view === 'home' && normTo.view === 'arcade') {
    return 'enter-game';
  }
  if (normFrom.view === 'arcade' && normTo.view === 'home') {
    return 'exit-game';
  }

  return 'default';
}

/**
 * Stable animation stage key so entering/exiting games or exercises runs the
 * cinematic transition without re-animating lightweight filter tab changes.
 */
export function getTransitionStageKey(input: AppRouteState): string {
  const r = normalizeRoute(input);
  if (r.view === 'game') {
    return `game:${r.gameId ?? 'none'}`;
  }
  if (r.view === 'abhyasa' && r.abhyasaExerciseId) {
    return `abhyasa-play:${r.abhyasaExerciseId}`;
  }
  return r.view;
}

