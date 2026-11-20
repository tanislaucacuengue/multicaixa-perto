# Segurança e limitações

## Entradas e dados de relato

As rotas públicas e de gestão validam enumerações e tamanhos, usam consultas SQLite parametrizadas e não colocam valores de dados directamente em HTML sem escaping. As mutações exigem token CSRF. Cookies de sessão são `HttpOnly`; em `NODE_ENV=production` usam `Secure` e `SameSite=None`, enquanto desenvolvimento HTTP local usa `SameSite=Lax`. As respostas definem `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy: geolocation=(self)`.

O relato de uma caixa só aceita uma categoria e um valor permitido. Não recolhe nome, telefone, email, dados de cartão, códigos, valor de levantamento ou coordenadas do relator. O IP é consultado em memória para o limite transitório e não é guardado na tabela `atm_reports`. Relatos ficam como `pending` até revisão, expiram da apresentação recente e nunca alteram os estados de fonte.

A limitação é implementada em memória do processo: cinco relatos por período configurável de dez minutos por origem, por defeito, e cinco tentativas de login por endereço no mesmo período. Não é um mecanismo distribuído, defesa contra abuso profissional, WAF ou moderação garantida. Por isso, novos relatos e importações ficam desligados quando a aplicação está em produção com SQLite temporário.

A palavra-passe administrativa não tem valor predefinido: a gestão exige `AUTH_EMAIL` e `AUTH_PASSWORD` configurados fora do código. Não publiques valores em GitHub, logs, ficheiros `.env` versionados, HTML ou variáveis expostas ao browser.

## Persistência Vercel

A versão corrente abre SQLite localmente para desenvolvimento. A função Vercel usa `/tmp/aquaponto/aquaponto.db`, armazenamento temporário que pode desaparecer ou não ser partilhado por instâncias. `/api/health` declara o modo temporário, `durable: false` e `communityReportsEnabled: false`; submissões públicas e mutações (importação, revisão e gestão) respondem com HTTP 503 em produção. As rotas de leitura podem responder, mas não provam nem garantem persistência entre instâncias. A rota pública legada de água não faz importação automática quando corre nesse modo.

Não existe uma integração durável pronta nesta versão. Uma base PostgreSQL/Turso/libSQL externa, `DATABASE_URL` ou outra variável colocada no ambiente não tornaria a aplicação persistente por si só. Primeiro seria necessário implementar o adaptador e as migrações, definir acesso a partir do servidor, proteger segredos, testar compatibilidade e consistência, e verificar a durabilidade do ambiente. Até isso acontecer, mantém-se consulta sem gravação pública.

## Proveniência e actualidade

Um registo OpenStreetMap representa localização cartográfica, não operação nem numerário. O sistema exige atribuição quando um lote OSM é importado e não aceita os seus estados de operação/dinheiro. Estados de fontes autorizadas precisam de hora de observação; valores expirados são tratados como desconhecidos para o estado actual. Conflitos com a mesma `canonical_id` são mostrados, não sobrescritos.

Não há integração automática com o BNA, EMIS, BPC, BAI ou Banco Sol. A importação requer um operador autenticado e uma indicação de autorização/documentação para fontes não-OSM. O BNA só aparece como ligação de consulta manual; não é fonte técnica ingerida. Registos antigos do projecto de água são mantidos em tabelas e código legados, separados do localizador novo.
