# AquaPonto

**Informação organizada. Comunidades melhor acompanhadas.**

AquaPonto é uma aplicação web para organizar informação pública sobre pontos de água em Viana, Luanda, e receber sinais comunitários que possam orientar verificação e intervenção. O produto separa claramente o registo cartográfico do estado operacional: um ponto vindo do mapa não é uma confirmação de que está aberto, acessível ou que a água é potável.

## Stack simples

- Frontend: HTML, CSS e JavaScript sem React.
- Backend: Node.js + Express.
- Dados: SQLite local com `better-sqlite3`.
- Fonte pública: OpenStreetMap através da Overpass API.
- Mapa: Leaflet + tiles OpenStreetMap, com atribuição.

## Execução local

```bash
npm install
cp .env.example .env
npm run dev
```

Abrir `http://localhost:3000`. O endpoint de saúde é `http://localhost:3000/api/health`.

Para validação:

```bash
npm run check
npm test
npm run build
```

A base SQLite é criada automaticamente em `data/aquaponto.db`. A pasta `data/` e os ficheiros `.env` estão excluídos do Git. Para testar a área de gestão, define `AUTH_EMAIL` e `AUTH_PASSWORD` apenas no ambiente local; a aplicação não inclui contas ou credenciais por defeito.

## Dados reais e honestidade da fonte

O servidor consulta o endpoint público da Overpass API por `POST` e procura `amenity=drinking_water`, `amenity=water_point` e `man_made=water_well` na caixa geográfica de trabalho de Viana. Cada ponto guarda tipo OSM, identificador, origem, URL, data de importação e estado `NAO_VERIFICADO`. A consulta tem cache de curta duração para evitar transformar a página pública num proxy ilimitado. Se a fonte estiver indisponível, a aplicação mostra explicitamente o último snapshot real; se não existir snapshot, mostra estado vazio.

A caixa `VIANA_BBOX` é uma aproximação operacional, não uma fronteira administrativa oficial. A próxima fonte institucional angolana só deve ser adicionada quando houver endpoint, licença, formato, campos e autorização verificáveis.

Atribuição: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Referência de contexto: [UNICEF Angola — Mapping of Water Systems and Points at the Municipal level](https://www.unicef.org/angola/).

## Ocorrências e gestão

A pessoa escolhe um ponto existente, categoria e descrição. A ocorrência começa em `PENDENTE_DE_VERIFICACAO`, recebe uma referência única e tem limite transitório de cinco submissões por endereço em dez minutos. A gestão exige sessão configurada por ambiente, valida papéis `admin` ou `technician`, mantém histórico de estados e auditoria. Intervenções concluídas exigem descrição e resultado.

## Limitações da publicação Vercel

A versão usa SQLite, como solicitado. Em Vercel, o sistema de ficheiros de uma função é efémero e não deve ser tratado como armazenamento persistente de ocorrências. A consulta pública/Overpass e a interface funcionam, mas uma operação real precisa de volume persistente ou migração futura para uma base gerida. Esta limitação deve ser resolvida antes de recolher dados comunitários de produção.

## Segurança e dados

Não colocar `.env`, passwords, tokens de candidatura, chaves privadas ou dados pessoais reais no repositório. O backend valida entradas, usa queries parametrizadas, limita o tamanho do JSON, aplica cookies `HttpOnly`/`SameSite=Lax`, CSRF para mutações, escaping no frontend e cabeçalhos básicos de segurança. Não recolhemos contacto por defeito e a política de privacidade deve ser definida antes de uso público continuado.

## GitHub e Vercel

Antes de publicar, executar `npm run check`, `npm test` e `npm run build`, verificar que não existem ficheiros sensíveis no histórico e gerar o ZIP final. A ligação ao GitHub deve ser feita pelo repositório canónico da plataforma, sem tokens em shell e sem criar cópia paralela. Depois de o repositório estar ligado, importar o projeto na Vercel, definir as variáveis de ambiente necessárias e validar `/api/health`, consulta Overpass e acesso protegido.
