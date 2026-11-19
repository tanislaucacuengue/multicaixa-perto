# AquaPonto — Plano de implementação

## Direcção do produto
O AquaPonto será um painel comunitário de informação e acompanhamento de pontos de água para Viana, Luanda. O produto não promete potabilidade nem monitorização em tempo real. Mostra apenas o último estado registado, a fonte e a data de actualização.

O MVP será dividido em três partes para reduzir risco:

1. **Parte 1 — Informação pública e fontes:** identidade visual, página inicial, consulta de pontos, mapa/lista, filtros, detalhe, proveniência dos dados e importação OSM/Overpass.
2. **Parte 2 — Operação:** ocorrências, autenticação existente, perfis, triagem, atribuição, manutenções, histórico e dashboard operacional.
3. **Parte 3 — Qualidade e entrega:** testes dos fluxos críticos, segurança, documentação, exportação, build, GitHub e preparação para Vercel.

## Arquitectura
O starter React/Express/tRPC/Drizzle será mantido porque já está preparado para servidor, base de dados, autenticação e publicação em container. O código da aplicação fica separado por `client/`, `server/`, `shared/` e `drizzle/`. A integração de fontes externas vive no servidor, para não expor segredos e para permitir registo de importações. O mapa usa Leaflet com tiles do OpenStreetMap e atribuição obrigatória.

A base de dados usa o schema Drizzle existente. Os dados dos pontos incluem metadados de proveniência: tipo de fonte, nome, URL, identificador externo, data da fonte, data de importação, estado de verificação e marcador de demonstração. A fonte externa inicial é OSM/Overpass. A estrutura de adapters permite adicionar uma API institucional futura sem inventar endpoints nem misturar registos sem origem.

## Decisões de dados
Viana é o filtro e contexto inicial, não uma autorização para fabricar dados. Se a consulta externa devolver zero resultados, a interface mostra estado vazio. Os seeds locais, se usados, têm `is_demo = true` e um aviso visível. Dados importados e dados relatados pela comunidade ficam separados por etiquetas e não alteram automaticamente o estado operacional.

## Direcção visual
**Movimento:** cartografia editorial cívica — uma interface de serviço público que combina a precisão de um painel operacional com a calma visual de uma carta de água.

**Princípios:** informação em primeiro lugar; confiança através da proveniência; contraste alto em ecrãs pequenos; densidade progressiva, mostrando resumo antes do detalhe.

**Paleta:** azul-petróleo `#087E8B` como assinatura de confiança, azul-água `#13A6B5` para acções e navegação, fundo `#E8F5F5` para leveza, texto `#172B3A` para leitura e âmbar `#E7A23B` para estados que exigem atenção. Vermelho fica reservado para erro e indisponibilidade.

**Layout:** cabeçalho compacto, hero dividido entre mensagem e painel de estado, pesquisa/filtros junto da lista, mapa como área de contexto e cartões com bordas suaves. Evitar dashboards genéricos cheios de caixas iguais.

**Elementos de assinatura:** marcador de mapa em forma de gota, pequenos sinais de fonte/actualização junto aos pontos e uma faixa de confiança que explica se o dado é importado, verificado, comunitário ou demonstração.

**Interacção:** cada acção deve responder com uma mudança clara. Filtros actualizam lista e mapa; estados usam texto além de cor; detalhes mostram a fonte antes do estado.

**Tipografia:** sistema sans-serif com boa legibilidade, títulos compactos e labels curtas. Não depender de fontes remotas para a interface funcionar em redes lentas.

**Tom:** claro, honesto e comunitário. Exemplos: “Veja o que está registado. Confirme antes de agir.” e “Cada ponto tem uma fonte. Cada ocorrência deixa histórico.”

## Estrutura principal
- `client/src/pages/Home.tsx`: consulta pública, hero, filtros, mapa e lista.
- `client/src/components/`: cartões, badges de estado, mapa e componentes reutilizáveis.
- `client/src/lib/`: formatação, tipos e dados de fallback.
- `server/routers.ts`: endpoints tRPC públicos e, nas Partes 2 e 3, protegidos.
- `server/sources/`: adapter Overpass/OSM e normalização de fontes.
- `server/db.ts` e `drizzle/schema.ts`: acesso e modelo persistente.
- `database/` ou `drizzle/`: migrações e documentação da estrutura.
- `public/manus-routes.json`: rotas visíveis do site.
- `docs/`: fontes, instalação, GitHub/Vercel e limitações de validação de campo.

## Restrição operacional
Não declarar um ponto como operacional apenas porque tem coordenadas. O produto deve preservar a diferença entre localização cartográfica e estado confirmado. Não incluir chaves privadas, tokens de candidatura ou dados pessoais reais em commits.
