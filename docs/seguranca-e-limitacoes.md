# Segurança e limitações

O AquaPonto não coloca credenciais no código. A conta de gestão é fornecida por variáveis de ambiente e não existe password de demonstração. A base usa queries parametrizadas e o frontend escapa valores antes de os inserir no HTML.

As mutações exigem um token CSRF entregue pelo servidor e os cookies de sessão são `HttpOnly` e `SameSite=Lax`. O endpoint público de ocorrências limita cinco submissões por IP em dez minutos e limita o tamanho do corpo. Esse limite transitório não substitui rate limiting distribuído, WAF ou moderação de produção.

A caixa geográfica de Viana é configurável e aproximada. OSM é colaborativo e pode estar incompleto ou desatualizado. Estado, potabilidade e segurança exigem validação de campo.

SQLite é a escolha de simplicidade pedida para esta entrega. Em Vercel, a função pode perder o disco local entre invocações e instâncias. Assim, a publicação é adequada para demonstração e consulta, não para operar como arquivo comunitário durável sem adicionar armazenamento persistente. A migração futura deve preservar as tabelas e a auditoria.
