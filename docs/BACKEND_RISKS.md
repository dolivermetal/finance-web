# Riscos e débitos do backend

> Registro mantido no repositório do frontend. Nenhuma alteração foi feita no backend.
>
> Fontes verificadas em 2026-12-05: `finance/docs/AUTH.md`, `finance/docs/PROJECT_CONTEXT.md` e o código em `finance-api/` e `finance-core/`.

## 1. Riscos de autenticação

| Severidade | Risco                                | Evidência                                              | Impacto                                            | Direção                                            |
| ---------- | ------------------------------------ | ------------------------------------------------------ | -------------------------------------------------- | -------------------------------------------------- |
| Alta       | Registro aberto                      | `POST /auth/register` é público                        | Qualquer pessoa cria conta e acessa a API          | Exigir convite, aprovação ou verificação de e-mail |
| Alta       | Sem autorização por dono             | Rotas protegidas só verificam autenticação             | Usuário autenticado lê e altera recursos de outros | Vincular recursos a `person` e checar por recurso  |
| Alta       | Sem rate limiting                    | `AuthController` não limita login, registro ou refresh | Força bruta de senha e abuso de refresh            | Limitar por IP e por login                         |
| Média      | Access token não revogável           | JWT stateless com TTL de 15 minutos                    | Token roubado funciona até expirar                 | Reduzir TTL ou adicionar denylist                  |
| Média      | Sem rotação de chave JWT             | Um único `security.jwt.secret`                         | Vazamento exige troca coordenada                   | Suportar múltiplos `kid` e rotação                 |
| Média      | Sem verificação de e-mail            | Login não prova posse do endereço                      | Contas com e-mail de terceiros                     | Adicionar fluxo de verificação                     |
| Média      | Sem bloqueio por tentativas          | Não há lockout nem auditoria de falhas                 | Senha fraca pode ser atacada online                | Adicionar lockout e auditoria                      |
| Média      | Sem Testcontainers                   | Testes de API usam H2 em memória                       | Divergências de PostgreSQL passam                  | Testar persistência contra PostgreSQL real         |
| Baixa      | Sem lista de sessões por dispositivo | Só existe hash do refresh token                        | Usuário não vê nem revoga sessões ativas           | Adicionar gerenciamento de sessões                 |
| Baixa      | Sem auditoria de eventos de auth     | Só há logs de aplicação                                | Difícil investigar login, falha e reuso            | Registrar eventos de autenticação                  |

Itens já mitigados pelo backend:

- Refresh token apenas em cookie `HttpOnly` e `SameSite=Strict`.
- Hash SHA-256 do refresh token no banco.
- Rotação estrita e revogação da família em reuso.
- CSRF por header obrigatório em refresh e logout.
- BCrypt com custo 12.
- Comparação com hash fictício para reduzir enumeração por tempo.
- Mensagens genéricas para credencial inválida.

## 2. Riscos de integração com o frontend

| Severidade | Risco                                                | Evidência                                                   | Impacto                                                       | Direção                                                                      |
| ---------- | ---------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Alta       | Backend não usa o prefixo `/api/v1`                  | Controllers mapeiam `/auth`, `/persons`, `/accounts`        | Frontend recebe `404` sem rewrite no proxy                    | Rewrite no proxy de desenvolvimento e produção, ou padronizar prefixo na API |
| Alta       | Cookie de refresh usa `Path=/auth`                   | `RefreshCookieService` e `application.yml`                  | Com API em `/api/v1/auth`, o navegador não envia o cookie     | Reescrever `Set-Cookie` no proxy ou tornar o path configurável               |
| Média      | `Secure=true` por padrão                             | `FINANCE_REFRESH_COOKIE_SECURE:true`                        | Cookie não é gravado em HTTP local                            | Usar `false` e nome sem `__Secure-` em desenvolvimento                       |
| Média      | `SameSite=Strict`                                    | `RefreshCookieService`                                      | Refresh falha se frontend e API estiverem em sites diferentes | Servir API e frontend no mesmo site ou revisar `SameSite`                    |
| Média      | Falta `GET /auth/me`                                 | Nenhum endpoint devolve o usuário autenticado               | Frontend decodifica `sub` do JWT e busca `/persons/{code}`    | Adicionar endpoint de sessão com nome e login                                |
| Média      | `PersonResponse` não tem login/e-mail                | `PersonResponse` expõe `id`, `code`, `name`, `creationDate` | Após reload o frontend não exibe o login                      | Incluir login no endpoint de sessão                                          |
| Média      | Refresh com rotação estrita e reuso revoga a família | `AuthService.refresh`                                       | Duas renovações concorrentes podem derrubar a sessão          | Coordenar refresh entre abas; evitar refresh paralelo                        |
| Média      | Erros de auth não seguem RFC 9457                    | `401` com `{"error":"unauthorized"}` ou corpo vazio         | Cliente perde detalhe do erro                                 | Padronizar Problem Details também em `/auth/*`                               |
| Baixa      | CORS padrão aponta para `http://localhost:3000`      | `security.cors.allowed-origins`                             | Frontend em `:5173` falha sem proxy ou configuração           | Configurar `FINANCE_ALLOWED_ORIGINS`                                         |
| Baixa      | Registro não autentica automaticamente               | `POST /auth/register` devolve só `PersonResponse`           | Cliente precisa chamar login depois                           | Manter fluxo explícito ou devolver tokens                                    |
| Baixa      | Login aceita qualquer string                         | `AuthService.normalizeLogin` valida tamanho, não formato    | Formulário de e-mail do frontend é mais restritivo            | Definir se login é e-mail ou identificador livre                             |

