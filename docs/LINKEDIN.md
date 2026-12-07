# Post para o LinkedIn

> Sugestão de mídia: a imagem `docs/inicio.png` (a foto torta e o PDF carimbado em 3D) como capa, ou o `docs/demo.gif`.

---

"PDF de até 2 MB."

Quem já mandou documento para o gov.br, para o INSS, para a faculdade ou para o RH conhece a frase. Aí vem a foto do RG tirada torta em cima da mesa, com 4 MB, e o arquivo não sobe. A saída costuma ser mandar o documento para um site qualquer de "comprimir PDF", que recebe o seu RG no servidor dele.

Construí o **Enxuto** para resolver isso.

Você arrasta as fotos e os PDFs, escolhe o limite do site, e ele devolve um arquivo que cabe, com a melhor qualidade possível. Tudo acontece no navegador: nenhum arquivo sai do seu computador, e o app funciona até sem internet. E dá para testar na hora com uma foto de exemplo, direto na página.

Algumas coisas que me deram trabalho (e orgulho):

🔹 **Um scanner de documentos sem OpenCV.** O app acha a folha na foto (Otsu, morfologia, maior quadrilátero inscrito), refina cada borda com precisão de fração de pixel e corrige a perspectiva com uma homografia. Para a folha não sair esticada, a proporção real é recuperada pelo método de Zhang e He, que estima a distância focal da câmera a partir dos próprios cantos. Uma A4 sai como A4, e o RG sai em tamanho real, como numa cópia.

🔹 **A melhor qualidade que cabe, e não a primeira.** Uma escada de 31 níveis de qualidade e uma busca binária acham o melhor resultado em até 7 compressões. Se o original já cabe, ele sai intacto. Um PDF de texto continua texto, e só a foto pesada é comprimida.

🔹 **Preto e branco de 1 bit, escrito direto no PDF.** Frente e verso do RG numa folha só, com letras nítidas, em 15 KB.

🔹 **Privacidade testada, não só prometida.** Um teste automatizado registra toda a rede durante o processamento e falha se algum byte sair do navegador.

Tudo roda num Web Worker, com 125 testes unitários, 20 testes ponta a ponta no navegador e acessibilidade verificada no CI (WCAG 2.1 AA), nos temas claro e escuro.

Stack: React, TypeScript, Vite, Tailwind, pdf-lib, pdf.js, Vitest, Playwright e GitHub Actions.

🔗 Teste: https://devguillen.github.io/enxuto/
💻 Código: https://github.com/devguillen/enxuto

#react #typescript #webdev #frontend #opensource
