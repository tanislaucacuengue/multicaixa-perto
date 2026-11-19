# AquaPonto — plano de refatoração e entrega

## Objetivo

Reconstruir o AquaPonto como uma aplicação web simples, profissional e demonstrável para Viana, Luanda, mantendo a finalidade descrita nos documentos fornecidos: organizar informação pública sobre pontos de água, tornar a proveniência explícita e acompanhar ocorrências comunitárias sem afirmar que um ponto está operacional ou que a água é potável sem verificação.

## Abordagem de implementação

A aplicação será um monólito simples e fácil de executar: frontend estático em `public/` com HTML sem framework, CSS responsivo e JavaScript modular no browser; backend em `server.js` com Node.js e Express; persistência local em SQLite através de `better-sqlite3`. O backend será a única camada autorizada a consultar a Overpass API, normalizar os registos e expor uma API limitada ao frontend. O mapa usa Leaflet e tiles OpenStreetMap com atribuição visível.

Os pontos serão carregados em tempo real quando a consulta pública for feita, com cache do último resultado real no SQLite. Se Overpass estiver indisponível, a API devolve explicitamente o último snapshot importado e indica o modo de contingência; se nunca houver importação, devolve estado vazio em vez de inventar dados. A caixa de trabalho de Viana será configurável por ambiente e, na ausência de resolução administrativa, usa um bounding box documentado como aproximação de trabalho.

As ocorrências e a gestão são demonstráveis localmente com sessão simples baseada em cookie assinado e contas administrativas configuradas por ambiente. A publicação Vercel mantém a mesma estrutura Express, mas SQLite em runtime serverless deve ser tratado como armazenamento efémero: a página pública e a importação Overpass funcionam, enquanto a persistência de ocorrências requer um volume persistente ou adaptação posterior para uma base externa. Esta limitação será documentada, não escondida.

## Partes

### Parte 1 — interface

- Página pública com identidade AquaPonto, slogan, contexto Viana e aviso de estado informativo.
- Lista de pontos com pesquisa e filtros por comunidade, tipo, estado e fonte.
- Mapa sincronizado com a lista, com navegação sem mapa quando Leaflet ou rede falhar.
- Cartão de detalhe/proveniência por ponto.
- Formulário de ocorrência e ecrã de gestão preparado para a API.
- Design responsivo com linguagem visual “cartografia cívica”: azul profundo, turquesa de água, areia quente e superfícies claras; hierarquia editorial, cartões com bordas suaves, marcadores de estado e ícones Font Awesome via CDN.

### Parte 2 — backend e auditoria

- API Express com `/api/health`, `/api/points`, `/api/points/:id`, `/api/reports`, `/api/session`, `/api/management/*` e `/api/import`.
- SQLite inicializado com tabelas de pontos, importações, ocorrências, histórico de estados e auditoria.
- Adaptador Overpass server-side com tags `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well`.
- Normalização, deduplicação, limite de frequência e cache de dados reais.
- Validação server-side, consultas parametrizadas, escaping no frontend, CSRF para mutações, limite de cinco ocorrências por IP em dez minutos e autenticação de gestão.
- Testes automatizados para rotas, fonte/proveniência, estados, validação e acesso protegido.

### Parte 3 — auditoria, ZIP e publicação

- Executar check, testes, build, health check, verificação de rotas e inspeção de segredos.
- Corrigir problemas encontrados na auditoria final.
- Gerar ZIP do código final antes de qualquer publicação externa.
- Ligar o repositório canónico ao GitHub através do fluxo da plataforma, sem criar repositório paralelo ou colocar tokens na shell.
- Publicar na Vercel apenas depois de o checkpoint GitHub estar confirmado e entregar a URL real de produção quando confirmada.

## Estrutura do projeto

```text
public/
  index.html       interface pública
  app.js           estado, fetch da API, filtros, mapa e formulários
  styles.css       sistema visual responsivo
server.js          Express, SQLite, Overpass e autorização
scripts/test.js    testes de integração leves sem dados fictícios
public/manus-routes.json
.env.example
Dockerfile
package.json
README.md
docs/fontes-e-dados.md
docs/seguranca-e-limitacoes.md
docs/github-vercel.md
```

## Design

### Movimentos considerados

- **Cartografia cívica editorial** — 0.06: dados como instrumento de decisão, com camadas e contexto.
- **Serviço público digital caloroso** — 0.08: linguagem acessível, confiança e foco comunitário.
- **Painel técnico minimalista** — 0.07: densidade operacional e neutralidade.

**Escolha:** cartografia cívica editorial.

### Princípios

1. **Confiança antes do impacto:** cada número mostra origem, data e limite de interpretação.
2. **Território como interface:** Viana aparece como contexto permanente, não apenas como filtro.
3. **Ação em poucos passos:** pesquisar, abrir um ponto e comunicar uma ocorrência sem fricção.
4. **Estado sem ambiguidade:** `NÃO VERIFICADO`, `OPERACIONAL`, `MANUTENÇÃO` e `FORA DE SERVIÇO` são estados distintos da existência cartográfica.

### Filosofia de cor

Azul petróleo ancora a confiança e a leitura de dados; turquesa assinala água e ações possíveis; amarelo areia traz a geografia de Luanda sem transformar a interface num tema decorativo; vermelho coral fica reservado a atenção e falhas. O contraste mantém a aplicação legível em telemóveis e em ambientes de baixa luminosidade.

### Paradigma de layout

Uma coluna editorial assimétrica: cabeçalho e hero com narrativa curta, faixa de métricas, filtros em painel lateral quando há espaço e lista/mapa em duas superfícies relacionadas. No mobile, a lista continua primeiro e o mapa é complementar, para que a consulta funcione mesmo com conexão instável.

### Elementos de assinatura

- Linha topográfica subtil no hero.
- Etiquetas de proveniência e estado com forma de “carimbo” técnico.
- Ícone de gota/onda combinado com marcadores Font Awesome.

### Interação e animação

As transições são curtas, de 160–220ms, com entrada suave dos cartões e destaque de foco visível. O mapa não é a única forma de interação: clicar num item da lista centra o marcador, mas o detalhe textual permanece completo sem mapa. Respeitar `prefers-reduced-motion`.

### Tipografia e voz

Usar `Manrope` para títulos e `Inter` para corpo através de Google Fonts com fallback de sistema. A voz é direta, honesta e orientada a serviço. Exemplos: “Encontra um ponto perto de ti.” e “Um ponto no mapa é um registo — não é uma promessa de potabilidade.”

### Essência da marca

AquaPonto é uma camada de informação comunitária para decidir melhor onde procurar, verificar e intervir. Personalidade: atento, claro, mobilizador.

## Workflow de desenvolvimento

1. Implementar e validar a Parte 1 com dados mockados apenas no estado visual local, nunca expostos como dados reais na API.
2. Implementar a Parte 2 substituindo o estado visual por contratos reais, SQLite e Overpass.
3. Rodar a auditoria completa, corrigir, gerar ZIP e só então publicar.
