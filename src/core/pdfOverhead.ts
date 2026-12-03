/**
 * Estrutura do PDF além das imagens (catálogo, páginas, dicionários), em
 * bytes. Medido nos testes, com folga. Fica num arquivo próprio para a
 * interface poder usar o número sem carregar o pdf-lib inteiro.
 */
export const PDF_OVERHEAD = { base: 1600, perPage: 700 };
