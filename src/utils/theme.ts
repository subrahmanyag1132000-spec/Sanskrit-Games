export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'shabdafun_theme_v1';

const listeners = new Set<(state: { preference: ThemePreference; resolved: ResolvedTheme }) => void>();

let currentPreference: ThemePreference = loadInitialPreference();
let currentResolved: ResolvedTheme = computeResolved(currentPreference);
let mediaQueryInitialized = false;

function loadInitialPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // Ignore storage issues
  }
  return 'light';
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function computeResolved(pref: ThemePreference): ResolvedTheme {
  return pref === 'system' ? getSystemTheme() : pref;
}

function applyResolvedThemeToDom(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }

  let metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!metaTheme) {
    metaTheme = document.createElement('meta');
    metaTheme.name = 'theme-color';
    document.head.appendChild(metaTheme);
  }
  metaTheme.content = resolved === 'dark' ? '#0B0F17' : '#F2F2F7';
}

function ensureSystemListener(): void {
  if (mediaQueryInitialized || typeof window === 'undefined' || !window.matchMedia) return;
  mediaQueryInitialized = true;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    if (currentPreference === 'system') {
      currentResolved = mq.matches ? 'dark' : 'light';
      applyResolvedThemeToDom(currentResolved);
      emit();
    }
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onChange);
  }
}

function emit(): void {
  const snapshot = { preference: currentPreference, resolved: currentResolved };
  listeners.forEach((fn) => fn(snapshot));
}

export function initTheme(): void {
  ensureSystemListener();
  currentPreference = loadInitialPreference();
  currentResolved = computeResolved(currentPreference);
  applyResolvedThemeToDom(currentResolved);
}

export function getThemeState(): { preference: ThemePreference; resolved: ResolvedTheme } {
  ensureSystemListener();
  return { preference: currentPreference, resolved: currentResolved };
}

export function setThemePreference(next: ThemePreference): void {
  ensureSystemListener();
  currentPreference = next;
  currentResolved = computeResolved(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage issues
    }
  }
  applyResolvedThemeToDom(currentResolved);
  emit();
}

export function subscribeTheme(
  listener: (state: { preference: ThemePreference; resolved: ResolvedTheme }) => void,
): () => void {
  ensureSystemListener();
  listeners.add(listener);
  return () => listeners.delete(listener);
}
