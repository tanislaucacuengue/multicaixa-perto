# GitHub e Vercel

## Antes de publicar

Executar `pnpm check`, `pnpm test`, `pnpm build` e confirmar que não existem ficheiros `.env` ou credenciais no histórico. O repositório deve conter `pnpm-lock.yaml`, `Dockerfile`, `.env.example`, migrações Drizzle e documentação.

A ligação ao GitHub é uma acção de propriedade do utilizador. No ambiente Manus, deve ser feita pelo fluxo de repositório canónico e confirmação apresentado pela plataforma; não criar um repositório paralelo com `gh repo create` nem colocar tokens numa shell. Depois de o projecto estar no GitHub, a Vercel pode importar o repositório e criar deployments para pushes e pull requests. A documentação oficial diz que a integração GitHub da Vercel pode criar deployments de cada push por defeito: [Deploying GitHub Projects with Vercel](https://vercel.com/docs/git/vercel-for-github).

## Configuração externa

Na Vercel, configurar pelo painel as variáveis equivalentes às usadas em `.env.example`, nos ambientes Preview e Production conforme necessário. `DATABASE_URL` deve apontar para uma base MySQL/MariaDB acessível pela função Node. A aplicação não funciona com uma URL de base de dados fictícia. Os segredos de autenticação Manus só devem ser usados se o projecto continuar a utilizar esse fornecedor; caso se pretenda publicar fora do ambiente Manus, deve-se substituir o adapter de autenticação por um fornecedor próprio e rever cookies, callback e autorização.

A fonte OSM/Overpass não exige chave privada. O mapa usa tiles públicos com atribuição. Mesmo assim, deve existir um limite de frequência e deve-se evitar transformar uma página pública em proxy ilimitado de consultas externas.

## Vercel e Express

A documentação oficial actual da Vercel indica que aplicações Express podem ser publicadas como uma Vercel Function com exportação da aplicação Express: [Express on Vercel](https://vercel.com/docs/frameworks/backend/express). Esta versão mantém uma entrada Express separada do frontend Vite e não depende de Apache. Antes de ligar a produção, confirmar no projecto Vercel o comando de build, as variáveis e a forma de servir a SPA Vite; a documentação da Vercel recomenda uma rewrite para deep links de SPAs Vite quando necessário: [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite).

O preview gerido pelo Manus e a publicação na Vercel são destinos diferentes. Um build verde não comprova que a base de dados, o callback de autenticação e as variáveis da Vercel estão configurados. Depois de importar o repositório, validar `/api/health`, a consulta OSM, o login, a submissão de ocorrência e o acesso negado a perfis sem permissão.

## Checklist de publicação

- Repositório GitHub privado ou com revisão de dados adequada.
- Base MySQL/MariaDB dedicada, com backups e TLS.
- `DATABASE_URL` configurada apenas no ambiente Vercel.
- Variáveis OAuth configuradas com callback da URL de produção.
- `pnpm build` concluído sem erros.
- Página pública mostra fonte, data e limitações.
- Área operacional recusada sem sessão e sem perfil autorizado.
- Não existem pontos fictícios misturados com dados OSM.
- Domínio e política de privacidade definidos antes de recolher contactos reais.
