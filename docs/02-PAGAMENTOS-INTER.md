# Pagamento por cartão e depósito automático no Banco Inter

> Não sou consultor financeiro nem contador. O que está aqui é a parte técnica; taxas, prazos, tributos e enquadramento fiscal devem ser confirmados com o provedor escolhido e com o seu contador.

## Como o dinheiro chega até você

Nenhum site recebe dinheiro direto do cartão. O caminho é sempre este:

```
Cliente digita o cartão   →   Adquirente/gateway         →   Sua conta no Banco Inter
(na página do provedor)       (Stripe ou Mercado Pago)       (repasse automático agendado)
                                      ↓
                            avisa o seu site (webhook)
                                      ↓
                            site libera o link de download
```

O que o seu site faz: cria a cobrança, recebe o aviso de pagamento aprovado, confere a assinatura desse aviso e libera o download. **Os dados do cartão nunca passam pelo seu servidor** — isso reduz muito a sua exposição a regras de segurança de cartão (PCI-DSS, questionário SAQ-A).

O que faz o dinheiro cair no Inter: o **cadastro da sua conta bancária no painel do provedor**, junto com o repasse automático. É uma configuração de painel, não de código.

---

## Opção A — Stripe

Boa para vender em reais, dólares e para clientes de fora do Brasil (útil para as versões em inglês e chinês do site).

**1. Abrir a conta**
<https://dashboard.stripe.com/register> → conta empresarial → CNPJ ou CPF, endereço, atividade.

**2. Cadastrar a conta do Banco Inter**
Painel Stripe → **Configurações** → **Dados bancários e cambiais** → adicionar conta:

| Campo | Valor |
|---|---|
| Banco | **077 — Banco Inter S.A.** |
| Agência | `0001` (padrão do Inter) |
| Conta | número **com o dígito** |
| Titular | precisa ser o mesmo CPF/CNPJ da conta Stripe |

Ainda em Configurações, procure a seção de **repasses/payouts** e deixe o repasse **automático** com a periodicidade que preferir (diária, semanal ou mensal). A partir daí, cada venda aprovada vira um depósito na sua conta do Inter, sem você fazer nada.

O primeiro repasse costuma demorar mais que os seguintes, por causa da verificação inicial da conta.

**3. Pegar as chaves**
Painel → **Desenvolvedores** → **Chaves de API** → copie a chave secreta (`sk_live_...`).

```bash
npx wrangler secret put STRIPE_SECRET_KEY
```

**4. Configurar o aviso de pagamento (webhook)**
Painel → **Desenvolvedores** → **Webhooks** → **Adicionar endpoint**:

- URL: `https://gitasimulations.com/api/webhooks/stripe`
- Eventos: `checkout.session.completed` e `checkout.session.async_payment_succeeded`

Copie o **signing secret** (`whsec_...`):

```bash
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npm run deploy
```

**5. Testar**
Ainda em modo de teste, compre um produto usando o cartão `4242 4242 4242 4242`, validade futura e CVC qualquer. O download precisa liberar sozinho na página de obrigado. Depois ative o modo produção e troque as chaves.

---

## Opção B — Mercado Pago

Boa se a maior parte das vendas for no Brasil: aceita cartão parcelado e é familiar para o comprador brasileiro.

1. Crie a conta em <https://www.mercadopago.com.br/> (recomendo conta de pessoa jurídica se você tiver CNPJ).
2. Painel do vendedor → **Seu negócio** → **Configurações** → cadastre a conta do Banco Inter e ative a **retirada/transferência automática** do saldo para essa conta. Sem isso, o dinheiro fica parado na carteira do Mercado Pago.
3. **Suas integrações** → crie uma aplicação → copie o *Access Token* de produção e o segredo de webhook.
4. No `wrangler.toml`, deixe `PAYMENT_PROVIDER = "mercadopago"`. Depois:

```bash
npx wrangler secret put MP_ACCESS_TOKEN
npx wrangler secret put MP_WEBHOOK_SECRET
npm run deploy
```

5. Webhook: `https://gitasimulations.com/api/webhooks/mercadopago`, evento **Pagamentos**.

O código já valida a assinatura dos dois provedores e ignora avisos não assinados.

---

## Qual escolher

| | Stripe | Mercado Pago |
|---|---|---|
| Cliente fora do Brasil | forte | fraco |
| Cartão parcelado no Brasil | limitado | forte |
| Cobrança em dólar | sim | não |
| Repasse ao banco | automático, agendável | automático depois de configurado |

Dá para começar por um e trocar depois: é uma linha no `wrangler.toml` e dois segredos. Os pedidos antigos continuam no banco.

**Taxas** mudam com frequência e variam por conta. Confira antes de decidir:
<https://stripe.com/br/pricing> e <https://www.mercadopago.com.br/custos-de-receber>.

---

## Pix caindo direto no Inter (opcional)

O Banco Inter tem API própria de cobrança com Pix. Como o dinheiro entra direto na conta Inter, não há repasse nem intermediário — costuma sair bem mais barato que cartão. Vale como **forma adicional**, ao lado do cartão:

1. Internet Banking PJ do Inter → **Aplicações** → **Minhas Aplicações** → criar aplicação com o escopo de cobrança.
2. Baixe o certificado digital (`.crt` e `.key`) e guarde as credenciais.
3. O Worker gera a cobrança Pix, mostra o QR Code e recebe o aviso de liquidação por webhook — o mesmo desenho já usado para o cartão.

Atenção: o Cloudflare Workers não faz conexão com certificado de cliente (mTLS) sem configuração extra — o caminho suportado é o **mTLS da Cloudflare**, cadastrando o certificado do Inter em Zero Trust e usando um binding `mtls_certificates` no `wrangler.toml`. Peça isso quando quiser implementar; a estrutura do código já está separada para receber um terceiro provedor.

---

## Antes de vender de verdade

- **Nota fiscal**: venda de software costuma gerar obrigação fiscal municipal. Combine com o seu contador antes da primeira venda.
- **Reembolso e arrependimento**: o Código de Defesa do Consumidor dá 7 dias de arrependimento em compras pela internet. Publique uma política clara de reembolso.
- **Termos de licença**: descreva o que o cliente pode fazer com o programa (uso individual, comercial, número de máquinas).
- **Contestação de cobrança (chargeback)**: guarde os registros de pedido e download; o painel já mostra data, e-mail e quantidade de downloads de cada pedido.
