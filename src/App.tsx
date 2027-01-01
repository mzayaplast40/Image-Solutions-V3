import { Suspense, lazy, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext.tsx';
import { Header } from './components/layout/Header.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { OfflineBanner } from './components/pwa/OfflineBanner.tsx';
import { QuickSearchModal } from './components/search/QuickSearchModal.tsx';
import { ToastContainer } from './components/ui/ToastContainer.tsx';
import { ScrollToTopProgress } from './components/ui/ScrollToTopProgress.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { SUPPORTED_LANG_CODES } from './i18n/languages.ts';
import {
  loadAboutContactPage,
  loadAiGovernancePage,
  loadPrivacyPolicyPage,
  loadSearchPage,
  loadSectionPage,
  loadTermsPage,
  loadToolPage,
  scheduleCoreRoutePrefetch,
} from './lib/routePrefetch.ts';

const SectionPage = lazy(loadSectionPage);
const ToolPage = lazy(loadToolPage);
const SearchPage = lazy(loadSearchPage);
const AiGovernancePage = lazy(loadAiGovernancePage);
const PrivacyPolicyPage = lazy(loadPrivacyPolicyPage);
const TermsPage = lazy(loadTermsPage);
const AboutContactPage = lazy(loadAboutContactPage);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="relative mx-auto flex min-h-[45vh] max-w-[1280px] items-center justify-center px-4 py-16 md:px-8"
    >
      <div className="route-progress-bar" aria-hidden="true" />
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--btn-primary)]" />
    </div>
  );
}

/**
 * Resets scroll position instantaneously on pathname transitions so global
 * `scroll-behavior: smooth` never drags users slowly back to the top.
 */
function NavigationManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    scheduleCoreRoutePrefetch();
  }, []);

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);

  return null;
}

function PageRouteMain({ children }: { children: ReactNode }) {
  return <main className="page-enter flex-1">{children}</main>;
}

const APP_ROUTES = (
  <>
    <Route path="/" element={<HomePage />} />
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route key={`home-${code}`} path={`/${code}`} element={<HomePage forcedLang={code} />} />
    ))}
    <Route path="/sections/:sectionId" element={<SectionPage />} />
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route
        key={`sec-${code}`}
        path={`/${code}/sections/:sectionId`}
        element={<SectionPage forcedLang={code} />}
      />
    ))}
    <Route
      path="/tools/image/website-image-savings"
      element={<Navigate to="/tools/website-image-analyzer" replace />}
    />
    <Route
      path="/tools/website-image-savings"
      element={<Navigate to="/tools/website-image-analyzer" replace />}
    />
    <Route
      path="/website-image-savings"
      element={<Navigate to="/tools/website-image-analyzer" replace />}
    />
    {SUPPORTED_LANG_CODES.flatMap((code) => [
      <Route
        key={`redir-img-${code}`}
        path={`/${code}/tools/image/website-image-savings`}
        element={<Navigate to={`/${code}/website-image-analyzer`} replace />}
      />,
      <Route
        key={`redir-tools-${code}`}
        path={`/${code}/tools/website-image-savings`}
        element={<Navigate to={`/${code}/website-image-analyzer`} replace />}
      />,
      <Route
        key={`redir-root-${code}`}
        path={`/${code}/website-image-savings`}
        element={<Navigate to={`/${code}/website-image-analyzer`} replace />}
      />,
    ])}
    <Route path="/tools/:sectionId/:slug" element={<ToolPage />} />
    <Route path="/tools/:slug" element={<ToolPage />} />
    <Route path="/search" element={<SearchPage />} />
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route
        key={`search-${code}`}
        path={`/${code}/search`}
        element={<SearchPage forcedLang={code} />}
      />
    ))}
    <Route path="/ai-governance" element={<AiGovernancePage />} />
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route
        key={`gov-${code}`}
        path={`/${code}/ai-governance`}
        element={<AiGovernancePage forcedLang={code} />}
      />
    ))}
    <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route
        key={`privacy-${code}`}
        path={`/${code}/privacy-policy`}
        element={<PrivacyPolicyPage forcedLang={code} />}
      />
    ))}
    <Route path="/terms-of-use" element={<TermsPage />} />
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route
        key={`terms-${code}`}
        path={`/${code}/terms-of-use`}
        element={<TermsPage forcedLang={code} />}
      />
    ))}
    <Route path="/about-contact" element={<AboutContactPage />} />
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route
        key={`about-${code}`}
        path={`/${code}/about-contact`}
        element={<AboutContactPage forcedLang={code} />}
      />
    ))}
    {SUPPORTED_LANG_CODES.map((code) => (
      <Route
        key={`tool-${code}`}
        path={`/${code}/:slug`}
        element={<ToolPage forcedLang={code} />}
      />
    ))}
    {(['image', 'pdf', 'file', 'text', 'excel', 'color-design'] as const).map((secId) => (
      <Route key={`sec-tool-${secId}`} path={`/${secId}/:slug`} element={<ToolPage />} />
    ))}
    <Route path="/:slug" element={<ToolPage />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </>
);

function resolveRouterBasename(): string {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/tools')) {
    return '/tools';
  }
  return '/';
}

export default function App() {
  const routerBasename = resolveRouterBasename();
  return (
    <AppProvider>
      <BrowserRouter basename={routerBasename}>
        <NavigationManager />
        <div className="flex min-h-screen flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
          <Header />
          <PageRouteMain>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>{APP_ROUTES}</Routes>
            </Suspense>
          </PageRouteMain>
          <Footer />
          <OfflineBanner />
          <QuickSearchModal />
          <ScrollToTopProgress />
          <ToastContainer />
        </div>
      </BrowserRouter>
    </AppProvider>
  );
}
