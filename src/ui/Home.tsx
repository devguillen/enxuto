import { COMMON_LIMITS, formatBytes } from '../core/bytes';
import { Bookmark } from './Bookmark';
import { Camera, Plus } from './icons';
import { Stage } from './Stage';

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
 * soltos no ar, o antes e o depois de verdade: uma foto torta de celular e o
 * PDF que o Enxuto fez dela, carimbado.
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

        <footer className="hidden pb-6 text-sm text-suave lg:block">
          {/* No computador o link do código fica aqui, para o bloco branco ter a altura toda */}
          <a className="font-bold underline-offset-4 hover:text-tinta hover:underline" href="https://github.com/devguillen/enxuto">
            Código aberto no GitHub
          </a>
          . Funciona sem internet depois da primeira visita.
        </footer>
      </div>

      {/* O antes e o depois soltos no ar, em 3D */}
      <section
        aria-label="Exemplo de antes e depois"
        className="relative flex flex-col pt-14 pb-10 pl-5 sm:pl-10 lg:h-dvh lg:min-h-[38rem] lg:justify-center lg:py-0 lg:pl-0"
      >
        <a
          className="absolute top-5 right-5 text-sm font-bold text-suave underline-offset-4 hover:text-tinta hover:underline sm:right-10 lg:hidden"
          href="https://github.com/devguillen/enxuto"
        >
          Código aberto no GitHub
        </a>
        {/*
          O fundo branco atrás dos objetos: sai da borda direita da tela e vai
          só até um pouco depois deles, sem encostar no teto nem no chão. É
          branco também no tema escuro, como uma folha sob a luz.
        */}
        <div className="bloco-branco w-full rounded-l-[2rem] bg-white px-5 pt-10 pb-20 text-[#16181c] [--color-suave:#5b616b] [--color-tinta:#16181c] sm:pr-10 lg:pt-[4vh] lg:pb-[calc(4vh+3.25rem)] lg:pr-[clamp(2rem,3.5vw,4.5rem)] lg:pl-[clamp(2rem,3.5vw,4.5rem)]">
          <div className="mx-auto w-full max-w-[40rem] lg:max-w-none lg:w-[min(50rem,43vw,(82dvh-3.25rem)*1.12)]">
            <Stage before={SAMPLE.before} after={SAMPLE.after} />
          </div>
        </div>
      </section>
    </div>
  );
}
