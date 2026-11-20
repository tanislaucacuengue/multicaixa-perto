# AquaPonto — plano do pivot para multicaixas

## Objetivo e limites

Transformar o AquaPonto existente num serviço de consulta de caixas automáticos MULTICAIXA em Angola, reutilizando o frontend, Express, SQLite local, mapa, sessões/CSRF, gestão, auditoria e testes já presentes. O nome do repositório, o domínio e a configuração Vercel permanecem intactos. A marca funcional proposta na interface é “Multicaixa Perto”.

A aplicação distingue sempre localização cartográfica, estado operacional do terminal (`operational`, `not_operational`, `unknown`) e disponibilidade de numerário (`available`, `low`, `empty`, `unknown`). OpenStreetMap pode fornecer localização com atribuição, não operação nem dinheiro. A fonte oficial do BNA é ligação de referência e orientação de importação, não uma fonte para scraping. BPC, BAI, Banco Sol, BNA e EMIS são parceiros/fontes apenas mediante documentação pública verificável ou autorização. Sem registos cuja utilização e proveniência sejam verificáveis, o mapa e a lista mostram vazio e explicam como consultar a fonte oficial; não há dados de demonstração apresentados como reais.

Não apagar nem sobrescrever as tabelas `points`, `reports`, `report_history`, `interventions`, `imports`, `sessions` ou `audit_log`. Adicionar migrações SQLite aditivas e tabelas `atms`, `atm_reports`, controlo de esquema/importações e índices. O código, dados antigos e o histórico Git devem permitir reverter sem perda. Relatos sociais não são recolhidos automaticamente nem publicados como estado; o formulário próprio não exige nome, telefone, palavra-passe, cartão ou localização exacta do relator.

## Abordagem técnica

Manter o monólito já presente: HTML/CSS/JS sem framework em `public/`, API Express e SQLite `better-sqlite3` local em `server.js`, Leaflet e OpenStreetMap. Preservar endpoints de água antigos como legado compatível, não usados pela navegação pública nova; a nova API expõe health, procura/lista de ATM, detalhe/proveniência, relato comunitário e importação administrativa autenticada.

A fonte cartográfica importável será CSV/GeoJSON fornecido por operador e comprovadamente autorizado, ou dados OpenStreetMap dentro dos termos ODbL e com atribuição. Registar, por ATM, fonte, identificador externo, URL, licença/nota de atribuição e data de importação; validar coordenadas em Angola, campos, unicidade, esquema e duplicados antes de uma transação. Rejeições ou falha de fonte não apagam nem substituem o último snapshot. Não criar importação BNA, scraper ou feed bancário simulado.

`GET /api/atms` suporta texto, banco, estado operacional, numerário, caixa geográfica, raio/proximidade e paginação; usa parâmetros SQL preparados e devolve estado oficial separado da síntese dos relatos. `GET /api/atms/:id` expõe detalhe e proveniência. `POST /api/atms/:id/reports` valida estritamente categorias/estados permitidos, CSRF, limites de entrada e abuso, e mantém o relato como `pending` até revisão humana. A actualidade é configurável, por defeito 60 minutos. Relatos expiram e não alteram estado oficial; divergência entre fontes oficiais é apresentada como divergente e ausência como desconhecida.

A Vercel usa sistema de ficheiros temporário. SQLite permanece activo em modo local e nos testes. Em produção, `/api/health` identifica versão de esquema, tipo/modo de persistência e eventual limitação, sem segredos. Sem base durável configurada, a aplicação fica em modo de consulta e não aceita relatos como se fossem persistentes; a UI explica essa limitação. Nenhum segredo ou valor fictício é adicionado a `.env`, Vercel ou ao frontend. A opção de armazenamento compatível em produção fica documentada e requer variáveis secretas configuradas por mecanismo seguro, antes de habilitar submissões.

## Estrutura existente e responsabilidades

