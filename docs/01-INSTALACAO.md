# Instalação

Há dois caminhos. **O primeiro não usa terminal nenhuma vez** — é tudo no navegador, e é o recomendado. O segundo, pelo terminal, está no fim para quem prefere.

Tempo estimado: 30 a 45 minutos na primeira vez, incluindo as esperas.

---

# Caminho A — pelo navegador (recomendado)

## O que você vai precisar

- Uma conta na **Cloudflare** (grátis)
- Uma conta no **GitHub** (grátis) — é de onde a Cloudflare lê os arquivos do site
- Um **cartão cadastrado na Cloudflare**. O R2, que guarda os `.tar.gz`, exige cartão para ser ativado mesmo dentro da cota gratuita. Cadastrar cartão não gera cobrança por si só.

## Passo 1 — Colocar o projeto no GitHub

1. Entre em <https://github.com> e crie sua conta.
2. Clique em **New repository**. Dê o nome `gita-simulations`. Pode deixar **Private**.
3. Na página do repositório vazio, clique em **uploading an existing file**.
4. Descompacte o `gita-simulations-v3.zip` no seu computador e **arraste todos os arquivos e pastas de dentro** para a página do GitHub.
5. Clique em **Commit changes**.

Atenção a um detalhe que costuma dar erro: arraste o **conteúdo** da pasta, não a pasta em si. Na raiz do repositório precisam aparecer `wrangler.toml`, `package.json`, e as pastas `src`, `public`, `migrations` e `docs`.

## Passo 2 — Publicar pela Cloudflare

1. Entre em <https://dash.cloudflare.com>.
2. Menu lateral → **Workers & Pages** → **Create application**.
3. Escolha **Import a repository** e autorize a Cloudflare a acessar sua conta do GitHub. Na tela do GitHub, você pode liberar só o repositório `gita-simulations`.
4. Selecione o repositório e clique em **Save and Deploy**.

A Cloudflare lê o `wrangler.toml`, percebe que o projeto precisa de um banco D1 e de um balde R2, **cria os dois sozinha**, aplica as migrações do banco e publica o site. Isso é o que antes exigia meia dúzia de comandos.

No fim aparece um endereço parecido com `https://gita-simulations.SEU-USUARIO.workers.dev`. Abra: o site já está no ar, com HTTPS.

Se abrir e o catálogo estiver vazio, está certo — ainda não há programas cadastrados.

## Passo 3 — Cadastrar os segredos

Os segredos ficam fora do código de propósito. No painel: **Workers & Pages** → `gita-simulations` → **Settings** → **Variables and Secrets** → **Add**.

Para cada um, escolha o tipo **Secret** (e não *Text*), para o valor ficar criptografado e invisível depois de salvo.

| Nome | Valor | Obrigatório |
|---|---|---|
| `AUTH_SECRET` | uma frase longa e aleatória, 40+ caracteres | sim |
| `ADMIN_BOOTSTRAP_TOKEN` | outra frase longa; usada uma única vez | sim |
| `STRIPE_SECRET_KEY` | chave secreta do Stripe | para vender |
| `STRIPE_WEBHOOK_SECRET` | segredo do webhook do Stripe | para vender |
| `ANTHROPIC_API_KEY` | chave da API da Anthropic | opcional |
| `RESEND_API_KEY` | chave do Resend | opcional |

Para gerar as frases aleatórias sem instalar nada, use um gerador de senhas confiável (o do seu gerenciador de senhas serve) pedindo 48 caracteres. **Guarde as duas em lugar seguro.**

Usando Mercado Pago em vez de Stripe: cadastre `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET`, e troque `PAYMENT_PROVIDER` para `mercadopago` — essa está em **Variables** (tipo *Text*), não em Secrets.

Depois de salvar, clique em **Deploy** para o Worker recarregar com os segredos novos.

## Passo 4 — Ligar o seu domínio

1. No painel, **Add a site** → digite `gitasimulations.com`.
2. A Cloudflare mostra dois *nameservers*. Entre no site onde você registrou o domínio (Registro.br, GoDaddy, Namecheap…) e substitua os nameservers pelos dois indicados. A propagação leva de minutos a algumas horas.
3. Volte ao Worker → **Settings** → **Domains & Routes** → **Add** → **Custom domain** → `gitasimulations.com`. Repita para `www.gitasimulations.com`.
4. Ainda em **Settings** → **Variables**, ajuste `SITE_URL` para `https://gitasimulations.com` e clique em **Deploy**.

O certificado HTTPS sai automaticamente. Os ajustes de segurança recomendados estão no Manual 03.

## Passo 5 — Criar o seu administrador

1. Abra `https://gitasimulations.com/admin.html`.
2. A tela mostra uma **lista de verificação da instalação**. Tudo que estiver marcado com `[ ]` ainda falta; a própria lista diz onde resolver.
3. Clique em **Primeiro acesso** e informe: seu e-mail, o valor de `ADMIN_BOOTSTRAP_TOKEN` e uma senha de no mínimo 12 caracteres.
4. Entre com e-mail e senha.

