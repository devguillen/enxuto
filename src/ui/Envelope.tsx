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
 * Os lugares por onde este envelope já passou. Todo mundo já mandou
 * documento para algum deles, e cada um tinha um limite diferente.
 */
const HISTORY = [
  { to: 'RH, admissão', subject: 'RG, CPF e comprovante, máx. 1 MB', date: '12/03' },
  { to: 'Matrícula da faculdade', subject: 'Histórico escolar, máx. 2 MB', date: '05/08' },
  { to: 'Plano de saúde', subject: 'Pedido de reembolso, máx. 500 KB', date: '21/10' },
];

/**
 * O envelope vai-e-vem, aquele pardo de repartição que circula com a tabela
 * de destinatários impressa: cada envio risca a linha anterior. A próxima
 * linha é a sua. Enquanto um arquivo é arrastado sobre a janela, uma folha
 * desce para dentro dele e aparece pelos furos.
 */
export function Envelope({ open, onFiles }: { open: boolean; onFiles: (files: File[]) => void }) {
  const { inputs, openFiles, openCamera } = useFilePickers(onFiles);
  return (
    <div className="relative pt-3 sm:pt-10" data-open={open}>
      {inputs}
      {/* A folha que entra no envelope enquanto se arrasta um arquivo */}
      <div
        aria-hidden="true"
        className={`folha absolute inset-x-[10%] top-0 h-40 transition-transform duration-300 ease-out motion-reduce:transition-none ${
          open ? 'translate-y-0' : 'translate-y-16'
        }`}
      >
        <div className="mx-6 mt-5 space-y-2">
          {[72, 88, 60].map((w) => (
            <div key={w} className="h-1.5 bg-linha" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[3px] bg-kraft text-kraft-tinta shadow-folha-alta">
        {/* Boca do envelope: a aba de cima e o fecho de botão e cordão, enrolado em oito */}
        <div aria-hidden="true" className="h-12 border-b-2 border-kraft-escuro/60 bg-kraft-claro sm:h-14" />
        <svg aria-hidden="true" viewBox="0 0 80 104" className="absolute top-1 left-1/2 h-[6.5rem] -translate-x-1/2 sm:top-2">
          <path
            d="M40 24 C62 30 62 66 40 78 C18 90 18 54 40 46 C58 40 60 12 40 24 C22 34 20 64 40 78 C52 86 66 92 58 102"
            fill="none"
            stroke="#f1e7cf"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="40" cy="24" r="10" fill="var(--kraft-escuro)" />
          <circle cx="40" cy="24" r="3.2" fill="var(--kraft-claro)" />
          <circle cx="40" cy="78" r="10" fill="var(--kraft-escuro)" />
          <circle cx="40" cy="78" r="3.2" fill="var(--kraft)" />
        </svg>

        <div className="relative px-4 pt-12 pb-5 sm:px-8 sm:pt-14 sm:pb-8">
          {/* Os furos que deixam ver se tem algo dentro */}
          <div aria-hidden="true" className="absolute top-14 right-3.5 flex flex-col gap-4 sm:top-16 sm:right-5 sm:gap-5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`size-6 rounded-full sm:size-7 shadow-[inset_0_2px_3px_rgb(40_25_5/0.45)] transition-colors duration-300 ${open ? 'bg-papel' : 'bg-mesa'}`}
              />
            ))}
          </div>

          <table aria-hidden="true" className="w-[calc(100%-2.75rem)] border-collapse text-left text-[0.95rem]">
            <thead>
              <tr className="border-b-2 border-kraft-tinta/70 text-[0.8rem]">
                <th className="py-1.5 pr-3 font-bold">Para</th>
                <th className="w-14 py-1.5 text-right font-bold">Data</th>
              </tr>
            </thead>
            <tbody>
              {HISTORY.map((h, i) => (
                <tr key={h.to} className={`border-b border-kraft-tinta/45 align-top ${i === 0 ? 'hidden sm:table-row' : ''}`}>
                  <td className="py-2 pr-3 leading-snug">
                    <span className="line-through decoration-[#1f3ea3] decoration-2">{h.to}</span>
                    <span className="block text-[0.85rem] line-through decoration-[#1f3ea3] decoration-2">{h.subject}</span>
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    <span className="line-through decoration-[#1f3ea3] decoration-2">{h.date}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* A linha em branco: o próximo envio é o seu */}
          <div className="folha mt-4 grid gap-3.5 px-4 py-4 text-tinta sm:mt-5 sm:px-5 sm:py-5">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primario h-12 grow px-5 text-[1.02rem] sm:grow-0" onClick={openFiles}>
                <Plus />
                Escolher arquivos
              </button>
              <button type="button" className="btn btn-contorno h-12 grow sm:hidden" onClick={openCamera}>
                <Camera />
                Fotografar
              </button>
            </div>
            <div>
              <p className="leading-snug font-bold">
                <span className="hidden sm:inline">Ou arraste fotos e PDFs para este envelope.</span>
                <span className="sm:hidden">Fotos e PDFs, do celular ou do computador.</span>
              </p>
              <p className="mt-0.5 text-sm text-suave">
                JPG, PNG, foto de iPhone (HEIC) e PDF, mesmo com senha.
                <span className="hidden sm:inline"> Também dá para colar uma imagem com Ctrl+V.</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
