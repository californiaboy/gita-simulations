# Histórico de versões

Cada ciclo de melhoria gera uma versão inteira. O número aparece no nome dos arquivos entregues (`gita-simulations-v2.zip`, `Gita-Simulations-01-Cloudflare-v2.pdf`), no arquivo `VERSION` do projeto e na barra superior do site, como `BUILD 2`.

Para saber qual versão está publicada, olhe a barra superior do próprio site.

---

## v3 — 15 de agosto de 2026

Instalação pelo navegador, sem terminal.

**Instalação**

- Banco D1 e balde R2 passam a ser criados automaticamente na primeira publicação — o identificador do banco saiu do `wrangler.toml`
- Estrutura do banco convertida em migrações numeradas, aplicadas sozinhas a cada publicação
- Publicação a partir de um repositório do GitHub, pelo painel da Cloudflare, sem nenhum comando
- Botão *Deploy to Cloudflare* no README
- Manual de instalação reescrito: caminho pelo navegador primeiro, terminal como alternativa

**Diagnóstico**

- O painel mostra uma lista de verificação da instalação, apontando o que falta e onde resolver
- Falta de `AUTH_SECRET` ou de `ADMIN_BOOTSTRAP_TOKEN` devolve mensagem explicativa em vez de erro genérico
- Site e catálogo continuam respondendo mesmo antes das migrações rodarem
- O diagnóstico informa apenas se cada peça existe, nunca o valor de um segredo
- A versão publicada passa a viajar do `wrangler.toml` até a resposta da API

**Testes**

- 40 testes de backend e 8 novos testes de instalação incompleta

**Documentação**

- Manual 01 reescrito como *Instalação*
- Manual 05 atualizado: a migração manual da categoria deixou de ser necessária

---

## v2 — 15 de agosto de 2026

Busca, filtros e categorias no catálogo.

**Site público**

- Barra de busca acima do catálogo, procurando em nome, frase, resumo, recursos, código e versão
- Busca que ignora acentos e atravessa os três idiomas: o texto em português, inglês e chinês indexa o mesmo programa
- Filtros por tipo (todos, pagos, gratuitos) e por área, com oito categorias
- Ordenação por relevância, nome, mais recentes, menor preço, maior preço e mais baixados
- Trecho encontrado destacado no cartão
- Filtros gravados no endereço: a busca vira um link compartilhável
- O radar do topo passa a mostrar o resultado da busca, não o catálogo inteiro
- Tecla `/` leva ao campo de busca; `Esc` limpa

**Backend**

- Coluna `category` nos programas, com índice de consulta
- Migração `db/migrations/002-categoria.sql` para quem já publicou a v1
- A leitura do `.tar.gz` passa a sugerir a área do programa, sem sobrescrever escolha já feita

**Painel**

- Campo de categoria no editor, com a área aparecendo na lista de programas

**Desempenho**

- Busca e ordenação acontecem no navegador, sobre o catálogo já carregado: nenhuma consulta extra ao servidor
- Espera de 220 ms na digitação, para não redesenhar a tela a cada tecla

**Documentação**

- Manual 05 — Catálogo, busca e categorias

---

## v1 — 15 de agosto de 2026

Primeira versão numerada. Reúne a construção inicial e o ciclo de som e interface.

**Site público**

- Catálogo de programas pagos e seção separada de gratuitos
- Três idiomas com troca instantânea: português do Brasil, inglês americano e chinês simplificado
- Radar do topo com os programas reais: nome ao passar o cursor, clique direto para a página, azul para pago e verde para gratuito
- Efeitos sonoros de console sintetizados pelo navegador, desligados por padrão, com botão `♪`
- Revelação por rolagem, esqueletos de carregamento, sequência de inicialização e seção ativa no menu
- Movimento e som desativados automaticamente para quem pediu menos movimento no sistema

**Backend**

- Cloudflare Workers com D1 (banco) e R2 (arquivos privados)
- Checkout por cartão via Stripe ou Mercado Pago, com verificação de assinatura nos webhooks
- Links de download assinados, com prazo de 72 horas e limite de 5 usos
- Leitura automática do `.tar.gz`: encontra README e arquivos principais e escreve a ficha do produto nos três idiomas

**Painel**

- Cadastro, edição, publicação e exclusão de programas
- Envio do pacote com barra de progresso e cálculo de SHA-256
- Pedidos, receita e downloads
- Edição dos textos do site nos três idiomas
- Senha PBKDF2, sessão assinada, trava contra força bruta e registro de auditoria

**Documentação**

- Manual 01 — Instalação no Cloudflare
- Manual 02 — Pagamentos e Banco Inter
- Manual 03 — Segurança e HTTPS
- Manual 04 — Som e aparência

---

## Como numerar o próximo ciclo

1. Rode `bash bump-version.sh N` — ele atualiza o `VERSION`, o `SITE_VERSION` do `wrangler.toml` e o `BUILD` de todas as páginas.
2. Acrescente a entrada nova no topo deste histórico.
3. Gere os PDFs; os scripts leem o `VERSION` e nomeiam os arquivos sozinhos.
