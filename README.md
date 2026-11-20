# AquaPonto — Multicaixa Perto

O repositório AquaPonto foi adaptado para servir de base a um localizador comunitário de caixas automáticos MULTICAIXA em Angola. **O nome do repositório e o domínio existentes não foram mudados.** A interface usa “Multicaixa Perto” como nome funcional.

A aplicação separa três coisas: a localização cartográfica do terminal, o funcionamento e a disponibilidade de numerário. Um ponto no mapa não confirma as duas últimas. Não há um feed bancário, feed do BNA nem dados de demonstração instalados nesta versão. Se a base estiver vazia, a lista diz isso e aponta para [Pontos de Acesso do BNA](https://pontosdeacesso.bna.ao/), sem inventar caixas ou estados.

## Stack e execução

A interface é HTML, CSS e JavaScript sem framework. O backend é Node.js 22, Express e SQLite (`better-sqlite3`); Leaflet apresenta o mapa e OpenStreetMap fornece tiles cartográficos com atribuição. As tabelas anteriores de água, ocorrências, gestão e auditoria mantêm-se no código e na base para permitir recuperação, mas deixaram de alimentar a navegação pública nova.

```bash
npm ci
cp .env.example .env
npm start
```

Abre `http://localhost:3000`. Para aceder à área de gestão local, define `AUTH_EMAIL` e `AUTH_PASSWORD` no ambiente de execução; não existe password predefinida. A base local é criada em `data/aquaponto.db`.

Validação local:

```bash
npm run check
npm test
npm run build
```

## Dados e fontes

Neste repositório não há registos MULTICAIXA autorizados a carregar como dados reais, nem integração automática com bancos ou com o BNA. Os links oficiais e possíveis fontes de referência constam de [Fontes e dados](docs/fontes-e-dados.md). O link do BNA serve para consulta manual; o mapa não é raspado e nenhum endpoint privado é usado.

Um operador autenticado pode importar CSV ou GeoJSON apenas quando tem direito de reutilizar os dados. A importação exige fonte, atribuição/licença, URL HTTPS opcional e, excepto OpenStreetMap, nota de autorização/documentação. Os campos aceites incluem `source_id`, `canonical_id` opcional, nome, banco, endereço/localidade, município, província, coordenadas, estados permitidos e `observed_at`. Cada lote é validado antes de uma transacção e não elimina registos que não apareçam no lote seguinte. `osm` força funcionamento e numerário para `unknown`.

O estado oficial só é tratado como actual durante 60 minutos por defeito (`ATM_OFFICIAL_FRESH_MINUTES`). Um valor anterior mantém-se visível apenas como informação antiga; o estado público passa a desconhecido. Estados em conflito para a mesma `canonical_id` são apresentados como divergentes, sem escolher um em silêncio. O prazo dos relatos comunitários também é configurável e é de 60 minutos por defeito. Os relatos aparecem separados, como não confirmados ou divergentes; a revisão humana não os transforma em confirmação oficial.

A classificação da fonte e a etiqueta “Banco confirmou” dependem da documentação e conteúdo que um operador autorizado declara após verificação humana. A aplicação valida os campos e guarda a proveniência, mas não confirma automaticamente a identidade do banco, o domínio do URL ou a autorização de reutilização.

Consulta as regras completas de proveniência, validade, actualidade e importação em [docs/fontes-e-dados.md](docs/fontes-e-dados.md).

## API nova

- `GET /api/health` devolve serviço, versão do esquema e modo real de armazenamento.
- `GET /api/atms` pesquisa texto, banco, estado operacional, numerário, caixa geográfica (`bbox`), raio e páginas; com `lat` e `lon`, ordena por proximidade.
- `GET /api/atms/:id` devolve detalhe e proveniência.
- `POST /api/atms/:id/reports` recebe uma categoria e um estado permitido. O formulário não pede nome, telefone, cartão ou localização exacta.
- `GET /api/management/atms/summary`, `GET /api/management/atm-reports`, `PATCH /api/management/atm-reports/:id` e `POST /api/management/atms/import` são rotas de gestão com sessão autorizada; mutações também exigem CSRF.

## Persistência e publicação

O SQLite local serve o desenvolvimento e os testes. Na Vercel o caminho utilizado é `/tmp`, que é temporário. Por isso o serviço identifica esse modo em `/api/health`, desliga relatos e importações de produção e não afirma que os dados ficam guardados entre instâncias. A autenticação e a sessão podem igualmente ser transitórias.

Ainda não foi configurada nem implementada uma base de dados durável para produção. **Não basta adicionar uma variável de ambiente** para activar relatos: antes é preciso implementar e testar uma ligação real a um serviço persistente, com migração das tabelas e credenciais fora do Git. Mais pormenores em [docs/seguranca-e-limitacoes.md](docs/seguranca-e-limitacoes.md) e [docs/github-vercel.md](docs/github-vercel.md).

## Compatibilidade e segurança

As rotas, tabelas e dados antigos de água são mantidos como legado; a interface pública nova já não os apresenta. As consultas SQL usam parâmetros, os formulários têm validação e CSRF, o HTML escapa valores dinâmicos, as sessões não são públicas e a política do browser só permite pedir geolocalização à origem da aplicação. A localização do dispositivo só é pedida após acção explícita; não é anexada aos relatos nem guardada.
