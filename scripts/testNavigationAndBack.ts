import assert from 'node:assert/strict';
import {
  buildHashUrl,
  buildIntermediateChain,
  classifyNavigationTransition,
  evaluateHomepageBackPress,
  EXIT_CONFIRM_WINDOW_MS,
  getParentRoute,
  getRouteKey,
  getTransitionStageKey,
  HOME_ROUTE,
  normalizeRoute,
  parseRouteFromHash,
  resolveDeviceBackAction,
  resolveSlideDirection,
  type AppRouteState,
  type ShabdaHistoryEntry,
} from '../src/utils/navigationHistory';

/**
 * Minimal browser History + PopState simulator matching App.tsx's exact
 * sentinel + route stack + two-press Homepage exit logic.
 */
class SimulatedShabdaBrowser {
  stack: { state: ShabdaHistoryEntry; url: string }[] = [];
  index = -1;
  currentRoute: AppRouteState = HOME_ROUTE;
  exitArmedUntilMs: number | null = null;
  toastVisible = false;
  exitedApp = false;

  constructor(initialHash = '#/') {
    const parsed = parseRouteFromHash(initialHash);
    // Sentinel + Home
    this.replaceState({ __sf: 'exit-sentinel' }, '#/');
    this.pushState({ __sf: 'route', key: 'home', route: HOME_ROUTE }, '#/');
    if (getRouteKey(parsed) !== 'home') {
      const chain = buildIntermediateChain(HOME_ROUTE, parsed);
      for (const step of chain) {
        this.pushState(
          { __sf: 'route', key: getRouteKey(step), route: step },
          buildHashUrl(step),
        );
      }
      this.currentRoute = parsed;
    } else {
      this.currentRoute = HOME_ROUTE;
    }
  }

  private pushState(state: ShabdaHistoryEntry, url: string) {
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push({ state, url });
    this.index = this.stack.length - 1;
  }

  private replaceState(state: ShabdaHistoryEntry, url: string) {
    if (this.index < 0) {
      this.stack = [{ state, url }];
      this.index = 0;
    } else {
      this.stack[this.index] = { state, url };
    }
  }

  navigateTo(next: AppRouteState, opts?: { replace?: boolean }) {
    const normalized = normalizeRoute(next);
    if (getRouteKey(this.currentRoute) === getRouteKey(normalized)) {
      return;
    }
    this.exitArmedUntilMs = null;
    this.toastVisible = false;

    if (opts?.replace) {
      this.replaceState(
        { __sf: 'route', key: getRouteKey(normalized), route: normalized },
        buildHashUrl(normalized),
      );
    } else {
      const chain = buildIntermediateChain(this.currentRoute, normalized);
      for (const step of chain) {
        this.pushState(
          { __sf: 'route', key: getRouteKey(step), route: step },
          buildHashUrl(step),
        );
      }
    }
    this.currentRoute = normalized;
  }

  pressBack(nowMs: number) {
    if (this.index <= 0) {
      this.exitedApp = true;
      return;
    }
    this.index -= 1;
    const state = this.stack[this.index]?.state;

    if (state && state.__sf === 'route' && state.route) {
      this.exitArmedUntilMs = null;
      this.toastVisible = false;
      this.currentRoute = normalizeRoute(state.route);
      return;
    }

    if (this.currentRoute.view === 'home') {
      const decision = evaluateHomepageBackPress(
        nowMs,
        this.exitArmedUntilMs,
        EXIT_CONFIRM_WINDOW_MS,
      );
      if (decision.shouldAllowExit) {
        this.exitArmedUntilMs = null;
        this.toastVisible = false;
        this.exitedApp = true;
        return;
      }
      this.exitArmedUntilMs = decision.armedUntilMs;
      this.toastVisible = decision.showPrompt;
      this.pushState({ __sf: 'route', key: 'home', route: HOME_ROUTE }, '#/');
      return;
    }

    const parent = getParentRoute(this.currentRoute) ?? HOME_ROUTE;
    this.pushState(
      { __sf: 'route', key: getRouteKey(parent), route: parent },
      buildHashUrl(parent),
    );
    this.currentRoute = parent;
  }
}

let passed = 0;

