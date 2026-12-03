# Registro de decisões de arquitetura (ADR) — openGym

Decisões técnicas e de processo. Cada ADR tem contexto, decisão e consequências. Regras de
comportamento ficam em `DECISIONS.md` (raiz). Novo ADR: próximo número, status `Proposto`
até o dono aprovar.

Formato: `ADR-NNN`. Não crie outra pasta de ADR.

---

## ADR-001: Projeto próprio a partir do openGym, histórico reiniciado

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: O dono quer um projeto próprio, sem ligação com o histórico do autor original, e
  que continue sob AGPL-3.0 porque o código parte do upstream.
- **Decisão**: O repositório `RafalauriSantos/opengym` (público) começa com um commit base que é
  a cópia do upstream v1.4.5 (`e4a68a94c`), citando a origem. Não existe remote `upstream` na
  máquina do dono. `LICENSE` e `NOTICE.md` ficam no repositório.
- **Consequências**:
  - *Positivo*: histórico limpo e só com commits do dono.
  - *Negativo*: mudanças do autor não chegam sozinhas. Cada uma precisa ser trazida à mão.
  - A AGPL continua valendo para o código de origem e para as modificações distribuídas ou
    oferecidas pela rede.

## ADR-002: Alvo de hospedagem: Vercel + Neon Postgres

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: Não há orçamento para VPS. O código atual grava JSON em disco, o que não roda na
  Vercel. O dono já usa Vercel e Neon no Meu Comércio.
- **Decisão**: Hospedar site e API na Vercel. Persistir no Neon Postgres, provisionado pelo
  Marketplace da Vercel.
- **Consequências**:
  - Exige reescrever a camada de dados (ver ADR-004) e o modo de execução do servidor.
  - O Dockerfile e o `docker-compose.yml` do upstream deixam de ser o caminho de produção.
  - Não há disco persistente. Uploads (fotos, vídeos) vão para o Vercel Blob.

## ADR-003: TypeScript com migração incremental

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: O código da API é JavaScript (cerca de 44 mil linhas). Converter tudo de uma vez
  atrasa a entrega. O Meu Comércio já usa TypeScript.
- **Decisão**: TypeScript na API com `allowJs: true`. Código novo nasce em `api/src/*.ts`. O código
  antigo migra por módulo. `checkJs` fica desligado enquanto houver JavaScript.
- **Consequências**: Dois tipos de arquivo convivem por um tempo. A migração de cada módulo tem
  que ter testes antes.

## ADR-004: Persistência inicial como documentos JSONB, normalizar depois

- **Data**: 2026-11-24
- **Status**: Aceito (implementado em `api/src/db/`)
- **Contexto**: Os arquivos JSON (`db.json`, `state-<usuário>.json`) são reescritos inteiros. Trocar
  tudo por tabelas normalizadas de uma vez é um risco grande.
- **Decisão**: Primeiro uma tabela `documents(key, value jsonb, updated_at)` com a forma dos arquivos
  atuais. Depois, entidade por entidade, para tabelas próprias. Acesso via Drizzle, em
  `api/src/db/docstore.ts`.
- **Consequências**:
  - Migração rápida, com o mesmo formato de dado.
  - Consultas dentro do JSON ficam lentas e difíceis. Isso deve ser resolvido ao normalizar.
  - Cada registro é uma linha. Duas escritas simultâneas no mesmo registro não são protegidas
    ainda. Trate isso antes de ter mais de um dispositivo escrevendo ao mesmo tempo.

## ADR-005: Testes com Vitest e PGlite

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: Os testes de banco não devem depender de um servidor externo nem de Docker.
- **Decisão**: Vitest para o código TypeScript. PGlite (Postgres em WebAssembly) para o banco nos
  testes. A suíte JavaScript antiga continua com `node --test`.
- **Consequências**: O comportamento do PGlite e do Neon pode diferir em detalhes. Testes de
  integração com Neon virão quando o banco existir.

