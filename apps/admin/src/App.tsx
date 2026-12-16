import { useState, type FormEvent } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Logo, TextInput } from '@cubo/ui';
import { api, session } from './api';
import { BASE, SITE_URL } from './env';
import { DataProvider } from './data';
import { Dashboard } from './pages/Dashboard';
import { Agenda } from './pages/Agenda';
import { Payments } from './pages/Payments';
import { Stock } from './pages/Stock';
import { Insights } from './pages/Insights';
import { SiteManager } from './pages/SiteManager';

const NAV = [
  { to: '/', label: 'Visão geral', key: '01' },
  { to: '/agenda', label: 'Agenda', key: '02' },
  { to: '/pagamentos', label: 'Pagamentos', key: '03' },
  { to: '/estoque', label: 'Estoque', key: '04' },
  { to: '/insights', label: 'Insights', key: '05' },
  { to: '/site', label: 'Site', key: '06' },
];

function Login({ onLogin }: { onLogin: (token: string) => void }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('admin@cubo.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const r = await api.post<{ token: string }>('/admin/login', { email, password });
      onLogin(r.token);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro');
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="login">
      <div className="login__brand">
        <Logo href={`${BASE}login`} />
        <h1>Painel<br />do salão.</h1>
      </div>
      <form className="login__form" onSubmit={submit}>
        <span className="eyebrow">Acesso restrito</span>
        {params.get('expirou') && <p className="notice notice--warn">Sua sessão expirou. Entre de novo.</p>}
        <TextInput label="E-mail" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextInput label="Senha" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="Ambiente de demonstração: cubo123" />
        {error && <p className="notice notice--err" role="alert">{error}</p>}
        <Button type="submit" block size="lg" loading={loading} arrow>Entrar</Button>
      </form>
    </div>
  );
}

function Shell({ onLogout }: { onLogout: () => void }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const logout = async () => {
    await api.post('/admin/logout').catch(() => {});
    onLogout();
    navigate('/login', { replace: true });
  };
  return (
    <div className={`shell ${open ? 'is-open' : ''}`}>
      <aside className="side">
        <div className="side__top">
          <Logo href={BASE} suffix="painel" />
          <button className="side__toggle btn btn--quiet btn--sm" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">☰</button>
        </div>
        <nav className="side__nav" aria-label="Módulos" onClick={() => setOpen(false)}>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}>
              <span className="num">{n.key}</span>{n.label}
            </NavLink>
          ))}
        </nav>
        <div className="side__foot">
          <a href={SITE_URL} target="_blank" rel="noreferrer">Ver site ↗</a>
          <button className="linklike" onClick={logout}>Sair</button>
        </div>
      </aside>
      <main className="main">
        <DataProvider>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/pagamentos" element={<Payments />} />
            <Route path="/estoque" element={<Stock />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/site" element={<SiteManager />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </DataProvider>
      </main>
    </div>
  );
}

export function App() {
  // O token fica em estado para que login e logout re-renderizem as rotas protegidas.
  const [token, setToken] = useState(session.get);
  const login = (t: string) => {
    session.set(t);
    setToken(t);
  };
  const logout = () => {
    session.clear();
    setToken(null);
  };
  return (
    <Routes>
      <Route path="/login" element={token ? <Navigate to="/" replace /> : <Login onLogin={login} />} />
      <Route path="/*" element={token ? <Shell onLogout={logout} /> : <Navigate to="/login" replace />} />
    </Routes>
  );
}
