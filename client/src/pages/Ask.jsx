import { useAuth } from '../auth.jsx';

export default function Ask() {
  const { user, logout } = useAuth();
  return (
    <main className="card">
      <h1>NeuroRoute</h1>
      <p>Signed in as {user.email}</p>
      <p>The Ask page arrives in Phase 6.</p>
      <button onClick={logout}>Log out</button>
    </main>
  );
}