## ADR-006: CI próprio, sem workflows do upstream

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: Os workflows do upstream publicam imagens, espelham para o GitLab do autor e abrem
  PRs de dependências. Nada disso serve ao projeto pessoal.
- **Decisão**: Um único workflow, `.github/workflows/ci.yml`, com os jobs `api` (typecheck, testes
  TypeScript, suíte JavaScript) e `web` (build e testes do front). Dependabot e Renovate
  desligados. Os workflows do upstream foram removidos.
- **Consequências**: Não há publicação automática. Deploy na Vercel fica para depois, ao criar
  o projeto lá.

## ADR-007: Repositório público

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: O dono aceitou que o repositório fique público.
- **Decisão**: `RafalauriSantos/opengym` é público. Segredos ficam fora do Git (`.env`, `data/`).
- **Consequências**: Qualquer commit vira público. Nenhum segredo, dado pessoal ou arquivo local
  entra no histórico. `AUDITORIA.md` fica só na máquina.

## ADR-008: Merge automático por squash quando o CI estiver verde

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: O dono quer que cada PR passe pelo CI e entre na `main` sem clique manual. Hoje não
  há deploy automático, então o risco do merge é baixo. Isso muda quando houver deploy.
- **Decisão**: Na `main` vale uma regra (ruleset `main protection`) que exige: PR para entrar,
  só squash, os checks `api`, `web`, `next`, `schema`, `secrets`, `audit (api)`, `audit (frontend)`, `audit (next)`, `lint (api)`, `lint (frontend)` e `lint (next)` verdes e a branch atualizada. Auto-merge está ligado no
  repositório, e quem abre o PR o marca com `gh pr merge --auto --squash` usando o próprio login. Um
  workflow não faz isso: merge feito com o `GITHUB_TOKEN` não dispara o CI de `push` na `main`
  (corrigido em 2026-12-03, quando o `automerge.yml` foi removido). Branches são apagadas depois do
  merge. Sem aprovação de review, porque o projeto tem um dono só.
- **Consequências**:
  - *Positivo*: o caminho é um PR e um CI verde, sem passo manual.
  - *Negativo*: qualquer código que passe nos checks entra na `main`. Quando houver deploy
    automático, esta decisão deve ser revista.
  - Esses checks precisam rodar em todo PR. Se um job for removido ou renomeado, a
    regra precisa ser atualizada junto.

## ADR-009: Next.js no lugar do Vite

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: O alvo é a Vercel, e o dono já usa Next.js (App Router) no Meu Comércio.
- **Decisão**: O front e as rotas de API passam para Next.js com App Router. Rotas em
  `src/app/api/**/route.ts`, mantendo as mesmas URLs e o mesmo JSON. Telas e `lib/` são portados
  sem reescrita.
- **Consequências**:
  - Exige migrar tela por tela, com testes de contrato da API antes de trocar o servidor.
  - O app de celular (Capacitor) fica congelado até o site estar no ar (ADR-012).

## ADR-010: Multitenant com tenant_id e uma única camada de acesso

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: Cada conta precisa ficar isolada das outras. Filtro espalhado pelas rotas é o
  risco que o servidor atual tem hoje.
- **Decisão**:
  - Toda tabela de dados tem `tenant_id`. Chaves e FKs são compostas `(tenant_id, id)`, então uma
    FK não cruza contas.
  - Todo acesso passa por `forTenant(tenantId)`. O cliente do banco não é exportado para fora de
    `src/shared/db`.
  - O `tenantId` vem só da sessão no servidor, nunca do corpo, da URL ou de header.
  - Teste de isolamento com duas contas, e teste que falha se uma tabela nova não tiver `tenant_id`.
  - Exceção: o catálogo de exercícios é global e só de leitura.
  - RLS do Postgres entra depois, como reforço. O driver HTTP do Neon não mantém a variável de
    sessão entre requisições.
- **Consequências**: Mais disciplina no código. Qualquer tabela nova precisa do `tenant_id`.

