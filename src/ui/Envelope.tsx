import { useRef } from 'react';
import { Camera, Plus } from './icons';

export const ACCEPT = 'image/*,application/pdf,.pdf,.heic,.heif';

/** Botões que abrem o seletor de arquivos e a câmera do celular. */
export function useFilePickers(onFiles: (files: File[]) => void) {
  const filesRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const handle = (input: HTMLInputElement | null) => {
    if (!input?.files?.length) return;
    onFiles([...input.files]);
    input.value = ''; // permite escolher o mesmo arquivo de novo
  };
  const inputs = (
    <>
      <input
        ref={filesRef}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => handle(e.currentTarget)}
        data-testid="file-input"
      />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handle(e.currentTarget)} />
    </>
  );
  return {
    inputs,
    openFiles: () => filesRef.current?.click(),
    openCamera: () => cameraRef.current?.click(),
  };
}

/**
 * O envelope pardo onde os documentos entram. Quando um arquivo é arrastado
 * sobre a janela, a aba se abre e uma folha aparece saindo dele.
 */
export function Envelope({ open, onFiles }: { open: boolean; onFiles: (files: File[]) => void }) {
  const { inputs, openFiles, openCamera } = useFilePickers(onFiles);
  return (
    <div className="relative mx-auto w-full max-w-[44rem] pt-14" data-open={open}>
      {inputs}
      {/* A folha que sai do envelope enquanto se arrasta um arquivo */}
      <div
        aria-hidden="true"
        className={`folha absolute inset-x-[16%] top-16 h-[55%] transition-transform duration-300 ease-out motion-reduce:transition-none ${
          open ? '-translate-y-12' : 'translate-y-6'
        }`}
      >
        <div className="mx-6 mt-6 space-y-2.5">
          {[78, 92, 64, 85].map((w) => (
            <div key={w} className="h-2 rounded-full bg-linha" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>

      <div className="relative">
        <svg
          aria-hidden="true"
          viewBox="0 0 640 400"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full drop-shadow-[0_18px_30px_rgb(60_40_10/0.28)]"
        >
          <rect width="640" height="400" rx="14" fill="var(--kraft)" />
          <path d="M0 14 L300 232 L0 386 Z" fill="var(--kraft-claro)" opacity="0.55" />
          <path d="M640 14 L340 232 L640 386 Z" fill="var(--kraft-claro)" opacity="0.4" />
          <path d="M8 400 L320 196 L632 400 Z" fill="var(--kraft)" />
          <path d="M8 400 L320 196 L632 400" fill="none" stroke="var(--kraft-escuro)" strokeOpacity="0.35" strokeWidth="2" />
        </svg>
        {/* Aba de cima: gira para trás e abre o envelope */}
        <svg
          aria-hidden="true"
          viewBox="0 0 640 250"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 h-[58%] w-full origin-top transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: open ? 'perspective(900px) rotateX(180deg)' : 'none' }}
        >
          <path d="M0 14 Q0 0 14 0 L626 0 Q640 0 640 14 L332 240 Q320 249 308 240 Z" fill="var(--kraft-escuro)" />
        </svg>

        <div className="relative flex min-h-[22rem] items-end justify-center px-5 pt-36 pb-8 sm:min-h-[25rem] sm:pt-40">
          <div className="folha w-full max-w-[26rem] px-6 py-5 text-center">
            <p className="text-[1.15rem] leading-snug font-bold">
              <span className="hidden sm:inline">Arraste fotos ou PDFs para o envelope</span>
              <span className="sm:hidden">Escolha fotos ou PDFs</span>
            </p>
            <p className="mt-1 text-sm text-suave">JPG, PNG, foto de iPhone (HEIC) e PDF, mesmo com senha.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" className="btn btn-primario" onClick={openFiles}>
                <Plus />
                Escolher arquivos
              </button>
              <button type="button" className="btn btn-contorno sm:hidden" onClick={openCamera}>
                <Camera />
                Fotografar
              </button>
            </div>
            <p className="mt-3 hidden text-xs text-suave sm:block">Também dá para colar uma imagem com Ctrl+V.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
