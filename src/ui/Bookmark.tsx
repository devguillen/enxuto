import type { MouseEvent } from 'react';

/**
 * A logo é uma fita de marcar página, como a de um livro, presa no topo da
 * tela. Ela marca o começo: de qualquer lugar, um toque nela volta ao início.
 * A cor é a mesma nos dois temas, porque a fita é um objeto, não uma parte
 * da interface.
 */
export function Bookmark({ onClick }: { onClick?: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <a
      href="./"
      onClick={onClick}
      aria-label="Enxuto: voltar ao início"
      className="group relative z-10 block h-[3.95rem] w-[6.75rem] shrink-0 outline-offset-4 drop-shadow-[0_5px_6px_rgb(20_30_80/0.3)] sm:h-[4.3rem] sm:w-[7.5rem]"
    >
      {/* A fita cresce por cima do resto ao passar o mouse, sem empurrar nada: a altura do link é fixa. */}
      <span
        className="absolute inset-x-0 top-0 block bg-[#2448d8] pt-4 pb-7 text-center text-[1.2rem] leading-none font-extrabold tracking-tight text-white transition-[padding] duration-200 ease-out [clip-path:polygon(0_0,100%_0,100%_100%,50%_76%,0_100%)] group-hover:pb-9 motion-reduce:transition-none sm:pt-5 sm:text-[1.3rem]"
      >
        Enxuto
      </span>
    </a>
  );
}
