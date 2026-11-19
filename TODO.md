# AquaPonto — resultados de entrega

## Parte 1 — Interface pública em HTML, CSS e JavaScript

- [x] A aplicação apresenta AquaPonto, o slogan “Informação organizada. Comunidades melhor acompanhadas.”, o contexto Viana, Luanda e um aviso de que o estado é informativo e depende da última actualização registada.
- [x] A pessoa consegue consultar uma lista de pontos com pesquisa e filtros por comunidade, tipo, estado e fonte sem exigir conta.
- [x] A lista e o mapa usam os mesmos registos; quando o mapa ou a Internet não estão disponíveis, a lista e a localização textual continuam utilizáveis.
- [x] Cada ponto apresenta origem, identificador, data relevante e distinção entre fonte pública, verificado em campo, relatado pela comunidade e demonstração.
- [x] O detalhe de ponto mostra nome, localização textual, coordenadas quando existentes, estado informado, última actualização, fonte e nota de verificação.
- [x] Existe formulário público de ocorrência ligado a um ponto e uma área de gestão preparada para utilizadores autorizados.
- [x] `public/manus-routes.json` declara todas as rotas de página implementadas.

## Parte 2 — Node.js, Express e SQLite

- [x] Existe adapter server-side para Overpass API com `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well`, normalização, deduplicação e registo da importação.
- [x] A API devolve dados reais, identifica a origem e a data de importação, e usa último snapshot real apenas como contingência explícita; resposta vazia permanece vazia.
- [x] O formulário exige ponto existente, categoria e descrição, cria referência única e inicia em `PENDENTE_DE_VERIFICACAO`.
- [x] Existe limite transitório anti-abuso de cinco submissões por endereço em dez minutos.
- [x] A gestão exige autenticação e permissões de administrador/técnico no servidor para triagem, rejeição justificada, encaminhamento, atribuição e actualização.
- [x] Uma intervenção exige técnico, estado, datas, descrição e resultado para conclusão.
- [x] Alterações de estado escrevem histórico e ocorrências/manutenções escrevem auditoria sem apagar registos anteriores.
- [x] O dashboard calcula cartões a partir da base de dados e mostra zero/estado vazio quando não há registos.
- [x] Há validação server-side, consultas parametrizadas, escaping, cookies protegidos, CSRF para mutações, limites de entrada e ausência de credenciais no repositório.

## Parte 3 — Auditoria e publicação

- [x] `npm run check`, `npm test` e `npm run build` terminam sem erros.
- [x] O servidor expõe `/api/health` e `/manus-routes.json` com sucesso e recusa gestão sem autenticação.
- [x] Não existem `.env`, tokens, chaves privadas ou dados pessoais reais no código/ZIP.
- [x] README, `.env.example`, fontes, atribuições, limitações, segurança e guia GitHub/Vercel estão completos.
- [x] É gerado o ZIP final antes de qualquer publicação externa.
- [x] O código é guardado no repositório canónico/GitHub sem repositório paralelo ou tokens em shell.
- [x] A publicação Vercel é confirmada e a URL de produção é entregue apenas depois de estar disponível.
