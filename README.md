# Gita Simulations — site de venda de software de simulação

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/SEU-USUARIO/gita-simulations)

> Depois de subir este projeto para o seu GitHub, troque `SEU-USUARIO` no endereço do botão acima. Clicando nele, a Cloudflare clona o repositório, cria o banco e o armazenamento e publica o site.

Site completo (frontend + backend) em três idiomas — **português do Brasil, inglês americano e chinês simplificado** — para vender programas de simulação em pacote `.tar.gz`, com pagamento por cartão de crédito e uma área de programas gratuitos.

Paleta: preto do espaço, azul do feixe e verde de terminal — as cores de *Independence Day* (o filme é de 1996, não 1993).

---

## Comece por aqui

| Manual | Assunto |
|---|---|
| [`docs/00-HISTORICO.md`](docs/00-HISTORICO.md) | o que mudou em cada versão |
| [`docs/01-INSTALACAO.md`](docs/01-INSTALACAO.md) | instalar e publicar — pelo navegador, sem terminal |
| [`docs/02-PAGAMENTOS-INTER.md`](docs/02-PAGAMENTOS-INTER.md) | cartão de crédito e depósito automático no Banco Inter |
| [`docs/03-SEGURANCA-HTTPS.md`](docs/03-SEGURANCA-HTTPS.md) | HTTPS, firewall e proteção do painel |
| [`docs/04-SOM-E-APARENCIA.md`](docs/04-SOM-E-APARENCIA.md) | efeitos sonoros, animações, cores e fontes |
| [`docs/05-CATALOGO-E-BUSCA.md`](docs/05-CATALOGO-E-BUSCA.md) | busca, filtros, categorias e a migração da v1 |

Resumo do caminho: subir os arquivos para um repositório no GitHub → no painel da Cloudflare, **Workers & Pages → Create application → Import a repository** → cadastrar os segredos → abrir `/admin.html`.

O banco e o armazenamento são criados automaticamente na primeira publicação. Não é preciso usar terminal em nenhum momento.

## Versão

A versão atual está no arquivo [`VERSION`](VERSION) e aparece como `BUILD` na barra superior do site — assim dá para saber, olhando o site publicado, qual versão está no ar. Cada ciclo de melhoria soma um inteiro e renomeia os arquivos entregues (`gita-simulations-v2.zip`, `Gita-Simulations-01-Cloudflare-v2.pdf`). O que mudou em cada uma fica em [`docs/00-HISTORICO.md`](docs/00-HISTORICO.md).

## O que o site faz

**Para o visitante**
- Catálogo de programas pagos e seção separada de programas gratuitos
- **Busca e filtros**: por texto (ignorando acentos e atravessando os três idiomas), por área e por tipo, com seis ordenações; a busca fica no endereço e vira link compartilhável
- Troca de idioma a qualquer momento, sem recarregar
- **Radar do topo com os programas reais**: cada ponto é um item do catálogo, com nome ao passar o cursor e clique direto para a página; ao filtrar, o radar mostra só o resultado
- **Efeitos sonoros de console**, gerados pelo próprio navegador, desligados por padrão e ligáveis no botão `♪`
- Revelação por rolagem, esqueletos de carregamento e seção ativa no menu — tudo desativado para quem pediu menos movimento no sistema
- Compra por cartão na página do provedor; o link de download aparece assim que o pagamento é aprovado, e também vai por e-mail
- Cada pacote mostra versão, tamanho, plataforma e SHA-256 para conferência

**Para você, em `/admin.html`**
- Cadastrar, editar, publicar e excluir programas
- Enviar o `.tar.gz` com barra de progresso
- **Ler pacote e escrever a descrição**: o site abre o `.tar.gz`, encontra o README e os arquivos principais e preenche nome, frase curta, resumo, descrição e lista de recursos nos três idiomas. Você revisa antes de publicar
- Ver pedidos, receita, downloads
- Editar os textos do topo e da página “A empresa” nos três idiomas
- Trocar a própria senha

## Estrutura

```
src/
  index.js      rotas da API, checkout, webhooks, entrega de arquivos
  auth.js       senha PBKDF2, sessão assinada, trava de força bruta
  payments.js   Stripe e Mercado Pago
  targz.js      abre .tar.gz dentro do Worker (sem dependências)
  analyze.js    monta a descrição do programa a partir do pacote
  utils.js      respostas, hashes, cabeçalhos de segurança
public/
  index.html    home: topo com radar, catálogo, gratuitos, empresa, contato
  produto.html  página do programa e compra
  obrigado.html retorno do pagamento com o link de download
  admin.html    painel
  404.html      endereço não encontrado
  assets/
    style.css   identidade visual inteira, em variáveis de cor
    app.js      site público
    admin.js    painel
    i18n.js     textos da interface nos três idiomas
    sound.js    bipes de console sintetizados (sem arquivo de áudio)
    motion.js   revelação, inicialização e feedback
migrations/
  0001_...      tabelas e índices
  0002_...      textos iniciais do site
                (rodam sozinhas a cada publicação; nunca edite uma já publicada)
```

## Como funciona a leitura automática do pacote

1. O `.tar.gz` é descompactado pelo `DecompressionStream` nativo do Worker.
2. O `tar` é lido bloco a bloco; arquivos de texto são separados dos binários.
3. README, documentação, `setup.py`, `CMakeLists.txt`, `package.json` e arquivos principais recebem prioridade; o conjunto é limitado a ~45 mil caracteres.
4. Com `ANTHROPIC_API_KEY` configurada, esse material vira uma ficha de catálogo nos três idiomas. Sem a chave, o site monta um resumo a partir das primeiras linhas do README.
5. Nada é publicado sozinho: o texto entra no formulário para você revisar.

Pacotes acima de `MAX_ANALYZE_MB` (30 MB por padrão) são aceitos para venda, mas não passam pela leitura automática.

## Escolhas técnicas

- **Sem etapa de build.** O frontend é HTML, CSS e JavaScript de módulo. Editar uma página é abrir o arquivo e salvar.
- **Som sem arquivos.** Os efeitos são sintetizados pela Web Audio API: nenhum `.mp3` para hospedar, nenhuma requisição extra, nada tocando sem o visitante pedir.
- **R2 privado.** O `.tar.gz` só sai por um link assinado, com prazo e limite de downloads.
- **Preço por idioma.** Reais para a versão em português; dólar para inglês e chinês, com valor fixo ou convertido pela cotação em Ajustes.
- **Trocar de provedor de pagamento** é mudar uma linha do `wrangler.toml` e gravar dois segredos.

## Licença

Código do site: seu, para usar como quiser. Os programas vendidos seguem a licença que você definir em cada produto.
