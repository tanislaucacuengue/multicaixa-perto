# Fontes e dados do localizador MULTICAIXA

## Situação das fontes nesta versão

Não existe feed de localização ou de estado ligado ao projecto. A página [Pontos de Acesso do BNA](https://pontosdeacesso.bna.ao/) é uma referência para consulta manual, **não** um endpoint de ingestão autorizado. A aplicação não raspa esse mapa, não usa endpoints privados nem presume licença, API, parceria ou acesso a sistemas internos.

As páginas do [BPC](https://www.bpc.ao/noticias/?id=d1f3eadd-7148-f011-a2da-7c1e5227b492), do [BAI](https://www.bancobai.ao/pt/institucional/imprensa/noticias/localize-um-atm-com-notas) e do [Banco Sol](https://bancosol.ao/atm-multicaixa?lang=en) são referências fornecidas no prompt do projecto. Não são tratadas pela aplicação como API, feed de caixas ou autorização de reutilização. Qualquer futura integração exige fonte e termos de reutilização verificáveis, autorização e contrato técnico documentado.

## OpenStreetMap

Uma importação OpenStreetMap pode fornecer localização, se o operador tiver obtido legitimamente o ficheiro e cumprir a [licença e atribuição ODbL](https://www.openstreetmap.org/copyright). A aplicação não consulta automaticamente a Overpass para caixas. Cada importação deve declarar fonte e atribuição (por exemplo, “© OpenStreetMap contributors, ODbL 1.0”), bem como URL HTTPS de origem quando disponível. A interface mostra a atribuição e os links da fonte.

Um registo OSM significa apenas que existe um elemento cartográfico. A importação força funcionamento e numerário a `unknown`, mesmo que o ficheiro contenha esses campos. Um ponto de mapa nunca comprova que o terminal funciona, que tem numerário, nem que o numerário continuará disponível à chegada.

## Campos, chaves e importação

A gestão aceita ficheiros CSV ou GeoJSON `FeatureCollection`, até 500 KB e 2 500 registos. As coordenadas têm de ser pontos dentro de uma caixa geográfica aproximada de Angola. A importação valida identificador externo, coordenadas, nomes, URL HTTPS e enumerações antes de gravar. Valores de funcionamento aceites: `operational`, `not_operational`, `unknown`. Valores de numerário: `available`, `low`, `empty`, `unknown`.

`source_id` identifica um registo dentro de uma fonte. `canonical_id` é opcional: o operador só o deve preencher quando dispõe de correspondência segura para a mesma caixa em fontes diferentes. Fontes oficiais/compatíveis recentes ligadas pela mesma chave são comparadas em funcionamento e numerário. Se os estados não coincidirem, o valor é apresentado como divergente/desconhecido, acompanhado pelas fontes, sem preferência silenciosa. Sem uma chave canónica comum, não se presume que dois registos sejam o mesmo terminal.

A carga é transaccional: um lote inválido não aplica parcialmente registos. Um lote válido insere ou actualiza as chaves que contém, mas não elimina caixas ausentes do ficheiro. Assim, uma fonte incompleta ou falhada não apaga o último dado; registos antigos exigem revisão e reconciliação explícita pelo operador. Cada tentativa cria um registo de importação com fonte, atribuição, nota de autorização/documentação, estado, contagem, hora e erro sanitizado. As alterações bem-sucedidas também entram na auditoria.

O formulário valida estrutura, domínios HTTPS e presença de uma nota; não verifica por si só a veracidade dessa nota, a identidade do domínio nem a autorização junto do banco. A classificação `official` e a etiqueta de confirmação reflectem a declaração do operador autorizado e a proveniência registada; não são uma validação técnica independente da instituição. Só importa e classifica como oficial dados cuja autorização e conteúdo tenham sido efectivamente conferidos.

## Actualidade e relatos da comunidade

Funcionamento e numerário são campos independentes. Um estado de fonte não-OSM só é apresentado como actual quando tem `observed_at` válido e se encontra dentro do prazo `ATM_OFFICIAL_FRESH_MINUTES` (60 minutos por defeito). Quando ultrapassa esse prazo, o valor actual passa a desconhecido e a ficha identifica explicitamente a última indicação como antiga.

O formulário comunitário não pede nome, contacto, cartão, montante, código ou posição GPS. Guarda uma referência, terminal, categoria, estado, hora, origem comunitária, validação e expiração — não a morada IP. O limite transitório por origem é configurável (`ATM_REPORT_LIMIT`, cinco submissões por dez minutos por defeito). O IP é usado em memória para esse limite; não é escrito no registo do relato. O limite não substitui um limitador distribuído e os relatos estão desligados na Vercel enquanto não houver persistência durável.

Um relato expira ao fim de 60 minutos por defeito (`ATM_REPORT_FRESH_MINUTES`) e deixa de participar na apresentação recente; o registo histórico não é eliminado automaticamente. Vários relatos podem aparecer como contagem ou divergência, mas a contagem não é uma votação, não prova independência e não aumenta por si só a confiança oficial. Uma revisão humana é identificada como tal e não altera o estado oficial nem transforma um relato em dado do banco. Não são importadas publicações de redes sociais.
