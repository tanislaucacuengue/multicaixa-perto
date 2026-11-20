# GitHub e Vercel

Este projecto deve continuar no repositório canónico `tanislaucacuengue/aquaponto` e no domínio que já lhe pertence. Não criar um fork, projecto Vercel, domínio, base de dados ou implantação paralelos como atalho. Não alterar owner, slug, `vercel.json` ou remoto para esconder falta de configuração.

Antes de qualquer entrega, confirma o ramo actual e o destino do Git, revê `git diff --check` e `git status`, corre `npm run check`, `npm test` e `npm run build`, e verifica que `.env`, dados SQLite, chaves, passwords e tokens não estão a ser adicionados. Conserva os dados da base; os testes usam ficheiros temporários e fixtures locais que não são publicados como registos reais.

A Vercel só deve usar a ligação, o projecto e o domínio existentes. Não se assume que um deployment novo foi criado nem que um push o publicou. Verifica o estado e a configuração actual no painel oficial antes de uma acção que possa mudar o site público. A URL `https://aquaponto.vercel.app/` é a publicação de referência já indicada pelo utilizador; só declara uma nova publicação depois de confirmar que a implantação correspondente ficou pronta.

A aplicação não está ligada a armazenamento durável. Portanto, enquanto isso não mudar, a configuração de produção mantém a API de leitura em modo temporário, com relatos, importações e outras alterações de dados desligados. Não activar gravações só porque uma variável foi adicionada. Uma futura base persistente exige integração implementada e testada, cópia/migração aprovada, segredos fora do Git e verificação de retenção.
