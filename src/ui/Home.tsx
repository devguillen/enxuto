import { COMMON_LIMITS, formatBytes } from '../core/bytes';
import antes from '../assets/exemplo-antes.webp';
import depois from '../assets/exemplo-depois.webp';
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
}

/**
 * A tela inicial. À esquerda, o que fazer, na ordem em que se faz: dizer o
 * limite que o site pede e escolher os arquivos. À direita, o antes e o
 * depois de verdade: uma foto torta de celular e o PDF que o Enxuto fez dela,
 * carimbado.
 */
export function Home({ limit, onLimit, onOpenFiles, onOpenCamera, onSample, loadingSample }: Props) {
  return (
    <div className="grid gap-12 pt-6 pb-4 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-14">
      <div>
        <h1 className="max-w-[13ch] text-[2.6rem] leading-[1] font-extrabold tracking-[-0.035em] text-balance sm:text-[4.1rem]">
          Seus documentos no tamanho que o site pede
        </h1>
        <p className="mt-5 max-w-[44ch] text-[1.1rem] leading-relaxed text-pretty">
          Junte fotos e PDFs, endireite o que foi fotografado torto e comprima até caber no limite. Tudo acontece aqui, no
          navegador: nenhum arquivo é enviado para a internet.
        </p>

        <ol className="mt-10 space-y-8">
          <li>
            <Step number={1}>Qual o limite do site?</Step>
            <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Limite do site">
              {COMMON_LIMITS.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={limit === l}
                  className="ficha"
                  onClick={() => onLimit(l)}
                >
                  {formatBytes(l)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-suave">Procure no site algo como “tamanho máximo: 2 MB”. Dá para mudar depois.</p>
          </li>
          <li>
            <Step number={2}>Escolha os documentos</Step>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-primario h-12 px-5 text-[1.02rem]" onClick={onOpenFiles}>
                <Plus />
                Escolher fotos ou PDFs
              </button>
              <button type="button" className="btn btn-contorno h-12 sm:hidden" onClick={onOpenCamera}>
                <Camera />
                Fotografar
              </button>
            </div>
            <p className="mt-2 text-sm text-suave">
              JPG, PNG, foto de iPhone (HEIC) e PDF, mesmo com senha.
              <span className="hidden sm:inline"> Também dá para arrastar para esta página ou colar um print com Ctrl+V.</span>
            </p>
          </li>
        </ol>
      </div>

      <figure>
        <div className="relative mx-auto aspect-[1.18] w-full max-w-[36rem]">
          {/* Antes: a foto do celular, torta, em cima da mesa */}
          <div className="absolute top-0 left-0 w-[70%]">
            <img
              src={antes}
              alt="Antes: foto de um comprovante de residência tirada torta, em cima de uma mesa de madeira"
              width={720}
              height={540}
              className="w-full -rotate-[4deg] rounded-[14px] shadow-folha-alta ring-[6px] ring-papel"
            />
            <p className="mt-5 ml-1 text-sm leading-snug">
              <span className="block font-bold">Foto do celular</span>
              <span className="text-suave">{formatBytes(SAMPLE.before)}, torta</span>
            </p>
          </div>
          {/* Depois: a folha A4 endireitada, carimbada */}
          <div className="absolute right-0 bottom-0 w-[43%] rotate-[2.5deg]">
            <img src={depois} alt="Depois: a mesma folha endireitada numa página A4, com o texto nítido" width={520} height={735} className="folha w-full" />
            <span
              aria-hidden="true"
              data-novo="true"
              style={{ animationDelay: '450ms' }}
              className="carimbo absolute right-[8%] bottom-[14%] bg-papel/85 text-[1.35rem] sm:text-[1.7rem]"
            >
              CABE
            </span>
          </div>
          <p className="absolute right-[47%] bottom-0 text-right text-sm leading-snug">
            <span className="block font-bold">PDF para o site</span>
            <span className="text-suave">{formatBytes(SAMPLE.after)}, folha A4</span>
          </p>
        </div>
        <figcaption className="mt-7 text-sm text-suave lg:text-right">
          Feito aqui mesmo, com limite de 200 KB.{' '}
          <button
            type="button"
            className="font-bold text-caneta-forte underline decoration-1 underline-offset-4 hover:decoration-2 disabled:opacity-60"
            onClick={onSample}
            disabled={loadingSample}
          >
            {loadingSample ? 'Abrindo a foto…' : 'Testar com esta foto'}
          </button>
        </figcaption>
      </figure>
    </div>
  );
}

function Step({ number, children }: { number: number; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[1.15rem] font-bold">
      <span
        aria-hidden="true"
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-tinta text-sm font-bold text-papel"
      >
        {number}
      </span>
      {children}
    </h2>
  );
}
