import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AppDataProvider } from "./context/AppDataContext";
import { ThemeProvider } from "./context/ThemeContext";
import { Path } from "./utils/routes";
import Navbar from "./components/common/Navbar";
import ToastHost from "./components/common/ToastHost";
import HomePage from "./pages/HomePage";

const ContestsPage = lazy(() => import("./pages/ContestsPage"));
const ProblemsPage = lazy(() => import("./pages/ProblemsPage"));
const StatsPage = lazy(() => import("./pages/StatsPage"));
const ListsPage = lazy(() => import("./pages/ListsPage"));

const SITE_ORIGIN = "https://atcodertracker.netlify.app";

const ROUTE_META: Record<string, { title: string; description: string }> = {
  [Path.HOME]: {
    title: "ACTracker — AtCoder Practice & Contest Tracker",
    description:
      "Fast, high-efficiency AtCoder problem browser, contest matrix, progress dashboard, analytics, and practice list tracker.",
  },
  [Path.CONTESTS]: {
    title: "Contests Matrix — ACTracker",
    description:
      "Browse AtCoder ABC, ARC, AGC, AHC, AWC, ADT, PAST, and special contest grids with solve status, ratings, and split cells.",
  },
  [Path.PROBLEMS]: {
    title: "Problems Filter — ACTracker",
    description:
      "Filter AtCoder problems by difficulty color, point value, contest category, year, solver count, bookmark, and solve status.",
  },
  [Path.STATS]: {
    title: "Analytics & Heatmaps — ACTracker",
    description:
      "Track AtCoder verdicts, difficulty coverage, language breakdowns, JST streaks, and multi-year submission heatmaps.",
  },
  [Path.LISTS]: {
    title: "Practice Lists — ACTracker",
    description:
      "Organize custom AtCoder upsolving queues, personal difficulty tags, notes, and CSV exports stored locally in IndexedDB.",
  },
};

function RouteSeoSync() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = ROUTE_META[pathname] ?? ROUTE_META[Path.HOME];
    const canonicalUrl = `${SITE_ORIGIN}${pathname === "/" ? "/" : pathname}`;
    document.title = meta.title;

    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute("content", meta.description);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", meta.title);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute("content", canonicalUrl);

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute("href", canonicalUrl);
  }, [pathname]);

  return null;
}

function PageFallback() {
  return (
    <div className="page-workspace">
      <div className="status-banner" role="status">
        Loading view…
      </div>
    </div>
  );
}

export function AppRoutes() {
  return (
    <div className="app-shell">
      <RouteSeoSync />
      <Navbar />
      <div className="app-main">
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path={Path.HOME} element={<HomePage />} />
            <Route path={Path.CONTESTS} element={<ContestsPage />} />
            <Route path={Path.PROBLEMS} element={<ProblemsPage />} />
            <Route path={Path.STATS} element={<StatsPage />} />
            <Route path={Path.LISTS} element={<ListsPage />} />
            <Route path="*" element={<Navigate to={Path.HOME} replace />} />
          </Routes>
        </Suspense>
      </div>
      <ToastHost />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppDataProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AppDataProvider>
    </ThemeProvider>
  );
}
