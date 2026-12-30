import { memo, useId, useState } from "react";
import { Link, useLocation } from "react-router";
import { useAppData } from "../../context/AppDataContext";
import { useTheme } from "../../context/ThemeContext";
import { Path } from "../../utils/routes";
import { IconInfo, IconMenu, IconMoon, IconRefresh, IconSun } from "./Icons";

function Navbar() {
  const { pathname } = useLocation();
  const { handles, setHandlesFromInput, syncSubmissions, submissionsLoading } = useAppData();
  const { resolved, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingHandles, setEditingHandles] = useState(false);
  const [draftHandles, setDraftHandles] = useState("");
  const aboutPopoverId = useId();

  const navItems = [
    { label: "Contests", to: Path.CONTESTS },
    { label: "Problems", to: Path.PROBLEMS },
    { label: "Stats", to: Path.STATS },
    { label: "Lists", to: Path.LISTS },
  ];

  const handleDisplay =
    handles.length > 0 ? handles.map((h) => `@${h}`).join(", ") : "Set handle(s)";

  const beginEdit = () => {
    setDraftHandles(handles.join(", "));
    setEditingHandles(true);
  };

  const commitEdit = () => {
    setHandlesFromInput(draftHandles);
    setEditingHandles(false);
  };

  return (
    <header className="site-navbar">
      <div className="container-fluid site-navbar__inner">
        <Link to={Path.HOME} className="site-brand" onClick={() => setMenuOpen(false)}>
          <img src="/favicon.svg" alt="" width={26} height={26} />
          <span>ACTracker</span>
        </Link>

        <button
          type="button"
          className="site-nav-toggle"
          aria-expanded={menuOpen}
          aria-controls="main-nav-menu"
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((o) => !o)}
        >
          <IconMenu size={18} />
        </button>

        <nav
          id="main-nav-menu"
          aria-label="Primary navigation"
          className={`site-nav-items${menuOpen ? " is-open" : ""}`}
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="nav-link-btn"
              aria-current={pathname === item.to ? "page" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </Link>
          ))}

          <span className="site-nav-divider" aria-hidden="true" />

          <button
            type="button"
            className="nav-link-btn nav-link-btn--about"
            popoverTarget={aboutPopoverId}
            title="About ACTracker"
            aria-label="About ACTracker"
          >
            <IconInfo size={16} />
            <span className="nav-link-btn__mobile-label">About ACTracker</span>
          </button>

          <div id={aboutPopoverId} popover="auto" className="ac-popover">
            <h2 style={{ margin: "0 0 0.4rem", fontSize: "1rem" }}>ACTracker</h2>
            <p style={{ margin: "0 0 0.5rem", fontSize: "0.85rem", color: "var(--text-muted)" }}>
              High-performance AtCoder practice tracker inspired by CFTracker, powered by the{" "}
              <a
                href="https://github.com/kenkoooo/AtCoderProblems/blob/main/doc/api.md"
                target="_blank"
                rel="noreferrer"
              >
                kenkoooo AtCoder Problems API
              </a>
              .
            </p>
            <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--text-muted)" }}>
              Catalog &amp; submissions are cached in IndexedDB for instant page switches and low-bandwidth incremental sync.
            </p>
          </div>

          <button
            type="button"
            className="nav-link-btn"
            onClick={toggleTheme}
            title={resolved === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            aria-label={resolved === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {resolved === "dark" ? <IconMoon size={16} /> : <IconSun size={16} />}
            <span className="nav-link-btn__mobile-label">
              {resolved === "dark" ? "Light theme" : "Dark theme"}
            </span>
          </button>

          <button
            type="button"
            className="nav-link-btn"
            onClick={(e) => void syncSubmissions(e.shiftKey)}
            disabled={submissionsLoading || handles.length === 0}
            title="Sync new submissions (Shift+Click for full resync)"
            aria-label="Refresh Submissions"
          >
            <IconRefresh size={16} className={submissionsLoading ? "spin" : undefined} />
            <span className="nav-link-btn__mobile-label">Refresh submissions</span>
          </button>

          {editingHandles ? (
            <form
              className="handle-editor-form"
              onSubmit={(e) => {
                e.preventDefault();
                commitEdit();
              }}
            >
              <label htmlFor="navbar-handles-input" className="visually-hidden">
                AtCoder handles (comma separated)
              </label>
              <input
                id="navbar-handles-input"
                type="text"
                autoFocus
                className="handle-editor-input"
                placeholder="handle1, handle2"
                value={draftHandles}
                onChange={(e) => setDraftHandles(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setEditingHandles(false);
                }}
              />
            </form>
          ) : (
            <button
              type="button"
              className="handle-editor-btn"
              onClick={beginEdit}
              title="Click to edit AtCoder handles"
            >
              <span className="handle-editor-btn__text">{handleDisplay}</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}

export default memo(Navbar);