function runTest(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

// 1. Open game from Arcade -> Back returns to Arcade -> Back returns to Home
runTest('Scenario 1: Game opened from Arcade returns to Arcade, then Home (never closes)', () => {
  const sim = new SimulatedShabdaBrowser();
  sim.navigateTo({ view: 'arcade' });
  sim.navigateTo({ view: 'game', gameId: 'manduka-hop', returnToView: 'arcade' });

  assert.equal(sim.currentRoute.view, 'game');
  assert.equal(sim.currentRoute.gameId, 'manduka-hop');

  sim.pressBack(1000);
  assert.equal(sim.currentRoute.view, 'arcade');
  assert.equal(sim.exitedApp, false);

  sim.pressBack(2000);
  assert.equal(sim.currentRoute.view, 'home');
  assert.equal(sim.exitedApp, false);
});

// 2. Game opened from Adventure Map -> Back returns to Adventure Map (not Arcade)
runTest('Scenario 2: Game opened from Adventure Map returns to Map, even after switching games via replace', () => {
  const sim = new SimulatedShabdaBrowser();
  sim.navigateTo({ view: 'map' });
  sim.navigateTo({ view: 'game', gameId: 'chitra-match', realmId: 'lotus-pond', returnToView: 'map' });
  // Sibling game switch via Try Another Game uses replace: true
  sim.navigateTo(
    { view: 'game', gameId: 'shabda-blocks', realmId: 'lotus-pond', returnToView: 'map' },
    { replace: true },
  );

  sim.pressBack(1000);
  assert.equal(sim.currentRoute.view, 'map');
  assert.equal(sim.exitedApp, false);

  sim.pressBack(2000);
  assert.equal(sim.currentRoute.view, 'home');
  assert.equal(sim.exitedApp, false);
});

// 3. Exercise opened via Continue Learning deep jump -> Back returns to its Section -> Abhyasa -> Home
runTest('Scenario 3: Direct deep-jump into Exercise 3.1 walks Back cleanly to Section 3 -> अभ्यासः -> Home', () => {
  const sim = new SimulatedShabdaBrowser();
  sim.navigateTo({
    view: 'abhyasa',
    abhyasaSection: 3,
    abhyasaExerciseId: 'intro-names',
  });

  assert.equal(sim.currentRoute.view, 'abhyasa');
  assert.equal(sim.currentRoute.abhyasaSection, 3);
  assert.equal(sim.currentRoute.abhyasaExerciseId, 'intro-names');

  sim.pressBack(1000);
  assert.equal(sim.currentRoute.view, 'abhyasa');
  assert.equal(sim.currentRoute.abhyasaSection, 3);
  assert.equal(sim.currentRoute.abhyasaExerciseId, null);

  sim.pressBack(2000);
  assert.equal(sim.currentRoute.view, 'abhyasa');
  assert.equal(sim.currentRoute.abhyasaSection, null);

  sim.pressBack(3000);
  assert.equal(sim.currentRoute.view, 'home');
  assert.equal(sim.exitedApp, false);
});

// 4. Words category -> Back returns to Words categories -> Back returns to Home
runTest('Scenario 4: Words subcategory returns to Words categories, then Home', () => {
  const sim = new SimulatedShabdaBrowser();
  sim.navigateTo({ view: 'wordbook', wordCategory: null });
  sim.navigateTo({ view: 'wordbook', wordCategory: 'Animals & Birds' });

  assert.equal(sim.currentRoute.wordCategory, 'Animals & Birds');

  sim.pressBack(1000);
  assert.equal(sim.currentRoute.view, 'wordbook');
  assert.equal(sim.currentRoute.wordCategory, null);

  sim.pressBack(2000);
  assert.equal(sim.currentRoute.view, 'home');
  assert.equal(sim.exitedApp, false);
});

// 5. Homepage 1st Back press keeps app open & shows toast
runTest('Scenario 5: Homepage 1st Back press keeps app open and shows exit confirmation toast', () => {
  const sim = new SimulatedShabdaBrowser();
  assert.equal(sim.currentRoute.view, 'home');

  sim.pressBack(10_000);
  assert.equal(sim.exitedApp, false);
  assert.equal(sim.toastVisible, true);
  assert.equal(sim.currentRoute.view, 'home');
  assert.equal(sim.exitArmedUntilMs, 10_000 + EXIT_CONFIRM_WINDOW_MS);
});

// 6. Homepage 2nd Back press within 2 seconds allows normal exit
runTest('Scenario 6: Homepage 2nd Back press within 2 seconds allows normal exit', () => {
  const sim = new SimulatedShabdaBrowser();

  sim.pressBack(10_000);
  assert.equal(sim.exitedApp, false);
  assert.equal(sim.toastVisible, true);

  sim.pressBack(10_900); // 900ms later (< 2000ms)
  assert.equal(sim.exitedApp, true);
  assert.equal(sim.toastVisible, false);
});

// 7. Homepage Back press after >2 seconds resets confirmation and does NOT exit
runTest('Scenario 7: Homepage Back press after >2 seconds resets confirmation and keeps app open', () => {
  const sim = new SimulatedShabdaBrowser();

  sim.pressBack(10_000);
  assert.equal(sim.exitedApp, false);
  assert.equal(sim.toastVisible, true);

  sim.pressBack(12_500); // 2500ms later (> 2000ms) -> treated as fresh 1st Back press
  assert.equal(sim.exitedApp, false);
  assert.equal(sim.toastVisible, true);
  assert.equal(sim.exitArmedUntilMs, 12_500 + EXIT_CONFIRM_WINDOW_MS);

  // Pressing again within new 2s window now exits cleanly
  sim.pressBack(13_100);
  assert.equal(sim.exitedApp, true);
});

// 8. Duplicate navigation calls never create duplicate history entries
runTest('Scenario 8: Repeated taps on the same route create zero duplicate history entries', () => {
  const sim = new SimulatedShabdaBrowser();
  const baseLength = sim.stack.length;

  sim.navigateTo({ view: 'arcade' });
  sim.navigateTo({ view: 'arcade' });
  sim.navigateTo({ view: 'arcade' });

  assert.equal(sim.stack.length, baseLength + 1);
  sim.pressBack(1000);
  assert.equal(sim.currentRoute.view, 'home');
});

// 9. Hash URL round-trip across all 6 main categories & nested activities
runTest('Scenario 9: Hash URL round-trip preserves all 6 categories, subcategories, and activities', () => {
  const routes: AppRouteState[] = [
    HOME_ROUTE,
    { view: 'abhyasa', abhyasaSection: null, abhyasaExerciseId: null },
    { view: 'abhyasa', abhyasaSection: 2, abhyasaExerciseId: null },
    { view: 'abhyasa', abhyasaSection: 3, abhyasaExerciseId: 'intro-names' },
    { view: 'arcade' },
    { view: 'game', gameId: 'sandhi-lab', returnToView: 'arcade' },
    { view: 'wordbook', wordCategory: null },
    { view: 'wordbook', wordCategory: 'Animals & Birds' },
    { view: 'map' },
    { view: 'stars', dashboardSubTab: 'study' },
    { view: 'stars', dashboardSubTab: 'passport' },
    { view: 'leaderboard' },
  ];

  for (const r of routes) {
    const hash = buildHashUrl(r);
    const parsed = parseRouteFromHash(hash);
    assert.equal(getRouteKey(parsed), getRouteKey(r), `Mismatch for hash ${hash}`);
  }
});

// 10. Smooth game transition classification (zoom-out entering games, zoom-in returning from games)
runTest('Scenario 10: Entering games triggers zoom-out (enter-game) and returning triggers zoom-in (exit-game)', () => {
  const arcade: AppRouteState = { view: 'arcade' };
  const gameHop: AppRouteState = { view: 'game', gameId: 'manduka-hop', returnToView: 'arcade' };
  const gameSandhi: AppRouteState = { view: 'game', gameId: 'sandhi-lab', returnToView: 'arcade' };
  const abhyasaHub: AppRouteState = { view: 'abhyasa', abhyasaSection: 1, abhyasaExerciseId: null };
  const abhyasaPlay: AppRouteState = { view: 'abhyasa', abhyasaSection: 1, abhyasaExerciseId: 'sah-kah' };

  assert.equal(classifyNavigationTransition(HOME_ROUTE, arcade), 'enter-game');
  assert.equal(classifyNavigationTransition(arcade, HOME_ROUTE), 'exit-game');
  assert.equal(classifyNavigationTransition(arcade, gameHop), 'enter-game');
  assert.equal(classifyNavigationTransition(gameHop, arcade), 'exit-game');
  assert.equal(classifyNavigationTransition(gameHop, HOME_ROUTE), 'exit-game');
  assert.equal(classifyNavigationTransition(gameHop, gameSandhi), 'enter-game');
  assert.equal(classifyNavigationTransition(abhyasaHub, abhyasaPlay), 'enter-game');
  assert.equal(classifyNavigationTransition(abhyasaPlay, abhyasaHub), 'exit-game');

  // Entering a game or switching games creates a distinct transition stage key
  assert.notEqual(getTransitionStageKey(arcade), getTransitionStageKey(gameHop));
  assert.notEqual(getTransitionStageKey(gameHop), getTransitionStageKey(gameSandhi));
});

// 11. Horizontal sliding directions across all main sections & Android Back button
runTest('Scenario 11: Smooth horizontal slide directions match forward/backward navigation across all main sections', () => {
  const arcade: AppRouteState = { view: 'arcade' };
  const abhyasa: AppRouteState = { view: 'abhyasa', abhyasaSection: null, abhyasaExerciseId: null };
  const abhyasaPlay: AppRouteState = { view: 'abhyasa', abhyasaSection: 1, abhyasaExerciseId: 'sah-kah' };
  const ranks: AppRouteState = { view: 'leaderboard' };
  const words: AppRouteState = { view: 'wordbook', wordCategory: null };
  const map: AppRouteState = { view: 'map' };
  const stars: AppRouteState = { view: 'stars', dashboardSubTab: 'study' };
  const daily: AppRouteState = { view: 'daily' };
  const gameHop: AppRouteState = { view: 'game', gameId: 'manduka-hop', returnToView: 'arcade' };
  const gameSandhi: AppRouteState = { view: 'game', gameId: 'sandhi-lab', returnToView: 'arcade' };
  const speak: AppRouteState = { view: 'speak', speakWordId: null, returnToView: 'arcade' };

  // Forward navigation from Home -> any main section slides in from right (+1)
  assert.equal(resolveSlideDirection(HOME_ROUTE, arcade), 1);
  assert.equal(resolveSlideDirection(HOME_ROUTE, abhyasa), 1);
  assert.equal(resolveSlideDirection(HOME_ROUTE, ranks), 1);
  assert.equal(resolveSlideDirection(HOME_ROUTE, words), 1);
  assert.equal(resolveSlideDirection(HOME_ROUTE, map), 1);
  assert.equal(resolveSlideDirection(HOME_ROUTE, stars), 1);
  assert.equal(resolveSlideDirection(HOME_ROUTE, daily), 1);

  // Left-to-right bottom tab navigation slides forward (+1)
  assert.equal(resolveSlideDirection(arcade, abhyasa), 1);
  assert.equal(resolveSlideDirection(abhyasa, ranks), 1);
  assert.equal(resolveSlideDirection(ranks, words), 1);
  assert.equal(resolveSlideDirection(arcade, words), 1);

  // Right-to-left bottom tab navigation slides backward (-1)
  assert.equal(resolveSlideDirection(words, ranks), -1);
  assert.equal(resolveSlideDirection(ranks, abhyasa), -1);
  assert.equal(resolveSlideDirection(abhyasa, arcade), -1);
  assert.equal(resolveSlideDirection(words, arcade), -1);

  // Returning to Home from any section slides backward (-1, incoming from left)
  assert.equal(resolveSlideDirection(arcade, HOME_ROUTE), -1);
  assert.equal(resolveSlideDirection(abhyasa, HOME_ROUTE), -1);
  assert.equal(resolveSlideDirection(ranks, HOME_ROUTE), -1);
  assert.equal(resolveSlideDirection(words, HOME_ROUTE), -1);
  assert.equal(resolveSlideDirection(gameHop, HOME_ROUTE), -1);
  assert.equal(resolveSlideDirection(abhyasaPlay, HOME_ROUTE), -1);

  // Drilling deeper into games/exercises/speak slides forward (+1); returning slides backward (-1)
  assert.equal(resolveSlideDirection(arcade, gameHop), 1);
  assert.equal(resolveSlideDirection(gameHop, arcade), -1);
  assert.equal(resolveSlideDirection(abhyasa, abhyasaPlay), 1);
  assert.equal(resolveSlideDirection(abhyasaPlay, abhyasa), -1);
  assert.equal(resolveSlideDirection(arcade, speak), 1);
  assert.equal(resolveSlideDirection(speak, arcade), -1);
  assert.equal(resolveSlideDirection(gameHop, gameSandhi), 1);

  // Explicit backward intent (Android Back button / in-app Back) ALWAYS slides backward (-1)
  assert.equal(resolveSlideDirection(arcade, abhyasa, 'backward'), -1);
  assert.equal(resolveSlideDirection(abhyasaPlay, HOME_ROUTE, 'backward'), -1);
  assert.equal(resolveSlideDirection(words, HOME_ROUTE, 'backward'), -1);
});

// 12. Android/Mobile device Back button returns directly to Home from any screen and requires 2 presses on Home
runTest('Scenario 12: Device Back button returns to Home on 1st press and confirms exit on Home', () => {
  const gameHop: AppRouteState = { view: 'game', gameId: 'manduka-hop', returnToView: 'arcade' };
  const ranks: AppRouteState = { view: 'leaderboard' };
  assert.deepEqual(resolveDeviceBackAction(gameHop, 1000, null), { type: 'go-home' });
  assert.deepEqual(resolveDeviceBackAction(ranks, 1000, null), { type: 'go-home' });

  const firstHome = resolveDeviceBackAction(HOME_ROUTE, 5000, null);
  assert.equal(firstHome.type, 'arm-exit');
  if (firstHome.type === 'arm-exit') {
    assert.deepEqual(resolveDeviceBackAction(HOME_ROUTE, 5800, firstHome.armedUntilMs), {
      type: 'exit-app',
    });
    const expired = resolveDeviceBackAction(HOME_ROUTE, 7500, firstHome.armedUntilMs);
    assert.equal(expired.type, 'arm-exit');
  }
});

console.log(`\nAll ${passed}/12 ShabdaFun navigation, Back-button & slide transition tests passed!`);
