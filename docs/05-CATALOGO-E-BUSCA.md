# Catálogo, busca e categorias

Chegou na v2. Explica como o visitante encontra um programa no seu catálogo e como você organiza esse catálogo pelo painel.

## Nada a fazer para atualizar

A partir da v3, o banco é atualizado por migrações que rodam sozinhas a cada publicação. A categoria já entra nesse processo — você não precisa executar nada à mão.

## A barra de busca

Fica logo acima do catálogo e controla as duas seções ao mesmo tempo — pagos e gratuitos.

| Controle | O que faz |
|---|---|
| Campo de busca | procura em nome, frase curta, resumo, recursos, código e versão |
| Todos / Pagos / Gratuitos | mostra ou esconde cada seção |
| Área | filtra pela categoria do programa |
| Ordenar | relevância, nome, mais recentes, menor preço, maior preço, mais baixados |
| Limpar filtros | aparece só quando algum filtro está ativo |

Três detalhes que fazem diferença no uso:

- **A busca ignora acentos.** Quem digita `termica` encontra `Térmica`. Quem digita `TERMICA` também.
- **A busca atravessa os idiomas.** O texto em português, inglês e chinês entra no índice do mesmo programa. Um visitante chinês que digitar o nome em inglês encontra o produto, e vice-versa.
- **A tecla `/` leva direto ao campo de busca**, de qualquer lugar da página. `Esc` limpa o que foi digitado.

O trecho encontrado aparece **destacado em verde** no nome e na frase curta do cartão, para a pessoa entender por que aquele resultado apareceu.

## A busca fica no endereço

Os filtros são gravados na barra de endereço enquanto a pessoa usa. Isso significa que este link:

```
https://gitasimulations.com/?q=malha&cat=fem&sort=downloads
```

reabre exatamente a mesma busca. Serve para você mandar por e-mail um recorte do catálogo, ou anunciar uma área específica.

## O radar acompanha o filtro

Os pontos no radar do topo mostram **o resultado da busca**, não o catálogo inteiro. Filtrando por “Fluidos (CFD)”, o radar mostra só os programas de fluidos. É a mesma informação em duas leituras: lista para comparar, radar para ter a noção do conjunto.

## As categorias

São oito, fixas:

| Código | Português | Inglês | Chinês |
|---|---|---|---|
| `cfd` | Fluidos (CFD) | Fluid dynamics (CFD) | 流体力学 (CFD) |
| `fem` | Estruturas (FEM) | Structures (FEM) | 结构力学 (FEM) |
| `thermal` | Térmica | Heat transfer | 传热 |
| `optics` | Óptica | Optics | 光学 |
| `electromagnetics` | Eletromagnetismo | Electromagnetics | 电磁学 |
| `molecular` | Molecular | Molecular | 分子模拟 |
| `math` | Matemática | Mathematics | 数学计算 |
| `outro` | Outros | Other | 其他 |

**A leitura do pacote sugere a categoria sozinha.** Ao clicar em *Ler pacote e escrever a descrição*, o site examina o conteúdo do `.tar.gz` e propõe a área. Se você já tinha escolhido uma categoria diferente de “Outros”, a sua escolha é mantida — a sugestão automática nunca sobrescreve uma decisão sua.

### Criar ou renomear categorias

1. Em `public/assets/i18n.js`, acrescente o código à lista `CATEGORIES`.
2. No mesmo arquivo, escreva o nome nos três idiomas: `'cat.acustica': 'Acústica'` no bloco `pt`, e o equivalente em `en` e `zh`.
3. Em `src/analyze.js`, inclua o código na lista de categorias do texto de instrução, para que a leitura automática possa sugeri-lo.
4. Em `src/index.js`, acrescente o código à constante `CATEGORIES`, que valida o que vem da leitura automática.

Publique com `npm run deploy`. Programas já cadastrados continuam na categoria antiga até você trocar no painel.

## Por que a busca não pesa no servidor

O catálogo inteiro é buscado **uma vez** quando a página abre e fica guardado na memória do navegador. Digitar, filtrar, ordenar e trocar de idioma acontece ali mesmo, sem nova consulta ao servidor. O resultado: resposta instantânea e nenhum custo extra na Cloudflare, por mais que a pessoa mexa nos filtros.

A digitação tem uma espera curta (220 milissegundos) antes de filtrar, para não redesenhar a tela a cada tecla.

Esse desenho atende bem até algumas centenas de programas. Se um dia o catálogo passar disso, a busca deve migrar para o servidor — o ponto de troca é a função `applyFilters` em `public/assets/app.js`.

## Quando nada é encontrado

O site mostra um aviso convidando a trocar o termo ou limpar os filtros, e — se o som estiver ligado — toca o bipe grave uma única vez, na transição para “nada encontrado”. Não repete a cada tecla digitada.
