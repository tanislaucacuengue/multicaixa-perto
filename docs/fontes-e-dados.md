# Fontes e dados do AquaPonto

## OpenStreetMap e Overpass

A primeira fonte externa é o OpenStreetMap, consultado por Overpass API. O adapter server-side procura `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well` na caixa geográfica configurável de Viana. Tenta o endpoint principal `overpass-api.de` e, quando este está indisponível, um endpoint público alternativo `overpass.private.coffee`; ambos devolvem dados OSM através da mesma linguagem Overpass.

A presença de um elemento comprova que existe um registo cartográfico. Não confirma estado operacional, acessibilidade, qualidade ou potabilidade. Por isso o sistema grava origem, identificador e data de importação e mantém o estado operacional como `NAO_VERIFICADO`.

## Regras de apresentação

A interface distingue fonte pública, verificação de campo, relato comunitário e demonstração. Esta reconstrução não usa seeds de demonstração como pontos reais. Uma resposta vazia da fonte permanece vazia e mostra uma mensagem compreensível. O fallback só utiliza o último snapshot importado da Overpass e identifica o modo de contingência. O adapter usa timeout, cache curto e identificação `User-Agent`, porque instâncias públicas devem ser protegidas contra excesso de consultas.

## Contexto institucional

A UNICEF Angola descreve a falta de informação atualizada sobre localização e estado de sistemas e pontos de água como obstáculo à planificação e intervenção. Essa referência é contextual, não é tratada pelo AquaPonto como uma API pública de pontos em Viana.

## Atribuição

- [OpenStreetMap Copyright and License](https://www.openstreetmap.org/copyright)
- [Overpass API](https://overpass-api.de/)
- [Overpass API — public instances and usage policy](https://wiki.openstreetmap.org/wiki/Overpass_API)
- [UNICEF Angola](https://www.unicef.org/angola/)
