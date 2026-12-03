# Backlog — openGym

**Objetivo:** o openGym roda nativamente na Vercel, com Neon como banco de dados, em Next.js
e TypeScript, com contas isoladas (multitenant).

Um item por PR. Marque `[x]` quando o item estiver mergeado na `main`. Cada fase segue o
ADR-012 (escopo) e o ADR-009 (Next.js). Itens sem decisão ficam em `DECISIONS.md` > Pendente.

## Fase 0 — Base (feito)

- [x] Repositório próprio com histórico base do openGym v1.4.5 (ADR-001)
- [x] TypeScript na API com `allowJs` (ADR-003)
- [x] Camada de documentos em Postgres, com testes (ADR-004, ADR-005)
- [x] CI próprio e merge automático por squash (ADR-006, ADR-008)
- [x] Documentos do projeto (`CLAUDE.md`, `DECISIONS.md`, `docs/`)

## Fase 0.5 — Correções da auditoria (antes de ligar `api/src/db` ao servidor)

- [x] Gravação com checagem de revisão: `put` só grava se a revisão ainda for a esperada; senão responde 409. Teste com duas gravações em paralelo (auditoria 1)
- [ ] Desafios de passkey, códigos de pareamento e limites de tentativas saem da memória e vão para o banco, com validade (auditoria 2)
- [x] Segredo da sessão: recusar arquivo vazio ou com menos de 32 caracteres, ou gravar de forma atômica (auditoria 3)
- [x] `docker-compose.yml` sem imagens do autor original: usar `build:` ou apagar o arquivo (auditoria 4)
- [x] Apagar `cloudflare/`, que é do homelab do autor (auditoria 5)
- [ ] Teste do limite de 5 MB no sincronismo e plano para treinos em tabela própria (auditoria 6)
- [x] `put(chave, undefined)` lança erro, com teste (auditoria 7)
- [x] `.dev-team/` no `.gitignore` (auditoria 8)
- [ ] Depois: `saveDb` sem indentação (auditoria 9) e `clean()` recusando ids alterados (auditoria 10)

## Fase A — Fundação (ninguém sente)

- [x] Drizzle: `drizzle.config.ts` e a primeira migração gerada para `documents`, no lugar do DDL manual
- [ ] Banco Neon de teste e teste de integração (pulado sem a URL)
- [x] Schema de contas e identidade: `tenants`, `users`, `passkey_credentials`, `auth_challenges`, `audit_log`, com `tenant_id` e FKs compostas (ADR-010)
- [x] `forTenant(tenantId)` e testes de isolamento entre duas contas, mais o teste que falha se uma tabela não tiver `tenant_id`

## Fase B — Next.js no lugar do Vite (comportamento igual)

- [ ] App Next (App Router) ao lado do `frontend/`, com página de teste e `GET /api/health`
- [ ] Testes de contrato da API, derivados de `api/openapi.yaml` e de `frontend/src/lib/api*.test.js`, rodando contra o servidor atual
- [ ] Shell do `App.jsx` e rotas portados, tela por tela, em PRs pequenos (só mover, sem reescrever)
- [ ] Mesmo resultado nos testes de contrato contra o servidor novo

## Fase B2 — Front em TypeScript (depois da Fase B, para não misturar com o port)

- [ ] Converter `frontend/src` de `.js`/`.jsx` para `.ts`/`.tsx`, módulo por módulo, começando por `lib/` (ADR-003)
- [ ] Typecheck do front no CI, com `strict` ligado nos arquivos já convertidos

## Fase C — API essencial em route handlers

- [ ] Sessão, cookie assinado e CSRF em `modules/identity` (ADR-019)
  - [x] PR 1: domínio puro com testes
  - [x] PR 2: migração com `session_version` e `disabled` em `users`, e o adaptador `SessionStore` sobre `forTenant`
  - [x] PR 3: `next/src/app/api/_lib/identity.ts` e `GET /api/me` (ADR-020)
  - [x] PR 4: sair de todos os aparelhos (`bumpSessionVersion`) e desativar usuário (`setDisabled` incrementa `sv`, ADR-019). Apagar pareamentos e vínculos de aparelho entra junto com essas tabelas.
- [ ] Registro e login por passkey, com desafios no banco (expirado, reutilizado e de outra conta testados)
  - [x] Desafios no banco (uso único, expirado), leitura de `RP_ID`/`ORIGIN` e guard das rotas de passkey (ADR-021)
  - [x] Login por passkey, sair e sair de todos os aparelhos, como rotas do Next (ADR-021)
  - [ ] Antes de ligar as rotas: regra de limite no firewall da Vercel para `*/options` (qualquer um grava desafios)
  - [ ] No segundo passkey: o desafio `add` confere conta, usuário e versão da sessão, com teste de outra conta e de "sair de todos" no meio
  - [ ] Índice em `auth_challenges.expires_at` (migração própria)
- [ ] Pareamento de dispositivo, com códigos no banco e uso único
- [ ] Sincronização: `GET /api/data`, `GET /api/data/rev`, `PUT /api/data` sobre `sync_documents` (ADR-011), com teste de conflito e de isolamento entre contas
- [ ] Dual-run: gravar nos dois lugares e comparar
- [ ] Importador de `db.json` e `state-*.json`, só se houver dados reais (ver ADR-012)
- [ ] Desligar `server.js` e `durable.js`

## Fase D — Treino normalizado (só com o app estável)

- [ ] Tabelas de rotinas, sessões, séries e medidas, derivadas do documento na escrita
- [ ] `deleted_at` em treinos, sessões e medidas, com teste de que nenhuma consulta esquece o filtro (ADR-013)
- [ ] Telas de progresso lendo das tabelas, com o mesmo resultado do cálculo atual

## Fase E — Arquivos e agendamento

- [ ] Fotos e vídeos de exercícios próprios no Vercel Blob, com limite testado
- [ ] Limpeza periódica por Vercel Cron (plano a decidir)

## Fase F — Deploy e endurecimento

- [ ] Projeto na Vercel ligado ao repositório, com domínio HTTPS (passkey exige)
- [ ] Guia de rollback em `docs/ROLLBACK.md`
- [ ] RLS no Postgres como reforço do isolamento (ADR-010)
- [ ] Falhas antigas das suítes resolvidas ou documentadas
- [ ] Lint configurado

## Depois, um por vez (cada um com seu ADR)

- [ ] Lembretes de push (decidir plano da Vercel ou agendador externo)
- [ ] App de celular (Capacitor), depois que o site estiver no ar
- [ ] Coach de IA
- [ ] Integrações: Strava, webhooks
- [ ] Relógios: Zepp, Garmin, Apple Watch, Wear OS
- [ ] Admin e convites
- [ ] Contas em grupo (família, academia)

## Fase B3 — Pendências da troca do shell (depois da fatia 1)

- [ ] Portar `App.jsx` e as rotas para `next/src/app/`, tela por tela, e apagar `shell.tsx` e o import do `main.jsx` (ADR-014)
- [ ] Política de scripts com nonce no Next, completando a CSP (ADR-018)
- [ ] Service worker: carimbar `__BUILD__` e `__LAZY__` no build do Next e trocar o precache de `index.html` (ADR-018)
- [ ] Rota de mídia `/exercise-media` (hoje no plugin `catalogueMedia` do Vite)
- [ ] Umami e o restante do `index.html` que ainda não foi portado
- [ ] Confirmar se o chunk `demoSeed` já existia na `main` (ADR-016)
- [ ] Trocar o `(import.meta.env || {})` e o `import.meta.glob` restante quando o Vite sair (ADR-015)
