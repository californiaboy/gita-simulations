# Segurança e HTTPS

## Resposta curta sobre o HTTPS

**Você não precisa comprar nem instalar certificado.** Todo domínio ligado à Cloudflare recebe certificado TLS automático e renovado sozinho (Universal SSL), e o mesmo vale para o endereço `*.workers.dev`. O que falta é ajustar quatro chaves no painel para fechar as brechas que sobram.

## Ajustes no painel da Cloudflare (10 minutos)

Painel → seu domínio → **SSL/TLS**:

| Onde | Ajuste | Por quê |
|---|---|---|
| **Overview** | modo **Full (strict)** | impede que alguém no meio do caminho apresente um certificado falso |
| **Edge Certificates** | **Always Use HTTPS** ligado | quem digitar `http://` é redirecionado |
| **Edge Certificates** | **Minimum TLS Version: 1.2** | corta versões antigas e vulneráveis |
| **Edge Certificates** | **HSTS** ligado, 6 meses, incluir subdomínios | o navegador passa a recusar `http://` mesmo antes de conectar |

Ligue o HSTS só depois de confirmar que o site abre bem em HTTPS — ele é difícil de desfazer, porque fica gravado no navegador dos visitantes.

## O que já vem pronto no código

| Proteção | Onde | O que faz |
|---|---|---|
| Cabeçalhos de segurança | `src/utils.js` | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS em toda resposta |
| Senha do admin | `src/auth.js` | PBKDF2-SHA256 com 210 mil iterações e sal aleatório — a senha nunca é guardada |
| Sessão | `src/auth.js` | cookie `HttpOnly`, `Secure`, `SameSite=Strict`, assinado com HMAC e válido por 8 horas |
| Força bruta | `src/index.js` | 5 tentativas erradas travam o login daquele IP por 15 minutos |
| Link de download | `src/index.js` | token assinado, expira em 72 horas, no máximo 5 downloads, um por pedido |
| Webhook | `src/payments.js` | confere a assinatura do provedor e recusa avisos falsos; a janela de 5 minutos bloqueia reenvio de mensagem antiga |
| Arquivos | R2 privado | ninguém baixa o `.tar.gz` sem passar pelo Worker com token válido |
| Segredos | `wrangler secret` | ficam criptografados na Cloudflare, fora do código e fora do Git |

## Proteção extra recomendada para o `/admin.html`

O painel já pede senha, mas o ideal é que ele nem apareça para quem não é você. Use o **Cloudflare Access** (Zero Trust, gratuito para poucos usuários):

1. Painel → **Zero Trust** → **Access** → **Applications** → **Add an application** → *Self-hosted*.
2. Domínio: `gitasimulations.com`, caminho `/admin.html`. Adicione uma segunda aplicação para `/api/admin`.
3. Política: **Allow** → *Emails* → `gitasimulations@gmail.com`.

Resultado: antes de chegar ao site, a Cloudflare pede um código enviado ao seu e-mail. Quem não passa nem vê a tela de login.

## Regras de firewall que valem a pena

Painel → **Security** → **WAF**:

- **Managed Rules** ligado — bloqueia ataques conhecidos.
- **Rate limiting rule**: caminho `/api/admin/login`, 10 requisições por minuto por IP, ação *Block*.
- **Rate limiting rule**: caminho `/api/download/*`, 30 requisições por minuto por IP.
- **Bot Fight Mode** ligado, em **Security** → **Bots**.

## Higiene do dia a dia

- Senha do painel com 16 caracteres ou mais, guardada em gerenciador de senhas; ative verificação em duas etapas na conta Cloudflare e na do provedor de pagamento.
- Nunca coloque `.dev.vars` no Git. O `.gitignore` do projeto já o exclui.
- Troque `AUTH_SECRET` se desconfiar de vazamento: isso derruba todas as sessões e todos os links de download em circulação.
- Faça backup do banco toda semana: `npx wrangler d1 export gita-db --remote --output=backup.sql`.
- Acompanhe erros com `npx wrangler tail` depois de cada publicação.
- A tabela `audit_log` registra login, envio de arquivo, alteração e exclusão de programa, com data e autor.

## Dados pessoais (LGPD)

O site guarda **e-mail, valor, data e programa comprado** — o mínimo para entregar o produto e atender a uma contestação de cobrança. Não guarda dado de cartão, endereço nem documento.

Publique uma página de privacidade dizendo: quais dados você coleta, para quê, por quanto tempo, quem processa o pagamento e como pedir exclusão. E use o e-mail de contato do site como canal do titular dos dados.
