import { Link } from 'react-router-dom';
import { formatDuration, formatMoney } from '@cubo/core';
import { EmptyState } from '@cubo/ui';
import { useCatalog } from '../catalog';

export function Home() {
  const { content, categories, services, professionals } = useCatalog();

  return (
    <>
      <section className="hero">
        <div className="wrap hero__grid">
          <div className="hero__copy">
            <span className="eyebrow">Salão · São Paulo</span>
            <h1 className="display-xl">{content.heroTitle}</h1>
            <p className="lead">{content.heroSubtitle}</p>
            <div className="hero__actions">
              <Link to="/agendar" className="btn btn--lg">Agendar horário <span className="btn__arrow" aria-hidden>→</span></Link>
              <a href="#servicos" className="btn btn--lg btn--quiet">Ver serviços</a>
            </div>
          </div>
          <div className="hero__art" aria-hidden>
            {content.heroImageUrl ? (
              <img src={content.heroImageUrl} alt="" />
            ) : (
              <div className="cube-art">
                <div className="cube-art__face cube-art__face--a" />
                <div className="cube-art__face cube-art__face--b" />
                <div className="cube-art__face cube-art__face--c" />
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="section" id="sobre">
        <div className="wrap split">
          <div>
            <span className="eyebrow">Sobre</span>
            <h2 className="display-md">{content.aboutTitle}</h2>
          </div>
          <p className="lead">{content.aboutText}</p>
        </div>
        <div className="wrap pillars">
          {content.highlights.map((h, i) => (
            <div className="pillar" key={h.title}>
              <span className="num pillar__n">0{i + 1}</span>
              <h3>{h.title}</h3>
              <p className="muted">{h.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section section--alt" id="servicos">
        <div className="wrap">
          <div className="section__head">
            <div>
              <span className="eyebrow">Serviços</span>
              <h2 className="display-md">O que fazemos</h2>
            </div>
            <Link to="/agendar" className="btn btn--ghost">Agendar <span className="btn__arrow" aria-hidden>→</span></Link>
          </div>
          {services.length === 0 && <EmptyState title="Catálogo em atualização" text="Em breve, novos serviços por aqui." />}
          {categories.map((cat) => {
            const list = services.filter((s) => s.categoryId === cat.id);
            if (!list.length) return null;
            return (
              <div className="menu" key={cat.id}>
                <h3 className="menu__cat">{cat.name}</h3>
                <ul className="menu__list">
                  {list.map((s) => (
                    <li key={s.id}>
                      <Link to={`/agendar?servico=${s.id}`} className="menu__item">
                        <div>
                          <span className="menu__name">{s.name}</span>
                          <span className="menu__desc">{s.description}</span>
                        </div>
                        <span className="menu__meta muted">{formatDuration(s.durationMin)}</span>
                        <span className="menu__price num">{formatMoney(s.price)}</span>
                        <span className="menu__go" aria-hidden>→</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <span className="eyebrow">Equipe</span>
          <h2 className="display-md" style={{ marginBottom: 'var(--s-7)' }}>Quem atende</h2>
          <div className="team">
            {professionals.map((p) => (
              <div className="team__item" key={p.id}>
                <div className="team__avatar" aria-hidden>{p.name.split(' ').map((n) => n[0]).join('')}</div>
                <strong>{p.name}</strong>
                <span className="muted">{p.role}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="cta">
        <div className="wrap cta__inner">
          <h2 className="display-lg">Seu horário,<br />sem espera.</h2>
          <Link to="/agendar" className="btn btn--lg cta__btn">Agendar agora <span className="btn__arrow" aria-hidden>→</span></Link>
        </div>
      </section>
    </>
  );
}
