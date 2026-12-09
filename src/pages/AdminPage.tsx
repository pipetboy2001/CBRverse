import React, { useState } from 'react';

const BASE_URL = 'https://vigneta.vercel.app';

interface AdminUser {
  id: number;
  email: string;
  created_at: string;
  last_seen_at: string | null;
}

function formatDate(iso: string | null) {
  if (!iso) return 'Nunca';
  return new Date(iso).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
}

export const AdminPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const loginData = await loginRes.json();
      if (!loginRes.ok) throw new Error(loginData.error || 'No se pudo iniciar sesión');

      const usersRes = await fetch(`${BASE_URL}/api/admin/users`, {
        headers: { Authorization: `Bearer ${loginData.token}` },
      });
      if (usersRes.status === 403) throw new Error('Esa cuenta no tiene permisos de admin.');
      if (!usersRes.ok) throw new Error('No se pudo cargar la lista de usuarios.');
      setUsers(await usersRes.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  };

  if (!users) {
    return (
      <div className="container py-5" style={{ maxWidth: 360 }}>
        <h1 className="h4 mb-4">Admin — CBRverse</h1>
        <form onSubmit={login}>
          <div className="mb-3">
            <label className="form-label" htmlFor="admin-email">Correo</label>
            <input
              id="admin-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="admin-password">Contraseña</label>
            <input
              id="admin-password"
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <div className="alert alert-danger py-2">{error}</div>}
          <button type="submit" className="btn btn-primary w-100" disabled={loading}>
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="container py-5">
      <h1 className="h4 mb-4">Usuarios ({users.length})</h1>
      <div className="table-responsive">
        <table className="table table-striped align-middle">
          <thead>
            <tr>
              <th>Correo</th>
              <th>Registrado</th>
              <th>Última actividad</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td>
                <td>{formatDate(u.created_at)}</td>
                <td>{formatDate(u.last_seen_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