Esse caminho só funciona enquanto não existir nenhum administrador. Depois disso ele é recusado, mesmo com o token correto.

## Passo 6 — Publicar o primeiro programa

No painel do site:

1. **Novo programa** → escreva o nome em português → **Salvar programa**.
2. Escolha o arquivo `.tar.gz` → **Enviar arquivo**.
3. **Ler pacote e escrever a descrição** → o site abre o pacote, procura o README e preenche nome, resumo, descrição e recursos nos três idiomas.
4. Revise os textos, defina preço e categoria (ou marque **Gratuito**).
5. Mude de **Rascunho** para **Publicado** e salve.

Volte à página inicial: o programa aparece no catálogo e como um ponto no radar do topo.

## Como atualizar o site depois

Edite o arquivo direto no GitHub, pelo navegador: abra o arquivo, clique no lápis, altere e confirme. **A Cloudflare publica sozinha**, em cerca de um minuto, e aplica migrações de banco novas se houver.

Quando eu entregar uma versão nova, suba os arquivos alterados pelo mesmo caminho do Passo 1.

Para saber qual versão está publicada, olhe o `BUILD` na barra superior do site.

---

# Caminho B — pelo terminal

Para quem prefere linha de comando. Faz exatamente a mesma coisa.

```bash
# uma vez
npm install
npx wrangler login

# publica (cria banco e balde na primeira vez, aplica migrações e sobe o site)
npm run deploy

# segredos
npx wrangler secret put AUTH_SECRET
npx wrangler secret put ADMIN_BOOTSTRAP_TOKEN
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put ANTHROPIC_API_KEY      # opcional
npx wrangler secret put RESEND_API_KEY         # opcional
```

Precisa do Node.js 20 ou maior (<https://nodejs.org>).

Para trabalhar no seu computador antes de publicar, crie um arquivo `.dev.vars` a partir do `.dev.vars.example` e rode:

```bash
npm run db:apply:local
npx wrangler dev
```

Abra <http://localhost:8787>. Nada disso afeta o site publicado.

---

# Manutenção

| Tarefa | Pelo navegador | Pelo terminal |
|---|---|---|
| Publicar alteração | editar no GitHub e confirmar | `npm run deploy` |
| Ver erros ao vivo | Worker → **Logs** → *Begin log stream* | `npm run logs` |
| Backup do banco | D1 → banco → **Export** | `npm run db:backup` |
| Consultar o banco | D1 → banco → **Console** | `npx wrangler d1 execute gita-db --remote --command="..."` |
| Ver uso e cotas | Worker → **Metrics** | — |

Guarde os backups fora da Cloudflare.

# Sobre o banco de dados

O banco é criado e atualizado por **migrações**, os arquivos numerados na pasta `migrations/`. Elas rodam automaticamente a cada publicação, e cada uma roda uma única vez.

A regra prática: **nunca edite uma migração já publicada.** Para mudar o banco, crie um arquivo novo com o número seguinte (`0003_...sql`). Assim seu banco de produção nunca é recriado nem perde dados.

# Quando algo dá errado

| Sintoma | Causa provável | Solução |
|---|---|---|
| Painel diz que falta `AUTH_SECRET` | segredo não cadastrado | Passo 3, e clique em **Deploy** depois de salvar |
| Lista de verificação diz "banco não criado" | migrações não aplicadas | publique de novo; se persistir, veja o log da publicação em **Settings → Builds** |
| A publicação falha no GitHub | arquivos na pasta errada | o `wrangler.toml` precisa estar na **raiz** do repositório |
| Erro de R2 não habilitado | R2 sem cartão cadastrado | painel → **R2** → ative o serviço e publique de novo |
| Pagamento aprovado e download não libera | webhook não configurado | Manual 02 |
| "Não foi possível ler o pacote" | não é um `.tar.gz` válido | recompacte com `tar czf nome.tar.gz pasta/` |
| Erro 1101 ou "exceeded CPU" ao enviar pacote | limite do plano gratuito | veja a observação abaixo |

# Sobre o plano gratuito

O site público — catálogo, busca, compra e download — funciona bem no plano gratuito da Cloudflare. As páginas e arquivos estáticos nem contam na cota, e o R2 não cobra banda de saída.

Três operações do painel, porém, passam do limite de 10 ms de processamento por requisição do plano gratuito: o **login**, o **envio do pacote** e a **leitura automática do `.tar.gz`**. Para elas, hoje, é preciso o plano Workers Paid (US$ 5/mês). Uma versão futura vai mover esse trabalho para o navegador do administrador, o que resolve a limitação.

# Custos

Workers, D1 e R2 têm cota gratuita que atende bem um catálogo pequeno. Acima dela, o plano Workers pago parte de US$ 5/mês, e o R2 cobra por GB armazenado **sem cobrar pela banda de download** — vantagem grande para arquivos pesados. Os valores mudam com o tempo; confirme em <https://developers.cloudflare.com/workers/platform/pricing/> e <https://developers.cloudflare.com/r2/pricing/>.
