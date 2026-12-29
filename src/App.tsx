import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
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
