import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Ask from './pages/Ask.jsx';

// A page that needs a login and the navigation bar. Later pages reuse it.
function Page({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="card">Loading…</p>;
  return user ? <Layout>{children}</Layout> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Page><Ask /></Page>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}