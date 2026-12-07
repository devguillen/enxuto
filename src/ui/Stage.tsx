import { useEffect, useRef } from 'react';
import { formatBytes } from '../core/bytes';
import antes from '../assets/exemplo-antes.webp';
import depois from '../assets/exemplo-depois.webp';

interface Props {
  before: number;
  after: number;
}

/**
 * O antes e o depois soltos no ar, em 3D: a foto torta do celular ao fundo e
 * a folha A4 que o Enxuto fez dela mais à frente, com o carimbo pairando por
 * cima. Os objetos flutuam devagar, cada um no seu ritmo, com a sombra no
 * chão acompanhando, e a cena inteira se inclina um pouco seguindo o mouse.
 *
 * Tudo é CSS 3D (perspective e preserve-3d) com variáveis atualizadas fora do
 * React, uma vez por quadro: nada de biblioteca de 3D nem re-render a cada
 * movimento. Quem pede menos movimento vê a cena parada.
 */
export function Stage({ before, after }: Props) {
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(pointer: fine)').matches) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      frame = 0;
      el.style.setProperty('--ry', `${(-12 + x * 16).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${(7 - y * 10).toFixed(2)}deg`);
    };
    const move = (e: PointerEvent) => {
      x = e.clientX / innerWidth - 0.5;
      y = e.clientY / innerHeight - 0.5;
      frame ||= requestAnimationFrame(apply);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="palco relative mx-auto aspect-[1.12] w-full">
      {/* Sombras no chão: encolhem quando o objeto sobe */}
      <span aria-hidden="true" className="sombra-chao absolute bottom-[9%] left-[6%] h-[9%] w-[56%] [animation-duration:7s]" />
      <span aria-hidden="true" className="sombra-chao absolute right-[3%] bottom-[2%] h-[7%] w-[38%] [animation-delay:-3.5s] [animation-duration:8s]" />

      <div ref={scene} className="cena absolute inset-0">
        {/* Antes: a foto do celular */}
        <figure className="objeto absolute top-[6%] left-[1%] w-[64%] [--z:-60px] [animation-duration:7s]">
          <div className="[transform:rotateZ(-7deg)_rotateY(16deg)]">
            <img
              src={antes}
              alt="Antes: foto de um comprovante de residência tirada torta, em cima de uma mesa de madeira"
              width={720}
              height={540}
              className="w-full rounded-[14px] ring-[6px] ring-white shadow-[0_12px_26px_-14px_rgb(15_20_30/0.55)]"
            />
          </div>
          <figcaption className="mt-6 ml-3 text-sm leading-snug">
            <span className="block font-bold">Foto do celular</span>
            <span className="text-suave sm:whitespace-nowrap">{formatBytes(before)}, torta</span>
          </figcaption>
        </figure>

        {/* Depois: a folha A4, mais à frente, com o carimbo pairando por cima */}
        <figure className="objeto absolute top-[24%] right-[1%] w-[41%] [--z:90px] [animation-delay:-3.5s] [animation-duration:8s]">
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