## ADR-011: Sincronização por documento; tabelas são derivadas

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: O app funciona offline e mescla os dados entre aparelhos no cliente
  (`frontend/src/lib/sync-merge.js`). Mudar o protocolo junto com o servidor dobra o risco.
- **Decisão**: O documento inteiro continua sendo a fonte da verdade, guardado em
  `sync_documents` com dono, revisão e carimbos. As tabelas normalizadas de treino são derivadas
  na escrita. O merge no cliente e os testes de sync ficam como estão.
- **Consequências**:
  - Migração segura, com dual-run para comparar as duas gravações antes de desligar o arquivo.
  - Tabelas derivadas precisam ser recalculadas quando o documento muda.
  - Um documento grande por conta é o limite prático. Revisar quando for um problema real.

## ADR-012: Escopo do primeiro lançamento

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: O dono quer uma base robusta, construída em degraus.
- **Decisão**:
  - Modelo de dados completo desde já. Código só para o núcleo: login por passkey, perfil, rotinas,
    sessões, progresso e sincronização.
  - Uma pessoa por conta. Grupos (família, academia) ficam para depois.
  - Só passkey. Senha, e-mail e login externo ficam para depois.
  - Lembretes de push adiados, até decidir entre plano pago da Vercel ou agendador externo.
  - Admin e convites ficam para depois.
  - App de celular congelado até o site estar no ar.
  - Backup pelo Neon, com retenção de 30 dias.
  - Depois do núcleo, um de cada vez: coach de IA, integrações (Strava, webhooks), relógios e
    treinadores. Cada um com o próprio ADR.
- **Consequências**: O primeiro lançamento é menor. Os itens adiados não são esquecidos: estão no
  `docs/BACKLOG.md`.

## ADR-013: Registros de treino são marcados como apagados, não apagados fisicamente

- **Data**: 2026-11-24
- **Status**: Aceito
- **Contexto**: Histórico de treino é difícil de recuperar se apagado por engano.
- **Decisão**: Treinos, sessões e medidas ganham `deleted_at`. Apagar marca a data, e as consultas
  do app ignoram essas linhas. Exclusão física só por ação explícita do dono, fora do app.
- **Consequências**: Mais cuidado nas consultas, que precisam filtrar `deleted_at`. Um teste deve
  garantir que nenhuma consulta esquece esse filtro.

## ADR-014: Next.js mounts the Vite app as it is, through a bridge

- **Data**: 2026-12-02
- **Status**: Aceito (fatia 1 da fase B3)
- **Contexto**: Trocar o Vite pelo Next de uma vez é arriscado. A fatia 1 precisa provar que o Next consegue montar o app atual.
- **Decisão**: `next/src/app/shell.tsx` importa `../../../frontend/src/main.jsx` por caminho, dentro de um `useEffect`, no navegador. Nenhum arquivo do `frontend/` foi movido ou copiado. `layout.tsx` copia o `<head>` e o `#boot` do `frontend/index.html`, como texto.
- **Consequências**:
  - Temporário. Sai quando as telas forem portadas para `next/src/app/` (fase B3, próximos itens), e então `shell.tsx` e o import do `main.jsx` são apagados.
  - O `lang` do `<html>` fica `en`, como no `index.html`. `suppressHydrationWarning` cobre a troca de `lang`/`dir` pelo script inline.
  - Dois riscos ficam documentados: o `main.jsx` monta no `#root` ao ser importado (um Fast Refresh remonta), e uma navegação de volta para `/` não reexecuta o módulo.

## ADR-015: Mapa explícito de idiomas no lugar de import.meta.glob