- `public/index.html`: identidade “Multicaixa Perto”, pesquisa, filtros, lista/mapa, detalhes, estados de confiança, acesso explícito à geolocalização e formulário curto de relato.
- `public/styles.css`: adapta o sistema visual responsivo existente, foco visível, estados legíveis, movimentos reduzidos e aviso de limitação.
- `public/app.js`: estado da interface, filtros e ordenação, Leaflet opcional, permissão de localização apenas após clique, pedidos API e interacções acessíveis.
- `public/manus-routes.json`: manifesto da rota pública `/`, sem inventar páginas nem APIs como rotas de página.
- `server.js`: Express existente, sessões/CSRF/autenticação/auditoria, migrações aditivas SQLite, novas consultas/importação/relatos; mantém os endpoints de água em compatibilidade de legado.
- `scripts/test.js`, novos testes focados e `scripts/test-vercel-storage.js`: cobrem API, importação, proveniência, filtros, relatórios, estados, acesso, segurança e modo de armazenamento sem escrever na base de produção.
- `scripts/build.js`, `package.json`, `vercel.json`, `Dockerfile`: alinham os verificadores com o novo domínio e preservam runtime/configuração de deploy existentes.
- `docs/fontes-e-dados.md`, `docs/seguranca-e-limitacoes.md`, `docs/github-vercel.md`, `README.md`, `.env.example`: documentam fontes/termos, importação autorizada, retenção, limitações temporárias e operação.

## Design

### Movimentos considerados

- **Cartografia cívica editorial** — 0,06: camadas territoriais e proveniência visível.
- **Serviço financeiro público de proximidade** — 0,08: clareza, acessibilidade e acção imediata.
- **Painel técnico minimalista** — 0,07: estados e dados com baixo ruído.

**Escolha:** cartografia cívica editorial com linguagem de serviço de proximidade.

### Princípios

1. Localização não é promessa de operação nem de numerário.
2. Fonte, hora e idade acompanham cada estado.
3. A lista e a pesquisa funcionam mesmo sem mapa, tiles ou geolocalização.
4. Privacidade por defeito; localização do dispositivo só após acção explícita.

### Filosofia de cor e layout

Conservar a paleta escura e clara e a organização editorial do projecto, substituindo a turquesa associada à água por azul-cobalto como cor funcional própria, com âmbar para “desconhecido/atenção”, verde apenas para confirmação recente e coral para erro. Não usar logótipos de bancos/MULTICAIXA sem licença. Manter uma composição assimétrica com pesquisa e filtros num painel compacto, lista legível e mapa secundário; em ecrãs pequenos a lista precede o mapa. Cartões separados visualmente para funcionamento e numerário evitam confusão semântica.

### Elementos, tipografia e voz

Preservar cartões de proveniência e linhas cartográficas discretas; marcadores identificam terminais, nunca estado de numerário. Manrope/Inter e a hierarquia actual mantêm consistência. Interacções curtas, foco visível, HTML semântico, texto claro, `aria-live` apenas para resultados e respeito de `prefers-reduced-motion`. Voz directa, prudente e angolana compreensível; exemplos: “Encontra uma caixa perto de ti.” e “Localização confirmada não significa numerário disponível.”

### Essência e marca

“Multicaixa Perto” ajuda pessoas em Angola a localizar caixas e a interpretar sinais recentes sem confundir mapas, relatos e confirmação oficial. Personalidade: clara, prudente, útil. Marca tipográfica simples com motivo de localização/caixa original, sem imitar marcas financeiras. Cor assinável: azul-cobalto, distinta dos estados.

## Regras de entrega

Trabalhar no `main` do repositório canónico `tanislaucacuengue/aquaponto`, sem mudar owner, slug, domínio, ligar outra origem ou criar deploy/cópia. Inspeccionar novamente o diff e segredos antes do commit; correr `npm run check`, `npm test`, `npm run build` e verificações HTTP sem usar ou alterar dados de produção. Antes de publicar, confirmar o domínio Vercel existente e o modo/configuração de produção. Se autorização de fonte ou armazenamento durável não estiver disponível, só entregar/publicar o protótipo em modo de consulta, com submissões públicas desligadas e a limitação claramente explicada; nunca simular feeds nem afirmar que a aplicação foi publicada sem confirmação do deployment.
