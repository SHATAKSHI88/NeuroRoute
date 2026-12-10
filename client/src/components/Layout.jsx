import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

/* ---------------------------------------------------------------------------
   Icons
   One small stroke-icon set used across the whole app (no icon library).
   Other files import it with:  import { Icon } from '../components/Layout.jsx';
   --------------------------------------------------------------------------- */
const ICONS = {
  ask: 'M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  benchmark: 'M3 3v18h18 M7 16v-4 M12 16V8 M17 16v-6',
  compare: 'M7 4v12 M3 12l4 4 4-4 M17 20V8 M13 12l4-4 4 4',
  settings:
    'M4 6h9 M17 6h3 M13 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M4 12h3 M11 12h9 M7 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M4 18h11 M19 18h1 M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  close: 'M18 6 6 18 M6 6l12 12',
  panel: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 3v18',
  'chevron-down': 'm6 9 6 6 6-6',
  'chevron-right': 'm9 18 6-6-6-6',
  check: 'M20 6 9 17l-5-5',
  alert: 'M12 9v4 M12 17h.01 M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 16v-4 M12 8h.01',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'eye-off':
    'M10.7 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.1 M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6 M2 2l20 20 M9.9 9.9a3 3 0 0 0 4.2 4.2',
  send: 'M12 19V5 M5 12l7-7 7 7',
  sparkle: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h8',
  bolt: 'M13 2 3 14h9l-1 8 10-12h-9z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3',
  refresh: 'M3 12a9 9 0 0 1 15-6.7L21 8 M21 3v5h-5 M21 12a9 9 0 0 1-15 6.7L3 16 M3 21v-5h5',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
};

export function Icon({ name, size = 18, className = '' }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/* NeuroRoute mark: a request routed to one of several paths. */
export function Logo({ size = 32 }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="var(--violet)" />
      <path d="M10.5 16 21.5 10.5 M10.5 16 21.5 21.5" stroke="#fff" strokeOpacity=".75" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10.5" cy="16" r="3" fill="#fff" />
      <circle cx="21.5" cy="10.5" r="2.4" fill="#fff" />
      <circle cx="21.5" cy="21.5" r="2.4" fill="var(--cyan)" />
    </svg>
  );
}

/* ---------------------------------------------------------------------------
   Layout: sidebar + header + page area, shared by every signed-in page
   --------------------------------------------------------------------------- */
const LINKS = [
  { to: '/', label: 'Ask', icon: 'ask', title: 'Ask', description: 'Ask questions about your documents and get answers with cited sources.' },
  { to: '/benchmark', label: 'Benchmark', icon: 'benchmark', title: 'Benchmark', description: 'How NeuroRoute compares with a fixed pipeline on labelled questions.' },
  { to: '/compare', label: 'Compare', icon: 'compare', title: 'Compare', description: 'Check a candidate run against the approved baseline.' },
  { to: '/settings', label: 'Settings', icon: 'settings', title: 'Settings', description: 'The read-only configuration the live app is using.' },
];

const COLLAPSE_KEY = 'nr-sidebar-collapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false; // storage can be unavailable (private mode); fall back to expanded
  }
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false); // mobile slide-over

  const current = LINKS.find((l) => l.to === pathname) ?? LINKS[0];

  useEffect(() => {
    document.title = `${current.title} · NeuroRoute`;
  }, [current.title]);

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        // not persisting is fine
      }
      return !c;
    });
  }

  const closeDrawer = () => setDrawerOpen(false);
  const initial = (user.email?.[0] ?? '?').toUpperCase();

  return (
    <div className={`shell${collapsed ? ' is-collapsed' : ''}${drawerOpen ? ' nav-open' : ''}`}>
      <a className="skip-link" href="#main">Skip to content</a>

      <aside className="sidebar" id="sidebar" aria-label="Sidebar">
        <div className="sidebar__brand">
          <Logo />
          <span className="wordmark hide-rail">Neuro<span>Route</span></span>
          <button type="button" className="icon-btn drawer-close" onClick={closeDrawer} aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>

        <nav className="sidebar__nav" aria-label="Main">
          <div className="nav-section hide-rail">Workspace</div>
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end
              title={l.label}
              onClick={closeDrawer}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon name={l.icon} />
              <span className="hide-rail">{l.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          <button
            type="button"
            className="nav-link collapse-btn"
            onClick={toggleCollapsed}
            aria-pressed={collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon name="panel" />
            <span className="hide-rail">{collapsed ? 'Expand' : 'Collapse'}</span>
          </button>

          <div className="user">
            <span className="user__avatar" aria-hidden="true">{initial}</span>
            <span className="user__text hide-rail">
              <span className="user__email" title={user.email}>{user.email}</span>
              <span className="user__sub">Signed in</span>
            </span>
          </div>

          <button type="button" className="nav-link" onClick={logout} title="Log out">
            <Icon name="logout" />
            <span className="hide-rail">Log out</span>
          </button>
        </div>
      </aside>

      <div className="backdrop" onClick={closeDrawer} aria-hidden="true" />

      <div className="shell-main">
        <header className="app-header">
          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            aria-controls="sidebar"
            aria-expanded={drawerOpen}
          >
            <Icon name="menu" size={20} />
          </button>
          <div className="app-header__text">
            <h1 className="app-header__title">{current.title}</h1>
            <p className="app-header__desc">{current.description}</p>
          </div>
        </header>
        <main className="page" id="main">{children}</main>
      </div>
    </div>
  );
}