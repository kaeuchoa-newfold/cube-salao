import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Logo } from '@cubo/ui';
import { CatalogProvider, useCatalog } from './catalog';
import { Home } from './pages/Home';
import { Booking } from './pages/Booking';
import { Reservation, FindReservation } from './pages/Reservation';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Header() {
  const { pathname } = useLocation();
  const inFlow = pathname.startsWith('/agendar');
  return (
    <header className="site-header">
      <div className="wrap site-header__inner">
        <Logo />
        {!inFlow && (
          <nav className="site-nav" aria-label="Principal">
            <a href="/#servicos">Serviços</a>
            <a href="/#sobre">Sobre</a>
            <NavLink to="/reserva">Minha reserva</NavLink>
            <Link className="btn btn--sm" to="/agendar">Agendar</Link>
          </nav>
        )}
        {inFlow && <Link to="/" className="btn btn--quiet btn--sm">Sair</Link>}
      </div>
    </header>
  );
}

function Footer() {
  const { content } = useCatalog();
  return (
    <footer className="site-footer">
      <div className="wrap site-footer__grid">
        <Logo />
        <div><span className="eyebrow">Endereço</span><p>{content.address}</p></div>
        <div><span className="eyebrow">Horário</span><p>{content.openingHoursText}</p></div>
        <div><span className="eyebrow">Contato</span><p>{content.phone}<br />{content.instagram}</p></div>
      </div>
      <div className="wrap site-footer__legal muted">© {new Date().getFullYear()} CUBO</div>
    </footer>
  );
}

export function App() {
  return (
    <CatalogProvider>
      <ScrollTop />
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/agendar" element={<Booking />} />
          <Route path="/reserva" element={<FindReservation />} />
          <Route path="/reserva/:code" element={<Reservation />} />
          <Route path="*" element={<div className="wrap page-pad"><h1 className="display-md">Página não encontrada</h1><p className="muted" style={{ marginTop: 16 }}><Link to="/">Voltar ao início</Link></p></div>} />
        </Routes>
      </main>
      <Footer />
    </CatalogProvider>
  );
}
