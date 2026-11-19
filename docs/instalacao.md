# Instalação local

## Requisitos

Usar Node.js 22 ou compatível, pnpm 10.18.0 e uma base MySQL/MariaDB. XAMPP pode fornecer Apache/PHP/MySQL para projectos legados, mas esta versão do AquaPonto executa o servidor com Node/Express para ser mais simples de manter e transportar para serviços de alojamento modernos.

## Passos

1. Copiar o projecto e executar `pnpm install`.
2. Copiar `.env.example` para `.env`.
3. Preencher `DATABASE_URL` com uma base vazia ou dedicada.
4. Preencher as variáveis Manus/OAuth do ambiente onde a autenticação estiver activa.
5. Executar `pnpm db:migrate`.
6. Executar `pnpm dev` e abrir `http://localhost:3000`.

Não existe password de administrador embutida no código. A conta proprietária do ambiente Manus é elevada pelo helper existente; para outras contas, a promoção para `admin` ou `technician` deve ser feita com um procedimento controlado e nunca através de uma password padrão.

## Diagnóstico rápido

Se a página abrir mas os pontos não aparecerem, consultar `/api/health`, verificar acesso de saída HTTPS ao Overpass e ler o aviso de fonte na página. Se o Overpass falhar, o sistema usa o snapshot OSM público datado de 17/11/2026 e informa esse facto.

Se o painel mostrar “Acesso reservado”, iniciar sessão através de Manus. Se mostrar “Perfil sem acesso operacional”, a conta está autenticada mas não tem `admin` ou `technician`.

Em alterações de schema, gerar e aplicar uma migração com `pnpm db:push`, verificar o SQL produzido em `drizzle/` e executar `pnpm check` e `pnpm build`. Evitar alterações destrutivas: a base de desenvolvimento/publicação pode ser partilhada.
