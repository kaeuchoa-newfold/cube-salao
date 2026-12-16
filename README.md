# CUBO

Plataforma digital do salão CUBO: um site para o cliente agendar e pagar, e um painel privado para a operação do salão.

## Estrutura

```
apps/
  site/    Área do cliente (pública) — http://localhost:5173
  admin/   Painel administrativo (privado) — http://localhost:5174/admin/
  api/     API REST com dados simulados — http://localhost:3333
packages/
  core/    Domínio compartilhado: tipos, regras de agenda e pagamento, indicadores
  ui/      Design system: tokens, estilos base e componentes React
docs/
  pagamentos.md   Estados de pagamento e plano de integração com o Mercado Pago
```

As duas áreas são **aplicações separadas**, com build, porta e deploy independentes. Elas compartilham o domínio (`@cubo/core`) e a identidade visual (`@cubo/ui`), e conversam com a mesma API, onde as rotas também são separadas:

- `/api/public/*`: catálogo, disponibilidade, reserva, pagamento e cancelamento pelo cliente. Não expõe dados de outros clientes.
- `/api/admin/*`: exige sessão (`Authorization: Bearer`) e cobre dashboard, agenda, pagamentos, estoque, insights, serviços e conteúdo.

## Rodando

Requer Node 22+.

```bash
npm install
npm run dev          # API + site + painel
# ou separadamente:
npm run dev:api
npm run dev:site
npm run dev:admin
```

- Painel: `admin@cubo.com` / `cubo123` (configurável por `CUBO_ADMIN_EMAIL` e `CUBO_ADMIN_PASSWORD`).
- Os dados ficam em `apps/api/data/db.json`, gerado na primeira execução com cerca de 60 dias de histórico. Para recriá-lo, rode `npm run seed -w @cubo/api`.

## Deploy (um container)

Em produção, um único processo Node atende tudo:

| Caminho   | O quê                                   |
|-----------|-----------------------------------------|
| `/`       | Site do cliente (build de `apps/site`)  |
| `/admin`  | Painel (build de `apps/admin`)          |
| `/api/*`  | API                                     |

```bash
npm ci && npm run build   # gera apps/site/dist e apps/admin/dist
npm start                 # sobe a API servindo os dois builds
```

Ou com o `Dockerfile` da raiz (`docker build -t cubo . && docker run -p 3333:3333 cubo`). O health check fica em `/api/health`.

### Variáveis de ambiente

| Variável              | Padrão                     | Uso                                                   |
|-----------------------|----------------------------|-------------------------------------------------------|
| `PORT`                | `3333`                     | Porta HTTP                                            |
| `HOST`                | todas as interfaces        | Endereço de escuta                                    |
| `CUBO_ADMIN_EMAIL`    | `admin@cubo.com`           | Login do painel                                       |
| `CUBO_ADMIN_PASSWORD` | `cubo123`                  | Senha do painel. **Defina em produção**: sem ela, o log mostra um aviso |
| `CUBO_DB`             | `apps/api/data/db.json`    | Arquivo de dados. Aponte para um volume persistente   |
| `CUBO_SITE_DIST`      | `apps/site/dist`           | Build do site                                         |
| `CUBO_ADMIN_DIST`     | `apps/admin/dist`          | Build do painel                                       |
| `VITE_SITE_URL`       | `/` (dev: `localhost:5173`) | Link "Ver site" no painel, lido no build             |

Os dados ficam num arquivo JSON. Sem volume em `CUBO_DB` (no container, `/app/apps/api/data`), eles voltam ao seed a cada deploy.

## Área do cliente (`apps/site`)

- Home com apresentação, diferenciais, catálogo de serviços (duração e preço) e equipe.
- Agendamento em etapas: serviço → profissional (ou sem preferência) → data e horário → dados → pagamento.
- Pagamento simulado com Pix (código copia e cola e confirmação), cartão (final 0002 recusa e final 0003 fica em análise) ou no salão, conforme as regras do estabelecimento.
- Página da reserva com status, pagamento, nova tentativa após recusa, cancelamento dentro do prazo e arquivo `.ics`.
- Consulta da reserva pelo código.

## Painel (`apps/admin`)

- **Visão geral:** agenda do dia, próximo atendimento, faturamento, ticket médio, ocupação, serviços mais realizados e alertas.
- **Agenda:** visões de dia (por profissional), semana e mês. Permite criar, confirmar, concluir, reagendar e cancelar (com estorno automático), além de filtrar e buscar.
- **Pagamentos:** filtros por status, histórico de cada transação e ações permitidas pela máquina de estados.
- **Estoque:** produtos e insumos, entradas, saídas e ajustes, alerta de estoque baixo e histórico.
- **Insights:** período livre comparado ao anterior, evolução do faturamento, serviços mais vendidos, desempenho por profissional e ocupação.
- **Site:** serviços (preço, duração, profissionais e visibilidade), textos institucionais e regras de pagamento.

## Scripts

| Comando             | O que faz                         |
|---------------------|-----------------------------------|
| `npm run typecheck` | Checa os tipos de todos os pacotes |
| `npm test`          | Testes do domínio (`@cubo/core`)  |
| `npm run build`     | Build de produção do site e do painel |

## Próximas etapas

1. Integração real com o Mercado Pago (ver `docs/pagamentos.md`).
2. Notificações por e-mail e WhatsApp (ponto de extensão em `apps/api/src/notify.ts`).
3. Banco de dados real no lugar do JSON e autenticação com usuários e perfis.
