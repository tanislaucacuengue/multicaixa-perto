# AquaPonto — Pontos de Água em Viana

O AquaPonto é uma aplicação web para organizar informação pública sobre pontos de água e acompanhar ocorrências comunitárias em Viana, Luanda. A primeira fonte integrada é o OpenStreetMap através do Overpass API. A aplicação mostra a origem e a data de cada registo e mantém o estado operacional separado da localização cartográfica.

## Estado actual

O projecto está organizado em três partes. A primeira disponibiliza consulta pública, filtros, mapa Leaflet/OpenStreetMap, detalhe e proveniência dos pontos. A segunda disponibiliza submissão pública de ocorrências, autenticação Manus, painel operacional, estados, histórico e persistência Drizzle/MySQL. A terceira contém verificações, documentação e preparação para versionamento e publicação.

Os registos OSM importados têm `sourceType: public_source` e `state: NAO_VERIFICADO`. Um ponto aparecer no mapa não significa que esteja operacional, acessível ou que a água seja potável. Existe um snapshot público de contingência datado de 17/11/2026 para manter a consulta legível se o Overpass estiver indisponível; a interface identifica esse modo.

## Stack

React, Vite, TypeScript, Express, tRPC, Drizzle ORM, MySQL/MariaDB compatível, Leaflet e OpenStreetMap. O starter usa um servidor Node porque a autenticação, a base de dados e as operações de gestão precisam de backend. O Dockerfile instala o pnpm fixado e produz o bundle de produção.

## Arranque local

```bash
pnpm install
cp .env.example .env
# preencher pelo menos DATABASE_URL e os valores de autenticação do ambiente escolhido
pnpm db:migrate
pnpm dev
```

Abrir `http://localhost:3000`. O health check está em `/api/health`.

Para verificar o projecto:

```bash
pnpm check
pnpm test
pnpm build
```

`pnpm db:push` gera e aplica uma migração Drizzle depois de uma alteração intencional no schema. A base de dados gerida é partilhada entre desenvolvimento e publicação; não usar seeds fictícios numa base de produção sem compreender esse efeito.

## Fontes de dados

A consulta inicial usa a Overpass API para procurar, na caixa geográfica aproximada da área-piloto, `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well`. O código fica em `server/sources/overpass.ts`; os pontos de contingência ficam em `server/sources/osm-cache.ts` e não são dados de demonstração. A atribuição cartográfica é obrigatória: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Uma API institucional de água em Angola só deve ser adicionada quando houver endpoint, formato, licença e autorização de uso verificáveis. A documentação detalhada está em [`docs/fontes-e-dados.md`](docs/fontes-e-dados.md).

## Rotas principais

`/` e `/pontos` mostram a consulta pública. `/pontos/:id` mostra a proveniência de um ponto. `/comunicar` recebe uma ocorrência e devolve uma referência. `/gestao` e `/login` usam a autenticação do starter e mostram o painel a administradores ou técnicos.

## Dados e segurança

As tabelas de aplicação estão em `drizzle/schema.ts` e a migração em `drizzle/0001_bizarre_maelstrom.sql`. O contacto da ocorrência é opcional. O histórico e a auditoria são aditivos. Não colocar `.env`, tokens de candidatura, chaves privadas ou dados pessoais reais no GitHub. Perfis operacionais são `admin` e `technician`; a promoção de uma conta deve ser feita por procedimento controlado no ambiente de dados.

## GitHub e Vercel

O projecto está preparado para ser versionado: há lockfile, Dockerfile, `.env.example`, migrações, rotas declaradas e documentação de publicação em [`docs/github-vercel.md`](docs/github-vercel.md). O repositório pode ser ligado ao GitHub quando o utilizador estiver pronto. A Vercel deve receber as variáveis de ambiente e uma base de dados MySQL compatível; não se deve publicar credenciais no repositório. A documentação distingue o preview gerido pelo Manus da publicação externa na Vercel.

## Limitações de validação

A fonte OSM é colaborativa e pode estar incompleta ou desactualizada. A área usada é uma caixa geográfica de trabalho e não substitui uma fronteira administrativa oficial. O MVP não mede caudal, não certifica qualidade, não confirma potabilidade e não substitui entidades públicas ou operadores. Antes de apresentar impacto comprovado, é necessária validação de campo com moradores, gestores, técnicos ou entidades autorizadas.
