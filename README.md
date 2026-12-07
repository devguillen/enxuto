<div align="center">

<img src="public/favicon.svg" width="72" alt="" />

# Enxuto

**Seus documentos no tamanho que o site pede.**

Junte fotos e PDFs, endireite o que foi fotografado torto e comprima até caber no limite do site.
Tudo acontece no navegador: nenhum arquivo é enviado para a internet.

[**Abrir o Enxuto**](https://devguillen.github.io/enxuto/) ·
[![CI](https://github.com/devguillen/enxuto/actions/workflows/ci.yml/badge.svg)](https://github.com/devguillen/enxuto/actions/workflows/ci.yml) ·
![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-2448d8)

<img src="docs/demo.gif" width="860" alt="Da tela inicial ao arquivo pronto: três fotos de documentos entram no app, são endireitadas automaticamente e comprimidas até caber em 500 KB; depois, frente e verso do RG vão para uma folha só." />

</div>

---

## O problema

O gov.br, o INSS, a faculdade, o concurso ou o RH da empresa pedem **"PDF de até 2 MB"**. O que você tem é uma foto do RG tirada torta em cima da mesa, com 4 MB, mais um comprovante de residência e um contrato em PDF.

O caminho de sempre é baixar um app cheio de anúncio ou mandar o documento para um site qualquer, que recebe o seu RG no servidor dele. E ainda é preciso tentar várias vezes até o arquivo caber.

## O que o Enxuto faz

- **Acha a folha na foto e endireita sozinho**, como um scanner: corrige a perspectiva, tira a sombra e o amarelado da luz.
- **Comprime até caber no limite que você escolher**, com a melhor qualidade possível, e mostra se o texto vai continuar legível.
- **Não estraga o que já está bom.** Se o original cabe, ele sai intacto. Páginas de PDF com texto continuam texto, e só as fotos pesadas são comprimidas.
- **Coloca frente e verso do RG numa folha só, em tamanho real**, como numa cópia.
- **Preto e branco de verdade**: o texto fica nítido e o arquivo, minúsculo (frente e verso do RG em **15 KB**).
- **Abre PDF com senha** (fatura, holerite) e o resultado sai sem senha.
- Aceita **JPG, PNG, WebP, foto de iPhone (HEIC) e PDF**. Também dá para colar uma imagem com Ctrl+V ou, no celular, fotografar direto.
- **Funciona sem internet** depois da primeira visita e pode ser instalado como app.
- **Dá para testar na hora**: a tela inicial mostra o antes e depois de uma foto torta de comprovante, e um clique abre essa mesma foto no app.

<img src="docs/inicio.png" alt="Tela inicial: à esquerda, o limite do site e os botões; à direita, sobre um bloco branco, a foto torta do celular e o PDF A4 carimbado com CABE, em 3D" />

<table>
  <tr>
    <td width="62%"><img src="docs/paginas.png" alt="Cinco páginas, duas delas endireitadas automaticamente, e o painel mostrando 273 KB de 1 MB com o carimbo CABE" /></td>
    <td><img src="docs/celular.png" alt="No celular: páginas em duas colunas e uma barra fixa com o tamanho e o botão de baixar" /></td>
  </tr>
</table>

## Números

Medidos no Chrome, numa máquina de nuvem de 2 núcleos (um notebook comum é mais rápido):

| Entrada | Limite | Resultado | Tempo |
| --- | --- | --- | --- |
| Foto de 8 MP de um comprovante, torta | 200 KB | 184 KB, folha A4 endireitada | 1,4 s |
| 3 fotos de 8 MP + PDF de 3 páginas (2,5 MB) | 500 KB | 360 KB, texto do PDF intacto | 3,9 s |
| Frente e verso do RG (1,7 MB), preto e branco | qualquer | **15 KB**, ~460 dpi, uma folha | 3,2 s |

O carregamento inicial é de **106 KB** (gzip). O leitor de PDF e o decodificador de HEIC só são baixados por quem precisa deles.

## Como funciona por dentro

```mermaid
flowchart LR
    subgraph Tela["Thread da interface (React)"]
      UI[Páginas e painel] --> P[Pipeline]
      PDFJS[pdf.js]
    end
    subgraph W["Web Worker"]
      D[Detecção da folha] --> R[Perspectiva, realce, P&B]
      R --> E[Compressão por nível]
      E --> M[Montagem do PDF<br/>pdf-lib]
    end
    P -- Comlink --> W
    W -- "páginas de PDF<br/>sob demanda" --> PDFJS
    M --> F[Arquivo final<br/>Blob local]
```

Todo o trabalho pesado roda num **Web Worker**, então a tela continua respondendo enquanto uma foto de 12 MP é processada. A regra de negócio fica em [`src/core`](src/core), em TypeScript puro, sem React e sem DOM, coberta por testes que rodam no Node.

## Decisões técnicas

### 1. Achar a melhor qualidade que cabe, e não a primeira

Comprimir "até caber" por tentativa e erro dá arquivos piores do que o necessário. O Enxuto usa uma [**escada de qualidade**](src/core/budget.ts) de 31 degraus, do melhor para o pior, numa ordem pensada para preservar a leitura:

1. Primeiro reduz a qualidade do JPEG, que é quase invisível até ~0,7.
2. Depois reduz a resolução até ~150 dpi numa A4, o mínimo para ler letra pequena com conforto.
3. Só então reduz as duas juntas.

Uma **busca binária** acha o primeiro degrau que cabe em até 7 compressões, em vez de 31. O [pipeline](src/engine/pipeline.ts) ainda:

- tenta primeiro **sem recomprimir nada** e entrega o original quando ele já cabe;
- decide **página por página** entre o original e o comprimido. Um PDF de texto de 2 KB por página nunca vira imagem só porque ao lado tem uma foto de 4 MB;
- monta o PDF de verdade e **confere o tamanho real**. Se passar por alguns bytes, desce um degrau.

Os sites dizem "2 MB" sem dizer se são 2.000.000 ou 2.097.152 bytes. O Enxuto usa sempre a [unidade menor](src/core/bytes.ts), e o arquivo cabe nas duas.

### 2. Um scanner de documentos sem OpenCV

O OpenCV para navegador tem ~8 MB. A detecção do Enxuto, com a geometria e a correção de perspectiva, tem cerca de 700 linhas e roda em menos de 100 ms ([`detect.ts`](src/core/detect.ts), [`geometry.ts`](src/core/geometry.ts)):

1. **Região**: miniatura de 256 px, limiar de Otsu, abertura morfológica (corta pontes finas, como a sombra da mão), maior região conectada que não seja o fundo.
2. **Contorno**: envoltória convexa e o **maior quadrilátero inscrito** (busca exaustiva sobre a envoltória reduzida).
3. **Refino sub-pixel**: em ~48 pontos de cada lado, procura na perpendicular o pico do gradiente e interpola a posição exata com uma parábola. Depois ajusta uma reta por mínimos quadrados totais, descartando pontos fora da reta (um dedo segurando a folha não atrapalha). Os cantos são as interseções das retas. Nos testes, isso reduziu o erro dos cantos de ~12 px para menos de 3 px.
4. **Perspectiva**: homografia resolvida por eliminação de Gauss e mapeamento inverso com interpolação bilinear ([`warp.ts`](src/core/warp.ts)).

<img src="docs/editor.png" alt="Editor de recorte: os quatro cantos sobre a borda exata da folha, uma lupa ampliando o canto que está sendo arrastado, e o painel indicando Folha A4 em tamanho real" />

**A proporção real da folha.** Numa foto inclinada, medir os lados não basta: uma A4 vira quase um quadrado. O Enxuto implementa o método de Zhang e He (*Whiteboard scanning and image enhancement*, 2007). Ele estima a distância focal da câmera a partir dos próprios cantos e, com ela, recupera a proporção real. Quando dois lados são paralelos na foto e a focal não pode ser medida, usa a focal típica da câmera de celular (equivalente a 26 mm). Com a proporção certa, a folha é reconhecida como **A4** ou como **cartão ISO 7810** (RG novo, CNH) e vai para o PDF **em tamanho real**.

### 3. Realce e preto e branco de 1 bit

- **[Realce](src/core/filters.ts)**: estima a cor do papel numa grade, preenche as células cobertas por texto com a dos vizinhos, suaviza e divide a foto por ela. A sombra num canto e a luz amarela da sala desaparecem.
- **Preto e branco**: limiar adaptativo de Bradley–Roth com imagem integral, aplicado **já na resolução final** para as letras saírem nítidas em qualquer tamanho.
- No PDF, o preto e branco vira uma **imagem de 1 bit compactada (FlateDecode)** escrita direto na estrutura do PDF, e não um JPEG. Uma página de texto a 200 dpi fica com algumas dezenas de KB, sem nenhum artefato.

### 4. PDF montado com cuidado

- **JPEG entra sem recompressão** (DCTDecode): o tamanho dele no PDF é exatamente o tamanho do arquivo.
- **A orientação EXIF é respeitada sem tocar nos pixels.** O celular grava a foto deitada e avisa no EXIF; leitores de PDF ignoram esse aviso. O Enxuto [lê o EXIF](src/core/sniff.ts) e gira a imagem na matriz de desenho.
- **Páginas de PDF são copiadas**, com texto e vetores. Frente e verso usa páginas embutidas como XObject, também sem perda.
- O tipo do arquivo é descoberto **pelos bytes, não pela extensão**.

### 5. Privacidade que dá para verificar

"Não enviamos seus arquivos" é fácil de prometer. Aqui é **testado**: um [teste ponta a ponta](e2e/privacidade.spec.ts) registra todas as requisições de rede durante o processamento e falha se aparecer qualquer envio ou acesso a outro endereço. Outro teste desliga a rede e usa o app inteiro offline. Os documentos nunca são gravados no navegador; só as preferências (limite, formato) ficam salvas.

### 6. Acessibilidade

- O [axe](e2e/privacidade.spec.ts) roda no CI, nos temas claro e escuro, e não encontra violações das WCAG 2.1 AA.
- As páginas podem ser **reordenadas pelo teclado**, com anúncios em português para leitores de tela. Os cantos do recorte são *sliders* acessíveis que andam com as setas (Shift anda 10 px).
- A fonte é a **Atkinson Hyperlegible**, do Braille Institute, desenhada para quem enxerga mal. O zero cortado (Ø) é de propósito: ele não se confunde com a letra O. Faz sentido num app cujo trabalho é encolher documentos sem deixá-los ilegíveis.
- O app tem tema escuro, respeita *reduced motion* e oferece "desfazer" para cada exclusão.

### 7. O visual

- **As duas telas ocupam a janela inteira, sem rolar a página.** Na tela das páginas, só a lista de folhas rola, quando são muitas; o painel de envio vai de cima a baixo, com o tamanho e o botão de baixar sempre à vista. Um teste garante isso num notebook de 1366 px.
- **O antes e o depois de verdade, em 3D**: a foto torta e o PDF que o próprio Enxuto fez dela, com perspectiva, profundidade e sombra no chão, tudo em CSS (sem biblioteca de 3D). O botão "Testar com uma foto de exemplo" abre essa mesma foto no app.
- A logo é uma **fita de marcar página** presa no topo: de qualquer tela, um clique volta ao início, com desfazer.
- O resultado ganha o **carimbo "CABE"**, na cor de tinta de carimbo, quando o arquivo fica dentro do limite.

## Stack

- **React 19** + **TypeScript** (estrito) + **Vite** + **Tailwind CSS 4**
- **Web Worker** com **Comlink**, **pdf-lib** (escrita), **pdf.js** (leitura, carregado sob demanda), **fflate**, **dnd-kit**
- **Vitest**: 125 testes unitários, com imagens sintéticas e projeção de câmera pinhole
- **Playwright**: 20 testes ponta a ponta no build de produção, desktop e celular, conferindo os arquivos baixados com pdf-lib
- **PWA** com Workbox; **GitHub Actions** com lint, tipos, testes e deploy no GitHub Pages

## Rodando na sua máquina

Precisa do Node 20.19 ou mais novo.

```bash
npm install
npm run dev            # http://localhost:5173
```

```bash
npm test               # testes unitários
npx playwright install chromium
npm run test:e2e       # testes ponta a ponta (faz o build antes)
npm run lint
npm run build          # gera a pasta dist/
```

As fotos de teste em `e2e/fixtures` são geradas por [`scripts/make-fixtures.py`](scripts/make-fixtures.py), que simula uma câmera de celular de verdade: mesa de madeira, luz desigual e ruído.

## Estrutura

```
src/
  core/        regras puras, testadas no Node
    budget.ts      escada de qualidade, busca binária e legibilidade
    detect.ts      detecção da folha e refino sub-pixel das bordas
    geometry.ts    homografia, quadrilátero inscrito, proporção real (Zhang e He)
    warp.ts        correção de perspectiva
    filters.ts     realce, cinza, preto e branco adaptativo, 1 bit
    pdf.ts         montagem do PDF (JPEG direto, 1 bit, páginas copiadas)
    paper.ts       A4 e cartão em tamanho real
    sniff.ts       tipo real do arquivo e orientação EXIF
    bytes.ts       tamanhos ("2 MB", "500 kb")
  engine/      worker, pdf.js e o pipeline que decide o que comprimir
  state/       estado da aplicação e importação de arquivos
  ui/          componentes React
e2e/           testes Playwright e arquivos de teste
scripts/       geração de ícones, fotos de teste e imagens do README
```

## Licença

[MIT](LICENSE)

---

### In English

**Enxuto** shrinks documents to whatever size limit a website asks for ("PDF up to 2 MB"), entirely in the browser. It detects a sheet of paper in a phone photo and straightens it like a scanner: Otsu thresholding and morphology, the largest inscribed quadrilateral, sub-pixel edge refinement with robust line fitting, and true aspect-ratio recovery using Zhang & He's method. Sheets are recognized as A4 or ISO 7810 ID cards and placed at real size. A 31-step quality ladder with binary search finds the best quality that fits. Text PDF pages stay vector, JPEGs are embedded without recompression, and black-and-white pages become 1-bit Flate images (an ID card front and back fits in 15 KB). All processing runs in a Web Worker. Privacy and offline use are verified by end-to-end tests, and accessibility is checked against WCAG 2.1 AA in CI.
