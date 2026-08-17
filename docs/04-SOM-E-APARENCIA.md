# Som, animações e aparência

Este manual explica o que o site faz de som e movimento, como mudar tudo isso e como desligar o que você não quiser.

## Como o som funciona

Nenhum arquivo de áudio é baixado. Os bipes são **gerados na hora pelo navegador** (Web Audio API), a partir de ondas e envelopes descritos em `public/assets/sound.js`. Isso significa: zero peso no carregamento da página, zero requisição extra, e som que nunca fica fora de sincronia com a interface.

Três regras foram seguidas de propósito:

1. **Começa desligado.** O visitante liga no botão `♪` da barra superior. A escolha fica gravada no navegador dele.
2. **Nunca toca sozinho.** Navegadores bloqueiam áudio antes do primeiro clique; o site respeita isso e só cria o motor de áudio depois de uma interação.
3. **Cada som significa uma coisa.** Não há som decorativo.

### O vocabulário sonoro

| Nome | Quando toca | Como soa |
|---|---|---|
| `tap` | passando o cursor por botão, cartão ou menu | clique curto e seco |
| `move` | trocando de idioma | subida rápida de dois tons |
| `select` | clicando em botão ou aba | dois bipes ascendentes |
| `ping` | passando pelo blip de um programa no radar | eco agudo de sonar |
| `confirm` | download liberado, pagamento confirmado, salvamento no painel | arpejo de três notas |
| `deny` | e-mail inválido, senha errada, falha | descida grave |
| `transmit` | iniciando o pagamento ou enviando um `.tar.gz` | varredura ascendente |
| `boot` | fim da sequência de inicialização | varredura seguida de bipe |

### Mudar, acrescentar ou remover sons

Tudo mora no bloco `VOICES`, em `public/assets/sound.js`:

```js
const VOICES = {
  tap: () => tone({ freq: 1350, dur: 0.025, gain: 0.028, type: 'square' }),
  ...
};
```

- `freq` — altura em hertz. Maior = mais agudo.
- `to` — se preenchido, o som desliza da `freq` até esse valor.
- `dur` — duração em segundos.
- `gain` — volume, de 0 a 1. Os valores usados ficam entre 0,02 e 0,06 de propósito: bipe de interface deve ser discreto.
- `type` — `sine` (suave), `triangle` (macio), `square` (eletrônico), `sawtooth` (áspero).

Para um som novo, acrescente uma entrada em `VOICES` e chame `play('nome')` onde quiser.

**Volume geral** de todos os sons: a linha `master.gain.value = 0.5` no mesmo arquivo.

**Desligar o som por completo** (tirar até o botão): remova o `<button id="sound-toggle">` das páginas em `public/`. O restante do site continua funcionando; `play()` simplesmente não encontra o botão e nada acontece.

## Animações e micro-interações

Ficam em `public/assets/motion.js`:

| Recurso | O que faz |
|---|---|
| Sequência de inicialização | a barra superior escreve três linhas curtas antes do texto definitivo |
| Revelação por rolagem | seções e cartões aparecem ao entrar na tela, com atraso escalonado |
| Seção ativa no menu | o item do menu se acende conforme você rola |
| Esqueletos de carregamento | blocos cinza pulsantes no lugar da tela vazia enquanto o catálogo carrega |
| Troca suave | o conteúdo some e volta em vez de piscar |
| Vibração | toque curto no celular ao confirmar algo |

### Quem pede menos movimento recebe menos movimento

Se a pessoa ativou **reduzir movimento** no sistema operacional, o site detecta (`prefers-reduced-motion`) e entrega tudo estático: sem revelação, sem varredura do radar, sem sequência de inicialização. Isso não é opcional nem configurável — é acessibilidade básica, e quem sofre de enxaqueca ou vertigem depende disso.

Para deixar o site estático para todo mundo, force a constante no topo de `motion.js`:

```js
export const calm = true;
```

## O radar do topo

O radar não é enfeite: **cada ponto luminoso é um programa real do seu catálogo**. Azul para pago, verde para gratuito. Passando o cursor, aparece o nome; clicando, vai para a página do programa. Ele é navegável pelo teclado, com contorno visível ao receber o foco.

As posições seguem uma espiral de ângulo áureo (`blipSpot` em `app.js`), então os pontos nunca se sobrepõem, não importa quantos programas você publique. Acima de 12 programas, o radar mostra os 12 primeiros e a legenda continua com o total.

## Cores e tipografia

Todas as cores estão no topo de `public/assets/style.css`, como variáveis:

```css
--void:      #03060D;   /* preto do espaço, fundo */
--deck:      #08131F;   /* painéis e cartões */
--grid:      #113050;   /* linhas e bordas */
--beam:      #2C7BFF;   /* azul: ação, produto pago */
--phosphor:  #2BE38A;   /* verde: confirmação, gratuito */
--ink:       #DCE9FF;   /* texto */
--ink-dim:   #7D97BC;   /* texto secundário */
```

Trocar uma cor em um lugar troca no site inteiro, incluindo o painel. O azul e o verde carregam significado (azul = pago e ação principal; verde = gratuito e confirmação) — mudando os tons, mantenha essa divisão, ou a interface perde a lógica.

As fontes são **Chakra Petch** nos títulos, **IBM Plex Sans** no texto e **IBM Plex Mono** nos dados técnicos, com **IBM Plex Sans SC** cobrindo o chinês. Para trocar, mude as variáveis `--display`, `--body` e `--mono` e o link do Google Fonts nas páginas HTML.

## Desempenho

- O fundo estrelado é feito de gradientes CSS, não de imagem: não pesa nada e não faz requisição.
- A varredura do radar é uma animação de rotação, executada pela placa de vídeo.
- O catálogo é buscado uma vez e guardado em memória; trocar de idioma não refaz a consulta ao servidor.
- Os esqueletos aparecem só na primeira carga.
