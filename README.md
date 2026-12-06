# Finance Web

Aplicação web de gestão financeira pessoal. Frontend em React que consome uma API Java/Spring Boot planejada em repositório separado.

## Status

Fase 0 concluída: base do projeto, design system, testes e CI.

Fase 1 concluída: cliente HTTP, autenticação JWT com refresh em cookie HttpOnly, login, guarda de rotas e layout base.

Fase 2 concluída: navegação lateral, menu mobile, tema claro/escuro, marca e páginas "Em breve".

Próxima fase:

| Fase | Escopo                                |
| ---- | ------------------------------------- |
| F3   | Grupos de categorias e categorias     |
| F4   | Contas e cartões                      |
| F5   | Transações e transferências           |
| F6   | Despesas recorrentes e contas a pagar |
| F7   | Faturas de cartão                     |
| F8   | Dashboard e relatórios                |
| F9   | Hardening, E2E e build de produção    |

## Stack

- React 19 + TypeScript
- Vite
- React Router 7
- TanStack Query 5
- React Hook Form + Zod
- Tailwind CSS 4 + shadcn/ui
- Recharts
- Vitest + React Testing Library + MSW
- ESLint + Prettier

## Requisitos

- Node.js 24 ou superior
- npm 11 ou superior

## Instalação

```bash
npm install
cp .env.example .env
```

No Windows:

```powershell
Copy-Item .env.example .env
```

## Execução

```bash
npm run dev
```

Aplicação em `http://localhost:5173`.

Em desenvolvimento, requisições para `/api` são encaminhadas para `http://localhost:8080` pelo proxy do Vite. O proxy remove o prefixo `/api/v1`, porque o backend expõe `/auth`, `/persons` e `/accounts` na raiz. Também reescreve o `Path` do cookie de refresh de `/auth` para `/api/v1/auth`.

A API exige `FINANCE_JWT_SECRET` com pelo menos 32 bytes. Para autenticar em HTTP local, suba o backend com:

```text
FINANCE_JWT_SECRET=<segredo com 32+ bytes>
FINANCE_REFRESH_COOKIE=finance_refresh
FINANCE_REFRESH_COOKIE_SECURE=false
```

Não use o prefixo `__Secure-` quando `Secure=false`.

## Desenvolvimento sem backend

Para navegar pelas telas sem a API Java:

```bash
npm run dev:mock
```

Esse modo carrega `.env.mock` e ativa MSW no navegador. A sessão inicia autenticada com o usuário demo:

- E-mail: `ana@example.com`
- Senha: `secret`

O botão "Sair" encerra a sessão simulada. O login com as credenciais acima entra novamente. Recarregar a página restaura a sessão demo.

Os mocks ficam em `src/mocks/handlers.ts`. O service worker fica em `public/mockServiceWorker.js`. O modo só é ativado quando `import.meta.env.DEV` é verdadeiro e `VITE_ENABLE_MSW=true`. O build de produção não ativa mocks.

## Scripts

| Comando                | Descrição                         |
| ---------------------- | --------------------------------- |
| `npm run dev`          | Servidor de desenvolvimento       |
| `npm run dev:mock`     | Servidor dev com API simulada     |
| `npm run build`        | Typecheck e build de produção     |
| `npm run preview`      | Pré-visualização do build         |
| `npm run lint`         | ESLint                            |
| `npm run lint:fix`     | ESLint com correções              |
| `npm run typecheck`    | Verificação de tipos              |
| `npm test`             | Testes unitários e de componentes |
| `npm run test:watch`   | Testes em modo watch              |
| `npm run format`       | Prettier                          |
| `npm run format:check` | Verificação de formatação         |

## Estrutura

```text
src/
  app/            router, providers, navegação e layout
  components/     UI, layout, tabelas, formulários e gráficos
  features/       funcionalidades por domínio
  lib/            API, dinheiro, datas, queries e validação
  test/           configuração de testes
```

## Interface

- Marca: **Minhas Finanças**.
- Tema neutro minimalista, com verde para receitas e vermelho para despesas.
- Sidebar colapsável no desktop; a preferência fica em `localStorage`.
- Navegação inferior no mobile, com a opção "Mais" abrindo um menu completo.
- Tema segue o sistema na primeira visita e pode ser alternado manualmente.
- Áreas ainda não implementadas mostram uma página "Em breve".
- Textos em português pt-BR, sem camada de i18n.

## Contrato da API

O frontend consome a API REST em `/api/v1`. O backend real expõe as rotas na raiz; o proxy de desenvolvimento e o reverse proxy de produção devem remover o prefixo e reescrever o `Path` do cookie de refresh.

Premissas:

- Autenticação JWT no header `Authorization: Bearer`.
- Refresh token opaco em cookie `HttpOnly`.
- Valores monetários em centavos.
- Datas em ISO 8601.
- Tipos TypeScript serão gerados a partir do OpenAPI quando o contrato existir.

### Autenticação

| Método | Caminho         | Entrada                     | Sucesso                                |
| ------ | --------------- | --------------------------- | -------------------------------------- |
| POST   | `/auth/login`   | `{ login, password }`       | `200` + `TokenResponse` + `Set-Cookie` |
| POST   | `/auth/refresh` | Cookie + `X-Requested-With` | `200` + `TokenResponse` + `Set-Cookie` |
| POST   | `/auth/logout`  | Cookie + `X-Requested-With` | `204` + cookie limpo                   |

`TokenResponse`:

```json
{
  "accessToken": "...",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

O access token JWT dura 15 minutos e fica apenas em memória. O refresh token é `HttpOnly`, `SameSite=Strict`, com `Path=/auth` no backend e rotação a cada refresh. O navegador precisa enxergar esse caminho como `/api/v1/auth`.

Não existe `GET /auth/me`. Após login ou refresh, o frontend lê o `sub` do JWT e busca `GET /persons/{code}`. `PersonResponse` expõe `id`, `code`, `name` e `creationDate`; não expõe login nem e-mail. O campo de login do backend é `login`, não necessariamente um e-mail.

Erros de autenticação podem vir como `{"error":"unauthorized"}` ou corpo vazio, não como RFC 9457. O login mapeia as mensagens por status HTTP.

### Segurança de credenciais

- Login sempre por HTTPS em produção.
- Credenciais apenas no corpo JSON de `POST /auth/login`.
- Nunca enviar senha na URL, em logs ou em armazenamento local.
- Frontend guarda o access token apenas em memória.
- Refresh token nunca é lido pelo JavaScript; fica no cookie `HttpOnly`.
- Métodos mutáveis enviam `X-Requested-With: XMLHttpRequest`. Refresh e logout exigem esse header.
- Em desenvolvimento, HTTP é aceitável apenas em `localhost` e com `FINANCE_REFRESH_COOKIE_SECURE=false`.
- `SameSite=Strict` exige frontend e API no mesmo site em produção.

Riscos e débitos conhecidos do backend ficam em [`docs/BACKEND_RISKS.md`](docs/BACKEND_RISKS.md).

## Legado

O código anterior está preservado no commit inicial e na tag `legacy` do Git.