- **Data**: 2026-12-02
- **Status**: Aceito
- **Contexto**: O `import.meta.glob` do Vite não existe no Next. Quatro conjuntos de idiomas dependem dele.
- **Decisão**: `frontend/src/lib/i18n-packs.js` é um mapa escrito à mão, com um `import()` por arquivo, nas mesmas chaves que o glob usava. `i18n-packs.test.js` falha se um arquivo novo não tiver linha no mapa, se sobrar uma linha sem arquivo, ou se uma chave tiver erro de digitação.
- **Consequências**:
  - Cada idioma novo precisa de uma linha no mapa. O teste avisa, mas não gera a linha sozinho.
  - Quando o Vite sair, `import.meta.glob` deixa de ser necessário e o mapa pode virar imports simples ou um passo de build.

## ADR-016: Variáveis do Vite (import.meta.env) definidas no Next, sem mudar o Vite

- **Data**: 2026-12-02
- **Status**: Aceito
- **Contexto**: `frontend/src/lib/demo.js` e `mobile.js` leem `import.meta.env.VITE_DEMO` e `VITE_MOBILE` sem guarda. No Next, `import.meta.env` é indefinido e isso lança erro. Trocar a leitura por `(import.meta.env || {}).X` quebrou a substituição estática do Vite, e o trecho do demo passou a sair no build normal. A revisão de código pegou esse efeito.
- **Decisão**: As três leituras do Vite voltam à forma original. No `next/next.config.ts`, `compiler.define` troca `import.meta.env.VITE_DEMO` e `import.meta.env.VITE_MOBILE` por `undefined`. Verificado: o build do Vite não tem mais `VITE_DEMO`, e o build do Next não tem a string.
- **Consequências**:
  - Se o frontend passar a ler outra variável `VITE_*` sem guarda, o Next precisa de uma nova linha em `define`. Hoje as leituras com `import.meta.env || {}` ou `?.` já são seguras.
  - Observado, não resolvido: o chunk `demoSeed` aparece no build do Vite. Ele vem de um `import()` em `useStore.js` (`resetDemo`), que não passa pela guarda `DEMO`. Não comparei com um build da `main`, então ainda não sei se o chunk já existia antes desta fatia.

## ADR-017: Alias de React e turbopack.root na raiz do repositório

- **Data**: 2026-12-02
- **Status**: Aceito (temporário)
- **Contexto**: `frontend/` importa `api/coach/core`, fora da pasta `next/`. O Next recusa resolver arquivos fora da própria raiz. Além disso, `frontend/node_modules` tem uma cópia de React que pode duplicar hooks.
- **Decisão**: `turbopack.root` aponta para a raiz do repositório. `resolveAlias` força `react` e `react-dom` a usarem a cópia de `next/node_modules`.
- **Consequências**:
  - O deploy na Vercel precisa enxergar a raiz inteira do repositório. É uma configuração a conferir quando o projeto for ligado.
  - Os dois `package.json` pedem `^19.3.1`. Se divergirem, o alias esconde a diferença. Some quando o código for movido para `next/`.

## ADR-018: Cabeçalhos de segurança parciais; CSP completo depois

- **Data**: 2026-12-02
- **Status**: Aceito (parcial)
- **Contexto**: O app antigo tinha uma CSP em `web/Dockerfile`. O `next/` não tinha nenhuma.
- **Decisão**: `next.config.ts` manda `Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'` e `X-Content-Type-Options: nosniff`. A política de scripts (`script-src`) fica de fora, porque o Next põe scripts inline de hidratação e exige nonce.
- **Consequências**: Clickjacking e sniffing já estão cobertos. Falta a política de scripts com nonce, como próximo item da fase B3.
- **Pendência**: o `next/public/sw.js` é uma cópia sem os marcadores `__BUILD__` e `__LAZY__`, e o `precache` dele busca `index.html`, que o Next não serve. A instalação falha em silêncio e o app funciona sem offline. Não bloqueia, mas precisa de um item próprio antes de o SW valer.

## ADR-019: Sessão sem estado, assinada, com tenant, em api/src/modules/identity

