# Fluxo de trabalho — openGym

Como uma mudança sai da máquina e chega à `main`. É a fonte da verdade do processo; o `CLAUDE.md`
aponta para cá.

## Branches

- Uma branch curta por tarefa, criada a partir da `main` atualizada.
- Nomes: `<tipo>/<escopo-curto>`, por exemplo `feat/api-document-store` ou `docs/project-foundation`.
- Nunca commite direto na `main`.

## Commits

- Conventional Commits em inglês: `type(scope): resumo no imperativo`, até 72 caracteres.
- Tipos: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `revert`.
- Sem linha de coautoria. O autor é o dono.
- Commit pequeno, uma intenção por commit.
- Commit, push e PR só quando o dono pedir.

## Gate local (antes de qualquer push)

Na pasta `api/`:
1. `npm run typecheck`
2. `npm run test:ts`
3. `npm test` (suíte JavaScript antiga)

Na pasta `frontend/`:
4. `npm run build`
5. `npm test`

Mostre a saída real. Se um passo falhar, corrija e rode o gate de novo. Não pule passo para passar.

## Gate remoto (GitHub Actions)

`.github/workflows/ci.yml` roda em todo PR e em todo push para `main`. Jobs `api`, `web`, `next`, `schema`, `audit`, `lint` e `secrets`; `api` e `web` repetem o
gate local. Um PR só é considerado pronto com todos verdes.

Falhas que já existiam no upstream (17 na suíte JavaScript da API e 24 nos testes do front, no
Windows) podem continuar vermelhas. Até serem resolvidas, registre no PR quais falhas são antigas.

## Merge

- Merge automático por squash (ADR-008): o GitHub faz o merge quando os checks obrigatórios (`api`, `web`, `next`, `schema`, `secrets`, `audit (api)`, `audit (frontend)`, `audit (next)`, `lint (api)`, `lint (frontend)` e `lint (next)`) ficam verdes e a branch está atualizada com a `main`.
- Ao abrir o PR, ligue o merge automático com o seu login: `gh pr merge <n> --auto --squash`.
- O título do PR vira a mensagem do commit de squash. Escreva o título em Conventional Commits.
- Sem aprovação de review (projeto de um só dono). Quem abre o PR é o dono que pediu.
- Não faça merge manual de PR com CI verde.
- Se o CI falhar, o merge não acontece. Corrija na mesma branch e o CI roda de novo.
- Migração de banco (quando existir): PR próprio, nunca junto com outras mudanças, aprovado pelo dono.

## Deploy

A Vercel constrói a produção a cada merge na `main`, mas só aponta o domínio para ela depois que os
11 checks do CI passam no commit da `main` (Deployment Checks, em Settings > Build and Deployment).
Se um check falhar, o site continua na versão anterior. Job renomeado ou novo: atualize a lista lá e
na regra da `main`. Migrações não são aplicadas pelo deploy.

**Voltar atrás:** na página do deploy anterior, use "Instant Rollback" (no plano Hobby, só o
imediatamente anterior) e corrija com um PR. Depois do rollback a publicação automática fica parada
até um "Promote". **Publicar com check vermelho:** botão "Force Promote", só em emergência.

## Migrações de banco (quando existirem)

1. PR de migração sozinho, com o SQL gerado por `drizzle-kit`, sem mudança de código.
2. Backup do Neon antes de aplicar (branch do banco no Neon).
3. Aplicação só com aprovação do dono.
4. Depois, o PR de código que usa a coluna nova.

## Versões

- Semantic Versioning, `MAJOR.MINOR.PATCH`. A versão fica em `api/package.json` e `frontend/package.json`.
- Até `1.0.0`, mudança incompatível sobe `MINOR`.
- Registro de mudanças em `CHANGELOG.md` (o do upstream ainda está lá; o novo começa em
  `## Não lançado`).

## Paradas obrigatórias

Pare e espere o dono confirmar antes de:

- Qualquer comando destrutivo: apagar repositório, apagar branch remota, `push --force`, apagar
  banco, `rm -rf`, `DROP`, `TRUNCATE`.
- Enviar código para o GitHub ou criar PR.
- Criar conta, token ou projeto em serviço externo (Vercel, Neon).
- Ambiguidade de produto ou regra de negócio: registre em `DECISIONS.md` > Pendente.

## Definição de pronto

- Teste escrito antes, visto falhando pelo motivo certo, depois passando.
- Gate local verde com a saída mostrada.
- Documentação atualizada se a regra ou a decisão mudou.
- Item marcado em `docs/BACKLOG.md`.

## Tamanho do PR

- Até cerca de 300 linhas de código por PR, sem contar testes, arquivos gerados (migrações do Drizzle, lockfile) e documentos.
- Um PR faz uma coisa. Código, ADR e backlog entram em commits separados do mesmo PR, ou em PRs separados se o ADR for grande.
- Arquivos gerados vão num commit só deles, para o revisor poder pular.
- Se a tarefa passar do limite, quebre em fatias que se sustentam sozinhas: cada uma com teste e sem deixar o `main` quebrado.
- Não deixe código sem uso "para depois". Se não tem chamador nem teste, fica fora do PR.
