import { useEffect, useState } from 'react';
import { formatDuration, formatMoney, type Service, type SiteContent } from '@cubo/core';
import { Badge, Button, ErrorState, Select, Sheet, Skeleton, TextArea, TextInput, useAsync, useToast } from '@cubo/ui';
import { api } from '../api';
import { useData } from '../data';
import { PageHead } from '../kit';
import { SITE_URL } from '../env';

type Tab = 'servicos' | 'conteudo' | 'regras';

export function SiteManager() {
  const [tab, setTab] = useState<Tab>('servicos');
  return (
    <div className="pad">
      <PageHead eyebrow="Gestão do site" title="Site" actions={<a className="btn btn--ghost" href={SITE_URL} target="_blank" rel="noreferrer">Abrir site ↗</a>} />
      <div className="tabs" role="tablist">
        {([['servicos', 'Serviços'], ['conteudo', 'Conteúdo'], ['regras', 'Regras de pagamento']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'servicos' && <Services />}
      {tab !== 'servicos' && <ContentEditor section={tab} />}
    </div>
  );
}

function Services() {
  const { services, categories, professionals, reload } = useData();
  const [editing, setEditing] = useState<Partial<Service> | null>(null);
  const toast = useToast();
  return (
    <>
      <div className="toolbar"><span className="muted">{services.filter((s) => s.active).length} ativos de {services.length}</span><Button onClick={() => setEditing({ categoryId: categories[0]?.id, durationMin: 60, price: 0, professionalIds: [], active: true })}>Novo serviço</Button></div>
      {categories.map((cat) => {
        const list = services.filter((s) => s.categoryId === cat.id);
        if (!list.length) return null;
        return (
          <section key={cat.id} className="svc-group">
            <h3>{cat.name}</h3>
            <table className="table table--hover">
              <tbody>
                {list.map((s) => (
                  <tr key={s.id} onClick={() => setEditing(s)} className={s.active ? '' : 'is-dim'} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setEditing(s)}>
                    <td><strong>{s.name}</strong><div className="muted small">{s.description}</div></td>
                    <td className="muted">{formatDuration(s.durationMin)}</td>
                    <td className="muted small">{s.professionalIds.map((id) => professionals.find((p) => p.id === id)?.name.split(' ')[0]).join(', ') || '—'}</td>
                    <td className="r num">{formatMoney(s.price)}</td>
                    <td className="r">{s.active ? <Badge tone="ok" solid>No site</Badge> : <Badge tone="muted">Oculto</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      {editing && <ServiceSheet service={editing} onClose={() => setEditing(null)} onSaved={(msg) => { setEditing(null); reload(); toast(msg); }} />}
    </>
  );
}

function ServiceSheet({ service, onClose, onSaved }: { service: Partial<Service>; onClose: () => void; onSaved: (msg: string) => void }) {
  const { categories, professionals } = useData();
  const [s, setS] = useState({ ...service, priceText: ((service.price ?? 0) / 100).toFixed(2).replace('.', ',') });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setS({ ...s, professionalIds: s.professionalIds?.includes(id) ? s.professionalIds.filter((x) => x !== id) : [...(s.professionalIds ?? []), id] });

  async function save() {
    setBusy(true);
    setError('');
    const body = { name: s.name, description: s.description, categoryId: s.categoryId, durationMin: Number(s.durationMin), price: Math.round(Number(s.priceText.replace(/\./g, '').replace(',', '.')) * 100), professionalIds: s.professionalIds, active: s.active };
    try {
      if (service.id) await api.put(`/admin/services/${service.id}`, body);
      else await api.post('/admin/services', body);
      onSaved('Serviço salvo — já aparece no site');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!confirm('Excluir este serviço?')) return;
    try {
      await api.del(`/admin/services/${service.id}`);
      onSaved('Serviço excluído');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro');
    }
  }

  return (
    <Sheet title={service.id ? 'Editar serviço' : 'Novo serviço'} onClose={onClose} footer={<>{service.id && <Button variant="quiet" onClick={remove}>Excluir</Button>}<Button variant="quiet" onClick={onClose}>Cancelar</Button><Button loading={busy} disabled={!s.name?.trim()} onClick={save}>Salvar</Button></>}>
      <TextInput label="Nome" value={s.name ?? ''} onChange={(e) => setS({ ...s, name: e.target.value })} />
      <TextArea label="Descrição" value={s.description ?? ''} onChange={(e) => setS({ ...s, description: e.target.value })} rows={3} />
      <div className="form-row">
        <Select label="Categoria" value={s.categoryId} onChange={(e) => setS({ ...s, categoryId: e.target.value })}>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select label="Duração" value={s.durationMin} onChange={(e) => setS({ ...s, durationMin: Number(e.target.value) })}>
          {[15, 30, 45, 60, 75, 90, 120, 150, 180, 240].map((m) => <option key={m} value={m}>{formatDuration(m)}</option>)}
        </Select>
      </div>
      <TextInput label="Preço (R$)" inputMode="decimal" value={s.priceText} onChange={(e) => setS({ ...s, priceText: e.target.value })} />
      <fieldset className="fieldset">
        <legend className="field__label">Profissionais</legend>
        {professionals.map((p) => (
          <label key={p.id} className="check"><input type="checkbox" checked={!!s.professionalIds?.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name} <span className="muted">· {p.role}</span></label>
        ))}
      </fieldset>
      <label className="check"><input type="checkbox" checked={!!s.active} onChange={(e) => setS({ ...s, active: e.target.checked })} /> Exibir no site e aceitar agendamentos</label>
      {s.active && !s.professionalIds?.length && <p className="notice notice--warn">Sem profissionais, o serviço aparece no site mas não terá horários.</p>}
      {error && <p className="notice notice--err" role="alert">{error}</p>}
    </Sheet>
  );
}

function ContentEditor({ section }: { section: 'conteudo' | 'regras' }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get<SiteContent>('/admin/content'), []);
  const [c, setC] = useState<SiteContent | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setC(data); }, [data]);
  if (error) return <ErrorState text={error.message} onRetry={reload} />;
  if (loading || !c) return <Skeleton h={400} />;
  const dirty = JSON.stringify(c) !== JSON.stringify(data);

  async function save() {
    setBusy(true);
    try {
      setC(await api.put<SiteContent>('/admin/content', c));
      reload();
      toast('Site atualizado');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Erro', { error: true });
    } finally {
      setBusy(false);
    }
  }
  const set = <K extends keyof SiteContent>(k: K, v: SiteContent[K]) => setC({ ...c, [k]: v });
  const pol = c.paymentPolicy;

  return (
    <div className="editor">
      {section === 'conteudo' ? (
        <>
          <section className="editor__block">
            <h3>Abertura</h3>
            <TextInput label="Título principal" value={c.heroTitle} onChange={(e) => set('heroTitle', e.target.value)} />
            <TextArea label="Subtítulo" value={c.heroSubtitle} onChange={(e) => set('heroSubtitle', e.target.value)} rows={2} />
            <TextInput label="Imagem de destaque (URL)" value={c.heroImageUrl} onChange={(e) => set('heroImageUrl', e.target.value)} hint="Deixe vazio para usar o grafismo do CUBO. Exibida em preto e branco." />
          </section>
          <section className="editor__block">
            <h3>Sobre</h3>
            <TextInput label="Título" value={c.aboutTitle} onChange={(e) => set('aboutTitle', e.target.value)} />
            <TextArea label="Texto" value={c.aboutText} onChange={(e) => set('aboutText', e.target.value)} rows={4} />
            {c.highlights.map((h, i) => (
              <div className="form-row" key={i}>
                <TextInput label={`Diferencial ${i + 1}`} value={h.title} onChange={(e) => set('highlights', c.highlights.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <TextInput label="Descrição" value={h.text} onChange={(e) => set('highlights', c.highlights.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
              </div>
            ))}
          </section>
          <section className="editor__block">
            <h3>Informações</h3>
            <TextInput label="Endereço" value={c.address} onChange={(e) => set('address', e.target.value)} />
            <div className="form-row">
              <TextInput label="Telefone" value={c.phone} onChange={(e) => set('phone', e.target.value)} />
              <TextInput label="Instagram" value={c.instagram} onChange={(e) => set('instagram', e.target.value)} />
            </div>
            <TextInput label="Horário de funcionamento" value={c.openingHoursText} onChange={(e) => set('openingHoursText', e.target.value)} />
          </section>
        </>
      ) : (
        <section className="editor__block">
          <h3>Regras de pagamento</h3>
          <TextInput label="Percentual cobrado online (%)" type="number" min={0} max={100} value={pol.depositPercent} onChange={(e) => set('paymentPolicy', { ...pol, depositPercent: Number(e.target.value) })} hint="100 = pagamento integral antecipado. Menos que isso funciona como sinal." />
          <TextInput label="Cancelamento gratuito até (horas antes)" type="number" min={0} value={pol.cancellationHours} onChange={(e) => set('paymentPolicy', { ...pol, cancellationHours: Number(e.target.value) })} />
          <label className="check"><input type="checkbox" checked={pol.allowOnSite} onChange={(e) => set('paymentPolicy', { ...pol, allowOnSite: e.target.checked })} /> Permitir pagar no salão</label>
          <p className="notice">Provedor atual: <strong>simulado</strong>. A integração com o Mercado Pago entra numa próxima etapa.</p>
        </section>
      )}
      <div className="editor__bar">
        <span className="muted">{dirty ? 'Alterações não salvas' : 'Tudo salvo'}</span>
        <div className="row">
          <Button variant="quiet" disabled={!dirty} onClick={() => setC(data!)}>Descartar</Button>
          <Button disabled={!dirty} loading={busy} onClick={save}>Publicar no site</Button>
        </div>
      </div>
    </div>
  );
}
