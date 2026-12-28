# AquaPonto — Multicaixa Perto

Localizador comunitário de caixas automáticos **MULTICAIXA em Angola**, criado para pesquisar pontos no mapa e separar claramente localização, funcionamento e disponibilidade de numerário.

> **Estado actual:** protótipo em evolução. Esta versão não possui feed bancário, feed do BNA, dados de demonstração ou base de dados durável em produção.

**Aplicação online:** https://aquaponto.vercel.app

## Objectivos

- Apresentar pontos de acesso num mapa;
- Permitir pesquisa por texto, banco, localização e estado;
- Receber relatos comunitários sem pedir dados desnecessários;
- Guardar a proveniência e a actualidade dos dados;
- Evitar apresentar como confirmado aquilo que não foi verificado.

Se a base estiver vazia, a aplicação informa o utilizador e aponta para os [Pontos de Acesso do BNA](https://pontosdeacesso.bna.ao/), sem inventar caixas ou estados.

## Tecnologias

- HTML, CSS e JavaScript sem framework;
- Node.js 22 e Express;
- SQLite com `better-sqlite3`;
- Leaflet e OpenStreetMap;
- Vercel para publicação.

## Execução local

Requisitos: **Node.js 22+** e **npm**.

```bash
npm ci
cp .env.example .env
npm start
```

Abre `http://localhost:3000`.

Para a área de gestão local, define `AUTH_EMAIL` e `AUTH_PASSWORD` no ambiente de execução. Não existe palavra-passe predefinida. A base local é criada em `data/aquaponto.db`.

### Validação

```bash
npm run check
npm test
npm run build
```

## Dados e proveniência

Não há integração automática com bancos ou com o BNA. O mapa não é raspado e nenhum endpoint privado é utilizado.

Um operador autenticado pode importar CSV ou GeoJSON apenas quando tem autorização para reutilizar os dados. Cada importação deve indicar fonte, atribuição/licença e, quando aplicável, documentação de autorização.

A aplicação conserva a proveniência dos registos e distingue entre:

- localização conhecida;
- funcionamento oficial;
- disponibilidade de numerário;
- relato comunitário;
- informação antiga ou divergente.

Por defeito, o estado oficial é considerado actual durante 60 minutos (`ATM_OFFICIAL_FRESH_MINUTES`). Depois disso, deixa de ser apresentado como confirmação actual. Relatos em conflito não são convertidos automaticamente em confirmação oficial.

Consulta as regras completas em [docs/fontes-e-dados.md](docs/fontes-e-dados.md).

## API principal

- `GET /api/health` — estado do serviço, versão do esquema e modo de armazenamento;
- `GET /api/atms` — pesquisa por texto, banco, estado, caixa geográfica, raio e paginação;
- `GET /api/atms/:id` — detalhe e proveniência de um ponto;
- `POST /api/atms/:id/reports` — envio de um relato comunitário;
- `GET /api/management/atms/summary` — resumo de gestão;
- `GET /api/management/atm-reports` — listagem de relatos;
- `PATCH /api/management/atm-reports/:id` — revisão de um relato;
- `POST /api/management/atms/import` — importação autorizada de dados.

As rotas de gestão exigem sessão autorizada e as mutações também exigem CSRF.

## Persistência e limitações de produção

O SQLite local é adequado para desenvolvimento e testes. Na Vercel, o caminho `/tmp` é temporário; por isso, a aplicação identifica esse modo, desliga relatos e importações de produção e não afirma que os dados permanecem entre instâncias.

Ainda é necessário implementar e testar uma base de dados durável para produção, incluindo migração das tabelas e gestão segura das credenciais. Mais informações:

- [Segurança e limitações](docs/seguranca-e-limitacoes.md);
- [GitHub e Vercel](docs/github-vercel.md);
- [Fontes e dados](docs/fontes-e-dados.md).

## Segurança

- Consultas SQL parametrizadas;
- Validação dos formulários;
- Protecção CSRF nas mutações;
- Escape de valores dinâmicos no HTML;
- Sessões protegidas;
- Geolocalização apenas após acção explícita;
- A localização do dispositivo não é anexada aos relatos nem guardada.

Não coloques palavras-passe, tokens ou chaves privadas no repositório.

## Autor

**Benjamim Tanislau José Cacuengue**  
Informática · Desenvolvimento web · Suporte técnico
