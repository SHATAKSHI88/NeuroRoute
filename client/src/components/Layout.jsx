import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

// Later phases add Benchmark, Compare and Settings here.
const LINKS = [
  { to: '/', label: 'Ask' },
  { to: '/benchmark', label: 'Benchmark' },
  { to: '/compare', label: 'Compare' },
  { to: '/settings', label: 'Settings' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <div className="shell">
      <header className="topbar">
        <strong>NeuroRoute</strong>
        <nav>
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end className={({ isActive }) => (isActive ? 'active' : '')}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <span className="spacer" />
        <span className="muted">{user.email}</span>
        <button onClick={logout}>Log out</button>
      </header>
      <main className="page">{children}</main>
    </div>
  );
}