- **Data**: 2026-12-03
- **Status**: Aceito (PR 1 do item "Sessão, cookie e CSRF" da fase C)
- **Contexto**: O servidor antigo guarda a lógica de sessão em `api/server.js` e lê o segredo de um arquivo. Na Vercel não há disco, e cada requisição pode cair numa instância diferente.
- **Decisão**:
  - O domínio é puro e fica em `api/src/modules/identity/` (`session.ts`, `cookie.ts`, `csrf.ts`, `ports.ts`), sem importar Next nem banco. O banco entra por uma porta (`SessionStore`). O Next importa por caminho.
  - Formato do token: `tenantId:uid:exp:sv:kind[:at]`, assinado com HMAC-SHA256. `tenantId` e `uid` vêm só do token assinado, nunca do corpo, da URL ou de header. O formato sempre traz `sv` e `kind`; token sem um deles é recusado.
  - `tenantId`, `uid` e `kind` só aceitam `[A-Za-z0-9_-]` (e `c` ou `b` para o tipo).
  - O segredo vem de variável de ambiente, com mínimo de 32 caracteres. Sem ele, o código falha; não gera chave.
  - Sair de todos os aparelhos é incrementar `sv`, que ficará numa coluna de `users` (migração no PR seguinte).
  - Cookie `__Host-gymsid`, `Secure`, `HttpOnly`, `Path=/`, sem `Domain`, `SameSite=Lax` (parâmetro). O cookie legado `gymsid` não foi portado.
  - CSRF: `Sec-Fetch-Site` primeiro (`same-origin` e `none` passam); sem ele, `Origin` deve bater, e `Origin` vazio é recusado. O atalho do Bearer não vale nas rotas de login e passkey (`noBearerKeys`).
- **Consequências**:
  - Corte único: sessões do servidor antigo não valem no Next. Os dois formatos não devem compartilhar o mesmo segredo.
  - Quem chamar `csrfOk` com `bearerAuthenticates` só deve passar `true` quando a sessão veio do Bearer e não há cookie junto.
  - Quando `Sec-Fetch-Site` e `Origin` faltam juntos (cliente que não é navegador), a requisição passa. É o mesmo comportamento do servidor antigo.
  - Sair de todos os aparelhos é só o incremento de `sv` (`bumpSessionVersion`). Quem chamar também precisa apagar pareamentos e vínculos de dispositivo, como o servidor antigo faz ao trocar a senha, e tratar `undefined` (usuário inexistente) como falha.
  - Decidido pelo dono (2026-12-03): desativar um usuário também incrementa `sv`, invalidando todas as sessões dele. Reativar não ressuscita sessões antigas; é preciso entrar de novo em cada aparelho. Isso difere do servidor antigo, que não incrementava `sv` ao desativar. A implementação entra junto com o recurso de desativar (ainda sem chamador).

## ADR-020: Imports sem extensão em api/src, e o Next lendo a sessão

- **Data**: 2026-12-03
- **Status**: Aceito (PR 3 do item "Sessão, cookie e CSRF" da fase C)
- **Contexto**: O Turbopack não resolve `./x.js` para `./x.ts`. A primeira solução foram dois apelidos de caminho no `next.config.ts`, mas eles trocam texto em todo o build, e `./schema.js` também existe dentro do `drizzle-orm`. Isso podia redirecionar o import errado e só quebrar em execução.
- **Decisão**:
  - `api/tsconfig.json` usa `module: ESNext` e `moduleResolution: Bundler`, e os imports relativos em `api/src` não levam `.js`. Os apelidos saíram.
  - `turbopack.resolveAlias` aponta `drizzle-orm` para a cópia de `next/node_modules`, para o código de `api/src` e o driver do Neon usarem uma só. O cast `as never` em `_lib/identity.ts` fica, porque os tipos ainda vêm de duas pastas.
  - `GET /api/me` devolve `{ user: { id, tenantId, name } }` (um subconjunto mínimo de `SessionUser` do `openapi.yaml`), 401 `{ error: "not signed in" }` e 500 `{ error: "server error" }`. Todas levam `Cache-Control: no-store` e `Vary: Cookie`, e a rota é `force-dynamic`.
  - O erro de uma resposta 500 vai para o log só com nome e mensagem truncada, nunca o cookie, o segredo ou a URL do banco.
  - O nome do cookie (`__Host-gymsid` ou `gymsid`) segue `NODE_ENV`: `next start` local usa o `__Host-`, e `next dev` usa o simples.
