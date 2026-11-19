# Fontes e dados do AquaPonto

## OpenStreetMap e Overpass

A primeira fonte externa usada pelo protótipo é o OpenStreetMap, consultado através do Overpass API. O adapter pesquisa elementos com as etiquetas `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well` dentro da área administrativa de Viana, quando essa área é resolvida pelo serviço.

OpenStreetMap é uma fonte cartográfica colaborativa. A presença de um elemento no mapa comprova que existe um registo cartográfico, não que o ponto está operacional, acessível ou que a água é potável. Por isso o sistema guarda a origem, o identificador e a data da importação e mantém o estado operacional como não verificado até existir validação apropriada.

A atribuição deve aparecer na interface: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Contexto institucional

A UNICEF Angola descreve a falta de informação actualizada sobre localização e estado de sistemas e pontos de água como um obstáculo à planificação e intervenção. A notícia consultada descreve um trabalho de mapeamento municipal em Palanca, Caluquembe e Cunhinga; não é tratada pelo AquaPonto como uma API pública de pontos para Viana.

Fonte: [UNICEF Angola — Mapping of Water Systems and Points at the Municipal level](https://www.unicef.org/angola/en/stories/mapping-water-systems-and-points-municipal-level).

## Regras de apresentação

O produto separa quatro classes: importado de fonte pública, verificado em campo, relatado pela comunidade e demonstração. A aplicação deve mostrar estado vazio quando uma fonte não devolve resultados. Dados de demonstração nunca podem ser usados para sugerir cobertura real de Viana.

## Próximas fontes

Uma fonte institucional angolana só deve ser adicionada depois de existir uma URL, licença, formato, campos e autorização de uso verificáveis. O adapter deverá ser configurado sem substituir a fonte OSM e sem converter automaticamente um registo externo em estado operacional.

## Referências consultadas

[1]: https://www.openstreetmap.org/copyright "OpenStreetMap Copyright and License"
[2]: https://overpass-api.de/ "Overpass API public endpoint"
[3]: https://www.unicef.org/angola/en/stories/mapping-water-systems-and-points-municipal-level "UNICEF Angola — Mapping of Water Systems and Points at the Municipal level"
