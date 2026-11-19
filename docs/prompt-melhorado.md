# AquaPonto — Prompt de Desenvolvimento Melhorado

## Missão
Construir uma aplicação web responsiva chamada **AquaPonto — Plataforma Comunitária de Gestão e Acompanhamento de Pontos de Água**, orientada para Angola, com piloto em Viana, Luanda.

O sistema deve combinar consulta pública de pontos de água, mapas, fontes externas e gestão do ciclo de ocorrências: comunicação, verificação, encaminhamento, intervenção e encerramento documentado.

## Ajuste técnico obrigatório
A primeira versão do documento propunha PHP/MySQL/Apache. Como o projecto deve ser guardado no GitHub e poder ser publicado na Vercel, implementar a versão web com uma stack compatível com Vercel, mantendo portabilidade:

- Next.js + TypeScript;
- UI responsiva com CSS ou Tailwind;
- API routes/server actions para operações seguras;
- MySQL/MariaDB compatível com o servidor Node e com o fornecedor de base de dados escolhido para a publicação;
- ORM e migrações versionadas;
- Leaflet/OpenStreetMap para mapa interactivo, sem expor chaves privadas;
- Chart.js ou Recharts para indicadores;
- `.env.example`, README de instalação e instruções de deploy;
- nenhuma credencial ou token no repositório.

A lógica do domínio deve permanecer independente do fornecedor de alojamento. Não usar APIs exclusivas da Vercel para as funções essenciais.

## Regra de verdade dos dados
Cada registo de ponto deve possuir `source_type`, `source_name`, `source_url`, `source_record_id`, `source_updated_at`, `verification_status` e `last_verified_at`.

Classificar os dados como:

1. **Importado de fonte pública** — veio de OpenStreetMap/Overpass, API institucional ou ficheiro público. Mostrar fonte e data da importação.
2. **Verificado em campo** — validado por pessoa autorizada, com data, método e observação.
3. **Relatado pela comunidade** — submetido por utilizador e ainda não confirmado.
4. **Demonstração** — fictício; mostrar aviso visível e nunca misturar silenciosamente com dados reais.

Nunca afirmar que um ponto existe, está operacional ou fornece água potável apenas porque aparece num mapa. O estado operacional é sempre o último estado registado e validado. Não declarar potabilidade sem análise de entidade competente.

## Fontes e integração geográfica
Implementar:

- mapa com Leaflet e OpenStreetMap;
- importador inicial configurável de OpenStreetMap via Overpass API para Viana, Luanda, pesquisando pelo menos `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well`;
- armazenamento do identificador OSM, tags, coordenadas, nome e data de importação;
- deduplicação por `source_name + source_record_id` e, quando necessário, proximidade geográfica;
- botão administrativo “Actualizar dados externos”, com limite de frequência, registo de erros e preservação dos dados anteriores;
- adapter separado para futuras APIs públicas de água em Angola, sem inventar endpoints. A configuração de cada fonte deve indicar formato, URL, campos mapeados e frequência de actualização;
- atribuição visível: “Mapa e dados cartográficos: OpenStreetMap contributors”, com link para https://www.openstreetmap.org/copyright;
- fallback para lista e localização textual quando o mapa ou a Internet não estiverem disponíveis.

## Localização piloto
Usar Viana, Luanda como filtro e área inicial. Não inventar coordenadas, nomes de bairros ou estados de funcionamento. Se uma fonte não devolver pontos na área, mostrar estado vazio com a explicação “Não foram encontrados registos na fonte seleccionada”, em vez de criar valores fictícios.

## Funcionalidades do MVP
- página inicial com explicação do propósito e aviso de natureza informativa;
- consulta pública de pontos por município/comuna/comunidade/tipo/estado/fonte;
- mapa e lista sincronizados;
- detalhe do ponto com origem, data da última actualização e nível de verificação;
- formulário público de ocorrência associado a ponto existente, com código de referência, categoria, descrição e contacto opcional;
- painel autenticado de administrador e técnico;
- cadastro, edição e desactivação lógica de pontos;
- triagem de ocorrências, rejeição justificada, atribuição e actualização de estados;
- intervenções com técnico, datas, descrição e resultado;
- histórico imutável de alterações;
- dashboard com valores calculados da base de dados e filtros por Viana;
- gestão de fontes e importações, incluindo logs de sucesso/erro;
- exportação CSV apenas dos dados autorizados;
- acessibilidade, responsividade e boa utilização em redes lentas.

## Estados
Pontos: `OPERACIONAL`, `INDISPONIVEL`, `EM_MANUTENCAO`, `NAO_VERIFICADO`, `DESACTIVADO`.

Ocorrências: `PENDENTE_DE_VERIFICACAO`, `EM_ANALISE`, `CONFIRMADA`, `ENCAMINHADA`, `RESOLVIDA`, `REJEITADA`, `FECHADA`.

Manutenções: `PLANEADA`, `ATRIBUIDA`, `EM_CURSO`, `CONCLUIDA`, `CANCELADA`.

Toda transição deve validar permissões e guardar utilizador, data e observação. Rejeições exigem motivo. Conclusões exigem descrição e resultado.

## Segurança e privacidade
Usar autenticação segura, hash de passwords, sessões/cookies protegidos, CSRF quando aplicável, validação no servidor, consultas parametrizadas, escaping de conteúdo, rate limiting no formulário público, proteção anti-spam e logs administrativos. Recolher apenas contacto opcional necessário. Não incluir tokens privados de candidaturas, dados de pessoas reais ou chaves de API no GitHub.

## Entregáveis
Entregar código organizado, migrações/schema, seed de demonstração explicitamente marcado, importador OSM, documentação das fontes, `.env.example`, README, guia local, guia GitHub/Vercel, ficheiro de rotas, testes dos fluxos críticos e uma secção “Limitações e validação de campo”.

## Critérios de aceitação
- o projecto executa localmente com `npm/pnpm install` e `npm run dev`;
- o build de produção termina sem erros;
- os dados demonstrativos estão claramente identificados;
- o mapa funciona com dados de fonte pública e a lista continua utilizável sem mapa;
- a fonte e a data são visíveis em cada ponto importado;
- uma importação OSM pode ser repetida sem duplicar registos;
- dashboard não usa números escritos manualmente;
- endpoints administrativos recusam utilizadores sem permissão;
- o projecto pode ser versionado no GitHub e configurado na Vercel apenas com variáveis documentadas;
- o sistema nunca apresenta como facto verificado um dado que não tenha fonte ou validação registada.

## Forma de implementação
Antes de codificar, produzir um plano curto, modelo de dados e decisões de fontes. Depois implementar o MVP, executar verificações, corrigir erros e documentar como ligar uma fonte institucional futura quando a API/ficheiro oficial for disponibilizado.
