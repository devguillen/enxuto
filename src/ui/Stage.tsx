import { formatBytes } from '../core/bytes';
import antes from '../assets/exemplo-antes.webp';
import depois from '../assets/exemplo-depois.webp';

interface Props {
  before: number;
  after: number;
}

/**
 * O antes e o depois soltos no ar, em 3D e parados: a foto torta do celular
 * ao fundo e a folha A4 que o Enxuto fez dela mais à frente, com o carimbo
 * pairando por cima e a sombra de cada um no chão. Tudo é CSS 3D
 * (perspective e preserve-3d), sem biblioteca de 3D.
 */
export function Stage({ before, after }: Props) {
  return (
    <div className="palco relative mx-auto aspect-[1.12] w-full">
      {/* Sombras no chão */}
      <span aria-hidden="true" className="sombra-chao absolute bottom-[7%] left-[5%] h-[9%] w-[60%]" />
      <span aria-hidden="true" className="sombra-chao absolute right-[2%] bottom-[0%] h-[7%] w-[42%]" />

      <div className="cena absolute inset-0">
        {/* Antes: a foto do celular */}
        <figure className="objeto absolute top-[4%] left-0 w-[69%] [--z:-60px]">
          <div className="[transform:rotateZ(-7deg)_rotateY(16deg)]">
            <img
              src={antes}
              alt="Antes: foto de um comprovante de residência tirada torta, em cima de uma mesa de madeira"
              width={720}
              height={540}
              className="w-full rounded-[14px] ring-[6px] ring-white shadow-[0_12px_26px_-14px_rgb(15_20_30/0.55)]"
            />
          </div>
          <figcaption className="mt-10 ml-3 text-sm leading-snug">
            <span className="block font-bold">Foto do celular</span>
            <span className="text-suave sm:whitespace-nowrap">{formatBytes(before)}, torta</span>
          </figcaption>
        </figure>

        {/* Depois: a folha A4, mais à frente, com o carimbo pairando por cima */}
        <figure className="objeto absolute top-[20%] right-0 w-[45%] [--z:90px]">
          <div className="relative [transform-style:preserve-3d] [transform:rotateZ(4deg)_rotateY(-12deg)]">
            <img
              src={depois}
              alt="Depois: a mesma folha endireitada numa página A4, com o texto nítido"
              width={520}
              height={735}
              className="w-full rounded-[4px] bg-white shadow-[0_14px_28px_-16px_rgb(15_20_30/0.55)] ring-1 ring-black/5"
            />
            <span aria-hidden="true" className="carimbo-3d absolute right-[7%] bottom-[13%] text-[1.35rem] sm:text-[1.75rem]">
              CABE
            </span>
          </div>
          <figcaption className="mt-6 text-right text-sm leading-snug">
            <span className="block font-bold">PDF para o site</span>
            <span className="text-suave sm:whitespace-nowrap">{formatBytes(after)}, limite de 200 KB</span>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
