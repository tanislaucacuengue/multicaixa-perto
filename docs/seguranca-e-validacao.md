# Segurança, privacidade e validação de campo

O formulário público não cria conta de morador. Exige um ponto existente, categoria e descrição e começa sempre em `PENDENTE_DE_VERIFICACAO`. O contacto é opcional e é guardado apenas para eventual seguimento. O painel operacional exige autenticação e verifica o perfil no servidor.

As decisões operacionais preservam histórico. Uma rejeição exige observação. A atualização guarda utilizador, data, estado anterior, estado novo e observação em `state_history`; a operação administrativa também fica em `audit_logs`. O sistema não apaga registos para corrigir o histórico.

A validação no browser melhora a experiência, mas as regras essenciais repetem-se no servidor. O código usa procedimentos protegidos tRPC, limites de comprimento, queries parametrizadas pelo Drizzle e escaping normal do React. As mutações tRPC exigem `X-AquaPonto-Request: 1`, enviado pela própria interface, para dificultar submissões CSRF por formulários externos. O formulário público aplica cinco submissões por endereço em dez minutos; numa publicação distribuída, este limite deve ser movido para Redis ou para o gateway da aplicação.

Os dados OSM devem ser comparados com observação local autorizada. Uma validação de campo deve registar a data, método, pessoa/entidade responsável e observação. Não recolher número de documento, morada residencial exacta ou fotografias identificáveis sem finalidade, autorização e política de retenção adequadas.

O produto é uma ferramenta de organização e comunicação. Não certifica qualidade, não mede caudal e não substitui entidades públicas ou operadores de abastecimento.
