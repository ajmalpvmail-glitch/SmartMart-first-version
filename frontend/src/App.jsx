import { useState } from 'react';
import { getSession, clearSession } from './api.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Pos from './pages/Pos.jsx';
import Products from './pages/Products.jsx';
import Stock from './pages/Stock.jsx';
import Reports from './pages/Reports.jsx';

// Which roles can see which screen (the API enforces the same rules)
const PAGES = [
  { id: 'dashboard', label: 'Dashboard', roles: ['Admin', 'Manager', 'Inventory'], View: Dashboard },
  { id: 'pos', label: 'Checkout', roles: ['Admin', 'Manager', 'Cashier'], View: Pos },
  { id: 'products', label: 'Products', roles: ['Admin', 'Manager', 'Inventory'], View: Products },
  { id: 'stock', label: 'Stock', roles: ['Admin', 'Manager', 'Inventory'], View: Stock },
  { id: 'reports', label: 'Sales', roles: ['Admin', 'Manager'], View: Reports },
];

export default function App() {
  const [session, setSession] = useState(getSession());
  const allowed = session ? PAGES.filter((p) => p.roles.includes(session.user.role)) : [];
  const [page, setPage] = useState(null);

  if (!session) return <Login onLogin={setSession} />;

  const current = allowed.find((p) => p.id === page) || allowed[0];
  const logout = () => { clearSession(); setSession(null); setPage(null); };

  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <div className="brand">Smart<span>Mart</span></div>
        {allowed.map((p) => (
          <button key={p.id} className={'nav' + (p.id === current.id ? ' on' : '')} onClick={() => setPage(p.id)}>
            {p.label}
          </button>
        ))}
        <div className="who">
          {session.user.name}<br />{session.user.role}
          <br /><button onClick={logout}>Sign out</button>
        </div>
      </nav>
      <main className="main">
        <current.View user={session.user} />
      </main>
    </div>
  );
}
