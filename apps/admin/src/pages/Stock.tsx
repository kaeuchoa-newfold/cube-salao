import { useMemo, useState } from 'react';
import { formatMoney, STOCK_MOVEMENT_LABEL, type Product, type StockMovement, type StockMovementType } from '@cubo/core';
import { Badge, Button, EmptyState, ErrorState, Select, Sheet, Skeleton, TextInput, useAsync, useToast } from '@cubo/ui';
import { api } from '../api';
import { Metric, PageHead } from '../kit';

export function Stock() {
  const toast = useToast();
  const products = useAsync(() => api.get<Product[]>('/admin/products'), []);
  const movements = useAsync(() => api.get<StockMovement[]>('/admin/stock-movements'), []);
  const [filter, setFilter] = useState<'all' | 'low' | 'insumo' | 'revenda'>('all');
  const [moving, setMoving] = useState<{ product: Product; type: StockMovementType } | null>(null);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);

  const list = useMemo(
    () => (products.data ?? []).filter((p) => filter === 'all' || (filter === 'low' ? p.quantity <= p.minQuantity : p.category === filter)).sort((a, b) => a.name.localeCompare(b.name)),
    [products.data, filter],
  );
  const low = (products.data ?? []).filter((p) => p.quantity <= p.minQuantity);
  const value = (products.data ?? []).reduce((a, p) => a + p.quantity * p.cost, 0);
  const nameOf = (id: string) => products.data?.find((p) => p.id === id)?.name ?? '—';
  const refresh = () => { products.reload(); movements.reload(); };

  return (
    <div className="pad">
      <PageHead eyebrow="Operação" title="Estoque" actions={<Button onClick={() => setEditing({ category: 'insumo', unit: 'un', quantity: 0, minQuantity: 1, cost: 0 })}>Novo produto</Button>} />
      {products.error && <ErrorState text={products.error.message} onRetry={products.reload} />}
      {products.loading && !products.data && <Skeleton h={400} />}
      {products.data && (
        <>
          <section className="metrics metrics--3">
            <Metric label="Itens cadastrados" value={products.data.length} />
            <Metric label="Com estoque baixo" value={low.length} hint={low.length ? 'repor em breve' : 'tudo certo'} />
            <Metric label="Valor em estoque" value={formatMoney(value)} hint="a preço de custo" />
          </section>

          <div className="toolbar">
            <div className="seg" role="tablist">
              {([['all', 'Todos'], ['low', `Estoque baixo · ${low.length}`], ['insumo', 'Insumos'], ['revenda', 'Revenda']] as const).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={filter === k} className={filter === k ? 'is-on' : ''} onClick={() => setFilter(k)}>{l}</button>
              ))}
            </div>
          </div>

          {list.length === 0 ? <EmptyState title="Nenhum produto aqui" text={filter === 'low' ? 'Nenhum item abaixo do mínimo.' : 'Cadastre o primeiro produto.'} /> : (
            <table className="table">
              <thead><tr><th>Produto</th><th>SKU</th><th>Tipo</th><th className="r">Qtd.</th><th className="r">Mínimo</th><th className="r">Custo</th><th /></tr></thead>
              <tbody>
                {list.map((p) => {
                  const isLow = p.quantity <= p.minQuantity;
                  return (
                    <tr key={p.id}>
                      <td><button className="linklike" onClick={() => setEditing(p)}>{p.name}</button></td>
                      <td className="muted num">{p.sku}</td>
                      <td className="muted">{p.category === 'insumo' ? 'Insumo' : 'Revenda'}</td>
                      <td className="r num">{isLow ? <Badge tone="err" solid>{p.quantity}</Badge> : p.quantity}</td>
                      <td className="r num muted">{p.minQuantity}</td>
                      <td className="r num">{formatMoney(p.cost)}</td>
                      <td className="r">
                        <div className="row row--end">
                          <Button size="sm" variant="ghost" onClick={() => setMoving({ product: p, type: 'in' })}>+ Entrada</Button>
                          <Button size="sm" variant="quiet" onClick={() => setMoving({ product: p, type: 'out' })}>− Saída</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <section className="panel" style={{ marginTop: 'var(--s-7)' }}>
            <div className="panel__head"><h2>Movimentações</h2></div>
            {movements.data?.length ? (
              <table className="table">
                <thead><tr><th>Quando</th><th>Produto</th><th>Tipo</th><th className="r">Qtd.</th><th>Motivo</th></tr></thead>
                <tbody>
                  {movements.data.slice(0, 30).map((m) => (
                    <tr key={m.id}>
                      <td className="muted num">{new Date(m.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td>{nameOf(m.productId)}</td>
                      <td><Badge tone={m.type === 'in' ? 'ok' : m.type === 'out' ? 'warn' : 'muted'}>{STOCK_MOVEMENT_LABEL[m.type]}</Badge></td>
                      <td className="r num">{m.type === 'in' ? '+' : m.type === 'out' ? '−' : '='}{m.quantity}</td>
                      <td className="muted">{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <EmptyState title="Sem movimentações" />}
          </section>
        </>
      )}

      {moving && <MoveSheet {...moving} onClose={() => setMoving(null)} onSaved={() => { setMoving(null); refresh(); toast('Movimentação registrada'); }} />}
      {editing && <ProductSheet product={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); toast('Produto salvo'); }} />}
    </div>
  );
}

function MoveSheet({ product, type: initialType, onClose, onSaved }: { product: Product; type: StockMovementType; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState(initialType);
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState(initialType === 'in' ? 'Compra — fornecedor' : 'Uso em atendimentos');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const n = Number(qty);
  const next = type === 'in' ? product.quantity + n : type === 'out' ? product.quantity - n : n;
  async function save() {
    setBusy(true);
    setError('');
    try {
      await api.post('/admin/stock-movements', { productId: product.id, type, quantity: n, reason });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title={product.name} onClose={onClose} footer={<><Button variant="quiet" onClick={onClose}>Cancelar</Button><Button loading={busy} disabled={!(n >= 0) || next < 0} onClick={save}>Registrar</Button></>}>
      <Select label="Tipo" value={type} onChange={(e) => setType(e.target.value as StockMovementType)}>
        <option value="in">Entrada</option>
        <option value="out">Saída</option>
        <option value="adjust">Ajuste (contagem)</option>
      </Select>
      <TextInput label={type === 'adjust' ? 'Quantidade contada' : 'Quantidade'} type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
      <TextInput label="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className="notice">Saldo: <span className="num">{product.quantity}</span> → <strong className="num">{Number.isFinite(next) ? next : '—'}</strong> {next < 0 && <span className="field__error"> · saldo insuficiente</span>}</p>
      {error && <p className="notice notice--err" role="alert">{error}</p>}
    </Sheet>
  );
}

function ProductSheet({ product, onClose, onSaved }: { product: Partial<Product>; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState({ ...product, costText: ((product.cost ?? 0) / 100).toFixed(2).replace('.', ',') });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError('');
    const body = { ...p, cost: Math.round(Number(p.costText.replace(',', '.')) * 100), quantity: Number(p.quantity), minQuantity: Number(p.minQuantity) };
    try {
      if (product.id) await api.put(`/admin/products/${product.id}`, body);
      else await api.post('/admin/products', body);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title={product.id ? 'Editar produto' : 'Novo produto'} onClose={onClose} footer={<><Button variant="quiet" onClick={onClose}>Cancelar</Button><Button loading={busy} disabled={!p.name?.trim()} onClick={save}>Salvar</Button></>}>
      <TextInput label="Nome" value={p.name ?? ''} onChange={(e) => setP({ ...p, name: e.target.value })} />
      <div className="form-row">
        <TextInput label="SKU" value={p.sku ?? ''} onChange={(e) => setP({ ...p, sku: e.target.value })} />
        <Select label="Tipo" value={p.category} onChange={(e) => setP({ ...p, category: e.target.value as Product['category'] })}>
          <option value="insumo">Insumo</option>
          <option value="revenda">Revenda</option>
        </Select>
      </div>
      <div className="form-row">
        {!product.id && <TextInput label="Quantidade inicial" type="number" min={0} value={p.quantity ?? 0} onChange={(e) => setP({ ...p, quantity: Number(e.target.value) })} />}
        <TextInput label="Estoque mínimo" type="number" min={0} value={p.minQuantity ?? 0} onChange={(e) => setP({ ...p, minQuantity: Number(e.target.value) })} hint="Alerta abaixo disso" />
      </div>
      <TextInput label="Custo unitário (R$)" inputMode="decimal" value={p.costText} onChange={(e) => setP({ ...p, costText: e.target.value })} />
      {product.id && <p className="field__hint">Para alterar a quantidade, registre uma movimentação.</p>}
      {error && <p className="notice notice--err" role="alert">{error}</p>}
    </Sheet>
  );
}
