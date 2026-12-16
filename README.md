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
- Sem `DATABASE_URL`, os dados ficam em `apps/api/data/db.json`, gerado na primeira execução com cerca de 60 dias de histórico de demonstração. Para usar um MySQL local: `DATABASE_URL=mysql://usuário:senha@127.0.0.1:3306/cubo npm run dev:api`.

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
| `DATABASE_URL`        | —                          | Conexão MySQL (`mysql://usuário:senha@host:porta/banco`). Injetada pelo painel |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | — | Alternativa à `DATABASE_URL`, usada se ela não existir |
| `CUBO_DB`             | `apps/api/data/db.json`    | Arquivo JSON usado só quando não há MySQL configurado (desenvolvimento) |
| `CUBO_SITE_DIST`      | `apps/site/dist`           | Build do site                                         |
| `CUBO_ADMIN_DIST`     | `apps/admin/dist`          | Build do painel                                       |
| `VITE_SITE_URL`       | `/` (dev: `localhost:5173`) | Link "Ver site" no painel, lido no build             |

### Persistência

- **Com MySQL** (`DATABASE_URL` ou `DB_HOST` definidos): na subida, a API aplica as migrações (tabela `schema_migrations`) e, se o banco estiver vazio, grava a estrutura inicial. Com `NODE_ENV=production` ela traz só o catálogo do site do cliente (textos, categorias, serviços e a equipe que os atende, com horários), sem agendamentos, pagamentos nem estoque; o acesso ao painel vem de `CUBO_ADMIN_EMAIL`/`CUBO_ADMIN_PASSWORD`. Um banco de produção que já existe mas não tem nenhum serviço nem profissional também recebe o catálogo na subida; nada já cadastrado é sobrescrito. Fora de produção, grava os dados de demonstração. Cada entidade é uma tabela com colunas indexadas e o objeto completo em JSON. As sessões do painel também ficam no banco (só o hash do token), então ninguém é deslogado num deploy. A conexão usa TLS e, se o servidor não aceitar, cai para a chave pública do servidor.
- **Sem MySQL**: arquivo JSON em `CUBO_DB`, para desenvolvimento.

O domínio trabalha em memória e grava as mudanças antes de responder cada requisição, numa transação. Por isso, **rode uma única réplica**: duas instâncias teriam estados em memória diferentes.

Para recriar os dados de demonstração (apaga tudo): `npm run seed -w @cubo/api`. O comando é recusado com `NODE_ENV=production`.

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
3. Autenticação com usuários e perfis no lugar do login único do painel.
4. Consultas direto no MySQL, sem o modelo em memória, para permitir mais de uma réplica.