- **Consequências**:
  - O deploy precisa das variáveis `SESSION_SECRET` (mínimo 32 caracteres) e `DATABASE_URL` na Vercel. Sem elas, `/api/me` responde 500.
  - Há um teste de integração no Next contra o banco Neon de teste (pulado sem `DATABASE_URL_TEST`): cria conta e usuário, espera 200, incrementa a versão da sessão, espera 401 e apaga os dados.
  - Não está provado que só uma cópia do `drizzle-orm` entra no bundle. Só não achei referência à cópia de `api/node_modules` em `.next/server`.
  - Um `.js` novo em `api/src` volta a quebrar o build do Next; o CI tem o job `next` que pega isso.

## ADR-021: Login por passkey para várias contas, com cadastro fechado

- **Data**: 2026-12-03
- **Status**: Aceito (implementação em PRs: migração, desafios, login, cadastro, segundo passkey)
- **Contexto**: O dono quer a base pronta para várias pessoas. Hoje só ele pode criar conta, e o
  site é público.
- **Decisão**:
  - Cada cadastro cria seu próprio tenant, usuário e passkey, com ids aleatórios, num único
    comando SQL (o driver `neon-http` não tem transação).
  - No login a conta é descoberta pela credencial, então o id da credencial é único no banco todo.
    Essa consulta por id é a única leitura sem tenant, exceção ao ADR-010.
  - `auth_challenges` passa a ser tabela global: no login e no cadastro ainda não há conta. Ganha
    `kind` (um desafio de uma cerimônia não conclui outra) e vale 5 minutos, uma vez só
    (`DELETE ... RETURNING`).
  - Cadastro só com o código da env `SIGNUP_CODE` (32 a 40 caracteres), conferido nas duas etapas
    com comparação em tempo constante. Sem a env, 403.
  - `RP_ID` e `ORIGIN` vêm do ambiente, sem valor padrão. O `SIGNUP_CODE` de produção só é criado
    depois de escolhido o endereço final, porque o passkey fica preso a ele.
  - `userVerification: required` (biometria ou PIN): o passkey é o único fator.
  - Sem contador de tentativas no banco: código e assinaturas não são adivinháveis.
- **Login (rotas no Next)**:
  - `POST /api/login/options` (`{}`) devolve `{ cid, options }`. `POST /api/login/verify` (`{ cid, credential }`) devolve `{ user: { id, tenantId, name } }` e o cookie de sessão. Erros: 400 `challenge-expired`, 404 `unknown-credential`, 403 `disabled`, 400 `origin-mismatch` (com `expected`) e 400 sem código.
  - `POST /api/logout` (`{}`) sempre limpa o cookie. `POST /api/logout/all` (`{}`) exige sessão (401) e incrementa a versão da sessão.
  - Todas passam pelo guard de CSRF e exigem `Content-Type: application/json`. A sessão dura `SESSION_DAYS` (padrão 90), `SameSite=Lax`.
  - A chave pública é guardada em base64url dos bytes COSE; o cadastro tem de gravar igual.
  - Ainda sem registro de auditoria. `SESSION_SAMESITE` e o cookie legado não foram portados.
- **Consequências**:
  - Perder um passkey e removê-lo é manual até haver a tela (backlog).
  - A inundação das rotas `*/options` só é limitada pela limpeza de desafios vencidos; uma regra no
    firewall da Vercel fica pendente.
  - O ADR-020 cita um apelido do `drizzle-orm` no Turbopack que o PR #29 removeu: o Next e a API
    usam cada um a sua cópia.
