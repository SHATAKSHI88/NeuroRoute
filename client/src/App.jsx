import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout, { Logo } from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Ask from './pages/Ask.jsx';
import Benchmark from './pages/Benchmark.jsx';
import Compare from './pages/Compare.jsx';
import Settings from './pages/Settings.jsx';

function Page({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="boot" role="status">
        <Logo size={40} />
        <span className="spinner" />
        <span className="sr-only">Loading</span>
      </div>
    );
  }
  return user ? <Layout>{children}</Layout> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Page><Ask /></Page>} />
      <Route path="/benchmark" element={<Page><Benchmark /></Page>} />
      <Route path="/compare" element={<Page><Compare /></Page>} />
      <Route path="/settings" element={<Page><Settings /></Page>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}