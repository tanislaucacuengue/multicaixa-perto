# AquaPonto — auditoria final

## Estado

A reconstrução foi concluída em três partes: interface pública em HTML/CSS/JavaScript, backend Node.js/Express com SQLite e preparação de entrega/publicação.

## Verificações executadas

- `npm run check`: passou; sintaxe de `server.js`, `public/app.js` e `scripts/test.js`, integridade dos artefactos e contratos básicos.
- `npm test`: passou; health check, headers de segurança, sessão/CSRF, rotas declaradas, validação de ocorrência, limite de cinco submissões, login, proteção da gestão, triagem, transições, intervenção concluída, auditoria e leitura de pontos.
- `GET /api/health`: passou e identifica `database: sqlite`.
- `GET /manus-routes.json`: passou com a rota pública declarada.
- Inspeção visual desktop: passou; hierarquia, mapa Leaflet, filtros, estado vazio, atribuição OSM e layout responsivo estão presentes.
- Diagnósticos Webdev: registados para JavaScript, HTML, CSS e JSON.

## Correções aplicadas depois da auditoria intermédia

O refresh público passou a respeitar cooldown para proteger Overpass. A reimportação passou a fazer upsert e a preservar pontos referenciados por ocorrências. A gestão passou a ter triagem e intervenção utilizáveis pela interface. Cookies de sessão podem usar `Secure` em produção, o login tem limite de tentativas, estados de ocorrência seguem transições controladas e uma resolução exige intervenção concluída com resultado.

## Fonte real

A aplicação usa OpenStreetMap através da Overpass API, procurando `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well`. Nesta sessão, `overpass-api.de` e `overpass.private.coffee` expiraram por timeout. O comportamento validado foi o correto: zero registos e mensagem explícita de indisponibilidade, sem pontos sintéticos. Quando Overpass responder, o resultado será normalizado, guardado no SQLite e identificado como snapshot real.

## Limitação para Vercel

SQLite é adequado para execução local e demonstração simples. O sistema de ficheiros de funções Vercel é efémero; por isso a persistência de ocorrências em produção precisa de volume persistente ou migração futura para uma base gerida. Esta limitação está documentada e não é mascarada.

## Higiene do pacote

O ZIP final exclui `node_modules`, `.git`, `.env`, bases SQLite locais, WAL/SHM e tokens. O repositório contém apenas `.env.example` sem valores secretos.
