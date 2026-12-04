import { COMMON_LIMITS, formatBytes } from '../core/bytes';
import antes from '../assets/exemplo-antes.webp';
import depois from '../assets/exemplo-depois.webp';
import { Bookmark } from './Bookmark';
import { Camera, Plus } from './icons';

/** Os números do exemplo: a mesma foto que o botão "Testar" abre, medida no app com limite de 200 KB. */
export const SAMPLE = { url: './exemplo/foto-de-exemplo.jpg', name: 'foto-de-exemplo.jpg', before: 2_616_847, after: 167_723 };

interface Props {
  limit: number;
  onLimit: (limit: number) => void;
  onOpenFiles: () => void;
  onOpenCamera: () => void;
  onSample: () => void;
  loadingSample: boolean;
  /** "Abrindo os arquivos (2 de 3)…" enquanto eles entram. */
  status: string | null;
}

/**
 * A tela inicial ocupa a tela inteira, de borda a borda, sem rolagem no
 * computador. À esquerda, o limite que o site pede e os arquivos. À direita,
 * sobre o pardo do envelope, o antes e o depois de verdade: uma foto torta de
 * celular e o PDF que o Enxuto fez dela, carimbado.
 *
 * Os tamanhos usam a altura da janela (vh) para caber inteiro também em
 * notebook de tela baixa.
 */
export function Home({ limit, onLimit, onOpenFiles, onOpenCamera, onSample, loadingSample, status }: Props) {
  return (
    <div className="lg:grid lg:h-dvh lg:min-h-[38rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col px-5 sm:px-10 lg:px-[clamp(2.5rem,5.5vw,6rem)]">
        <header>
          <Bookmark />
        </header>

        <main id="conteudo" className="flex flex-1 flex-col justify-center py-10 lg:py-[3vh]">
          <h1 className="max-w-[13ch] text-[2.6rem] leading-[1] font-extrabold tracking-[-0.035em] text-balance sm:text-[3.6rem] lg:text-[clamp(2.8rem,min(4.6vw,7.6vh),4.6rem)]">
            Seus documentos no tamanho que o site pede
          </h1>
          <p className="mt-5 max-w-[44ch] text-[1.1rem] leading-relaxed text-pretty lg:mt-[2.6vh]">
            Junte fotos e PDFs, endireite o que foi fotografado torto e comprima até caber no limite. Tudo acontece aqui, no
            navegador: nenhum arquivo é enviado para a internet.
          </p>

          <div className="mt-9 lg:mt-[5vh]">
            <p id="limite-inicio" className="text-sm font-bold">
              O site aceita até
            </p>
            {/* Um controle só, como numa ferramenta: o limite fica escolhido para os arquivos que vierem. */}
            <div
              role="radiogroup"
              aria-label="Limite do site"
              aria-describedby="limite-inicio"
              className="mt-2 grid grid-cols-3 gap-1 rounded-[1.35rem] bg-papel p-1 shadow-folha sm:inline-grid sm:grid-flow-col sm:grid-cols-none sm:rounded-full"
            >
              {COMMON_LIMITS.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={limit === l}
                  onClick={() => onLimit(l)}
                  className={`h-10 rounded-full px-3.5 text-[0.95rem] font-bold whitespace-nowrap transition-colors ${
                    limit === l ? 'bg-tinta text-papel' : 'text-suave hover:bg-mesa hover:text-tinta'
                  }`}
                >
                  {formatBytes(l)}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 lg:mt-[3vh]">
            <button type="button" className="btn btn-primario h-12 w-full px-5 text-[1.02rem] sm:w-auto" onClick={onOpenFiles}>
              <Plus />
              Escolher fotos ou PDFs
            </button>
            <button type="button" className="btn btn-contorno h-12 grow sm:hidden" onClick={onOpenCamera}>
              <Camera />
              Fotografar
            </button>
            <button type="button" className="btn btn-leve h-12 grow px-4 text-caneta-forte sm:grow-0" onClick={onSample} disabled={loadingSample}>
              {loadingSample ? 'Abrindo a foto…' : 'Testar com uma foto de exemplo'}
            </button>
          </div>
          <p className="mt-3 text-sm text-suave" role="status">
            {status ?? (
              <>
                JPG, PNG, HEIC e PDF, mesmo com senha.<span className="hidden sm:inline"> Ou arraste para qualquer lugar da página.</span>
              </>
            )}
          </p>
        </main>

        <footer className="hidden pb-6 text-sm text-suave lg:block">Código aberto. Funciona sem internet depois da primeira visita.</footer>
      </div>

      {/* O lado pardo, de borda a borda: a mesma cor do envelope de documentos */}
      <section
        aria-label="Exemplo de antes e depois"
        className="relative flex flex-col bg-kraft px-5 pt-14 pb-8 text-[#1a1408] sm:px-10 lg:h-dvh lg:min-h-[38rem] lg:justify-center lg:px-[clamp(2rem,4vw,5rem)] lg:py-0"
      >
        <a
          className="absolute top-5 right-5 text-sm font-bold underline-offset-4 hover:underline sm:right-10 lg:top-7 lg:right-[clamp(2rem,4vw,5rem)]"
          href="https://github.com/devguillen/enxuto"
        >
          Código aberto no GitHub
        </a>

        <figure className="mx-auto w-full max-w-[36rem] lg:w-[min(36rem,100%,(100dvh-12rem)*1.18)]">
          <div className="relative aspect-[1.18] w-full">
            {/* Antes: a foto do celular, torta, em cima da mesa */}
            <div className="absolute top-0 left-0 w-[70%]">
              <img
                src={antes}
                alt="Antes: foto de um comprovante de residência tirada torta, em cima de uma mesa de madeira"
                width={720}
                height={540}
                className="w-full -rotate-[4deg] rounded-[14px] shadow-folha-alta ring-[6px] ring-white"
              />
              <p className="mt-5 ml-1 text-sm leading-snug">
                <span className="block font-bold">Foto do celular</span>
                <span>{formatBytes(SAMPLE.before)}, torta</span>
              </p>
            </div>
            {/* Depois: a folha A4 endireitada, carimbada */}
            <div className="absolute right-0 bottom-0 w-[43%] rotate-[2.5deg]">
              <img
                src={depois}
                alt="Depois: a mesma folha endireitada numa página A4, com o texto nítido"
                width={520}
                height={735}
                className="w-full rounded-md bg-white shadow-folha-alta"
              />
              <span
                aria-hidden="true"
                data-novo="true"
                style={{ animationDelay: '450ms', color: '#6b3fb5' }}
                className="carimbo absolute right-[8%] bottom-[14%] bg-white/85 text-[1.35rem] sm:text-[1.7rem]"
              >
                CABE
              </span>
            </div>
            <p className="absolute right-[47%] bottom-0 text-right text-sm leading-snug">
              <span className="block font-bold">PDF para o site</span>
              <span>{formatBytes(SAMPLE.after)}, folha A4</span>
            </p>
          </div>
          <figcaption className="mt-7 text-sm lg:text-right">
            O PDF foi feito pelo Enxuto a partir da foto, com limite de 200 KB.
          </figcaption>
        </figure>
      </section>
    </div>
  );
}