## 3. Débitos gerais do backend

| Severidade | Débito                                                        | Evidência                                       | Impacto                                               | Direção                                      |
| ---------- | ------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------- | -------------------------------------------- |
| Alta       | Sem Flyway/Liquibase                                          | Migrações SQL manuais                           | Schema diverge e aplicação depende de execução manual | Adotar migração versionada                   |
| Alta       | `V1_create.sql` é destrutivo                                  | Script começa com `drop table if exists`        | Perda de dados se executado por engano                | Separar reset de migração                    |
| Média      | `GET /outbox/{id}` não devolve `404`                          | `EntityNotFoundException` cai no catch genérico | Cliente recebe `500` para recurso inexistente         | Mapear exceção para `404`                    |
| Média      | `OutboxResponse.integrationStatus` recebe `metadata`          | `OutboxResponse` linha 24                       | Resposta incorreta                                    | Usar `outbox.getIntegrationStatus()`         |
| Média      | Naming global `SNAKE_CASE` inválido no YAML                   | `property-naming-strategy=SNAKE_CASE`           | Configuração não tem efeito                           | Corrigir a chave ou remover                  |
| Baixa      | `StatementEntity` faz cast direto de domínio                  | Construtor de `StatementEntity`                 | `ClassCastException` com outro adapter                | Usar mapper explícito                        |
| Baixa      | `CreditCardEntity` não valida `code`                          | Construtor                                      | Erro de banco em vez de `400`                         | Validar como `Account` e `Person`            |
| Baixa      | `OutboxController.create` devolve `500` para entrada inválida | Catch genérico                                  | Cliente não distingue validação de erro interno       | Mapear `IllegalArgumentException` para `400` |
| Baixa      | `application/` fora do build                                  | `settings.gradle.kts`                           | Código órfão confunde manutenção                      | Remover ou documentar como histórico         |
| Baixa      | Imagens `latest` no Docker Compose                            | `docker-compose.yml`                            | Builds não reproduzíveis                              | Fixar versões                                |
| Baixa      | CI usa actions antigas                                        | `.github/workflows/gradle.yml`                  | Manutenção e segurança                                | Atualizar actions                            |

## 4. Mitigações aplicadas no frontend

- Access token mantido apenas em memória; nunca em `localStorage` ou `sessionStorage`.
- Refresh token nunca lido pelo JavaScript.
- Refresh automático em `401`, com repetição única da requisição.
- Refresh deduplicado por aba e coordenado com `navigator.locks` entre abas, quando disponível.
- `X-Requested-With: XMLHttpRequest` enviado em métodos mutáveis.
- Mensagens de login mapeadas por status HTTP, sem depender do corpo de erro.
- Proxy de desenvolvimento remove `/api/v1` e reescreve o `Path` do cookie de refresh.

## 5. Pendências que exigem mudança no backend

- Endpoint de sessão (`GET /auth/me`) para evitar decodificar o JWT no cliente e preservar o login após reload.
- Padronização do prefixo público da API ou documentação explícita do rewrite.
- Path do cookie de refresh configurável por ambiente.
- Erros de autenticação em RFC 9457.
- Rate limiting, autorização por dono, verificação de e-mail e bloqueio por tentativas.
