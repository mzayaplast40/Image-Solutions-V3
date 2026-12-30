import { stripLangPrefix } from '../i18n/languages.ts';

/**
 * Shared dynamic route importers with single-flight promise caching.
 * Reused by React.lazy() in App.tsx and by hover/focus/idle prefetching
 * so every navigation resolves instantaneously from memory or browser cache.
 */
function createCachedLoader<T>(loader: () => Promise<T>): () => Promise<T> {
  let promise: Promise<T> | null = null;
  return () => {
    if (!promise) {
      promise = loader().catch((err) => {
        // Clear cached rejection so a later retry can succeed
        promise = null;
        throw err;
      });
    }
    return promise;
  };
}

export const loadSectionPage = createCachedLoader(() =>
  import('../pages/SectionPage.tsx').then((m) => ({ default: m.SectionPage }))
);

export const loadToolPage = createCachedLoader(() =>
  import('../pages/ToolPage.tsx').then((m) => ({ default: m.ToolPage }))
);

export const loadSearchPage = createCachedLoader(() =>
  import('../pages/SearchPage.tsx').then((m) => ({ default: m.SearchPage }))
);

export const loadAiGovernancePage = createCachedLoader(() =>
  import('../pages/AiGovernancePage.tsx').then((m) => ({ default: m.AiGovernancePage }))
);

export const loadPrivacyPolicyPage = createCachedLoader(() =>
  import('../pages/PrivacyPolicyPage.tsx').then((m) => ({ default: m.PrivacyPolicyPage }))
);

export const loadTermsPage = createCachedLoader(() =>
  import('../pages/TermsPage.tsx').then((m) => ({ default: m.TermsPage }))
);

export const loadAboutContactPage = createCachedLoader(() =>
  import('../pages/AboutContactPage.tsx').then((m) => ({ default: m.AboutContactPage }))
);

export function prefetchRouteForPath(rawPath: string): void {
  const path = stripLangPrefix(rawPath.split('?')[0].split('#')[0] || '/');
  if (path === '/' || path === '') return;

  if (path.startsWith('/sections/')) {
    void loadSectionPage();
    return;
  }
  if (path.startsWith('/search')) {
    void loadSearchPage();
    return;
  }
  if (path.startsWith('/ai-governance')) {
    void loadAiGovernancePage();
    return;
  }
  if (path.startsWith('/privacy-policy')) {
    void loadPrivacyPolicyPage();
    return;
  }
  if (path.startsWith('/terms-of-use')) {
    void loadTermsPage();
    return;
  }
  if (path.startsWith('/about-contact')) {
    void loadAboutContactPage();
    return;
  }
  // Any other path resolves to a ToolPage
  void loadToolPage();
}

let idleScheduled = false;

/**
 * Quietly warms the three most-visited route chunks after the initial page
 * finishes painting so clicking any section, search, or tool feels instant.
 */
export function scheduleCoreRoutePrefetch(): void {
  if (idleScheduled || typeof window === 'undefined') return;
  // Respect users who enabled data saver mode
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  if (nav.connection?.saveData) return;
  idleScheduled = true;

  const run = () => {
    void loadSectionPage();
    void loadSearchPage();
    // Stagger ToolPage slightly behind SectionPage/SearchPage so CPU stays silky
    window.setTimeout(() => {
      void loadToolPage();
    }, 350);
  };

  if ('requestIdleCallback' in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
      run,
      { timeout: 2000 }
    );
  } else {
    globalThis.setTimeout(run, 1200);
  }
}
