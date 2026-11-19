# AquaPonto — Resultados de implementação

## Parte 1 — Consulta pública, mapa e fontes

- [x] **Identidade e navegação pública:** a aplicação apresenta AquaPonto, o slogan “Informação organizada. Comunidades melhor acompanhadas.”, o contexto Viana, Luanda e um aviso de que o estado é informativo e depende da última actualização registada.
- [x] **Consulta de pontos:** a pessoa consegue consultar uma lista de pontos com pesquisa e filtros por município, comunidade, tipo, estado e fonte, sem exigir conta.
- [x] **Mapa e fallback:** a lista e o mapa usam os mesmos registos; quando o mapa ou a Internet não estão disponíveis, a lista e a localização textual continuam utilizáveis.
- [x] **Proveniência:** cada ponto mostra se é importado de fonte pública, verificado em campo, relatado pela comunidade ou demonstração, além da fonte, URL, identificador e data relevante quando disponíveis.
- [x] **Importação OSM/Overpass:** existe um adapter server-side para pesquisar Viana por `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well`, normalizar elementos, evitar duplicados e registar o momento/resultado da importação.
- [x] **Dados honestos:** uma resposta vazia da fonte mostra “Não foram encontrados registos na fonte seleccionada”; seeds demonstrativos ficam marcados e nunca são apresentados silenciosamente como reais; a interface não afirma potabilidade.
- [x] **Detalhe de ponto:** a pessoa consegue abrir um ponto e ver nome, localização textual, coordenadas quando existentes, estado informado, última actualização, fonte e nota de verificação.
- [x] **Rotas declaradas:** `public/manus-routes.json` declara todas as rotas de página implementadas e é servido como JSON estático.

## Parte 2 — Operação e ocorrências

- [x] **Ocorrências comunitárias:** o formulário público exige um ponto existente, categoria e descrição, cria referência única e inicia em `PENDENTE_DE_VERIFICACAO`, com limite transitório anti-abuso de cinco submissões por endereço em dez minutos.
- [x] **Gestão autorizada:** administradores e técnicos têm permissões verificadas no servidor para triagem, rejeição justificada, encaminhamento, atribuição a utilizador autorizado e actualização.
- [x] **Manutenção:** uma intervenção regista técnico, estado, datas, descrição e resultado; a interface e o servidor exigem descrição e resultado para conclusão.
- [x] **Histórico:** alterações de estado guardam utilizador, data e observação e não apagam o histórico; ocorrências e manutenções escrevem também auditoria.
- [x] **Dashboard:** cartões e distribuições são calculados a partir da base de dados, mostrando zero e estado vazio quando não existirem registos.

## Parte 3 — Qualidade e entrega

- [x] **Segurança:** validação no servidor, consultas parametrizadas, escaping, sessões protegidas, cabeçalho anti-CSRF para mutações, limites de entrada e ausência de credenciais no repositório.
- [x] **Testes:** `pnpm test` verifica fonte/proveniência, autenticação, permissões, validação de ocorrência, conclusão de manutenção, estados e dados partilhados.
- [x] **Documentação:** README, `.env.example`, instalação local, fontes e atribuições, limitações, segurança e guia GitHub/Vercel estão completos; não existem seeds fictícios activos.
- [x] **Build:** `pnpm check`, `pnpm test`, `pnpm build` e `pnpm db:migrate` terminam sem erros; o servidor expõe `/api/health`, `/manus-routes.json` e recusa gestão sem autenticação.
- [ ] **Versionamento externo:** o projecto está no repositório canónico Manus e pronto para ligação do utilizador ao seu GitHub e importação posterior na Vercel. A ligação a um repositório GitHub pessoal ainda não foi iniciada.
