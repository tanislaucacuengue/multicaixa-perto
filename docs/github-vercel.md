# GitHub e Vercel

1. Executar `npm run check`, `npm test` e `npm run build`.
2. Confirmar que `.env`, `data/*.db`, tokens e chaves não estão no repositório.
3. Gerar o ZIP final antes de publicação externa.
4. Guardar e empurrar o código pelo repositório canónico GitHub autorizado pela plataforma.
5. Criar/importar o projeto Vercel a partir do repositório ligado.
6. Definir as variáveis necessárias em Preview e Production. `OVERPASS_URL` não precisa de chave privada; `AUTH_EMAIL` e `AUTH_PASSWORD` devem ser configurados apenas se a gestão for utilizada.
7. Validar `/api/health`, a página pública, o pedido de pontos e a recusa da área de gestão sem sessão.

A ligação do GitHub é propriedade do utilizador e não deve ser substituída por um repositório paralelo nem por tokens numa shell. A URL de produção só deve ser comunicada depois de o deployment estar `READY`.
