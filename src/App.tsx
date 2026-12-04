import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { formatBytes } from './core/bytes';
import { importFiles } from './state/importFiles';
import { initialState, reducer, saveSettings } from './state/store';
import { Envelope, useFilePickers } from './ui/Envelope';
import { Download, Lock } from './ui/icons';
import { PageGrid } from './ui/PageGrid';
import { PasswordDialog } from './ui/PasswordDialog';
import { PreviewDialog } from './ui/PreviewDialog';
import { ScanEditor } from './ui/ScanEditor';
import { SendPanel } from './ui/SendPanel';
import { Toast, useToast } from './ui/Toast';
import { useDownload } from './ui/useDownload';
import { useProcessing } from './ui/useProcessing';

interface PasswordRequest {
  fileName: string;
  incorrect: boolean;
  resolve: (value: string | null) => void;
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const processing = useProcessing(state);
  const { toast, show, dismiss } = useToast();
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [password, setPassword] = useState<PasswordRequest | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => saveSettings(state.settings), [state.settings]);

  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setImporting({ done: 0, total: files.length });
      const result = await importFiles(files, {
        autoScan: true,
        askPassword: (fileName, incorrect) => new Promise((resolve) => setPassword({ fileName, incorrect, resolve })),
        onProgress: (done, total) => setImporting({ done, total }),
      });
      setImporting(null);
      if (result.pages.length) dispatch({ type: 'add', sources: result.sources, pages: result.pages });
      const straightened = result.pages.filter((p) => p.autoCropped).length;
      if (result.errors.length) show(result.errors.join(' '), { tone: 'erro' });
      else if (straightened) {
        show(
          straightened === 1
            ? 'Encontrei a folha na foto e endireitei. Dá para ajustar no botão de recorte.'
            : `Encontrei e endireitei ${straightened} documentos nas fotos.`,
        );
      }
    },
    [show],
  );

  // Arrastar arquivos para qualquer lugar da janela.
  const depth = useRef(0);
  useEffect(() => {
    const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current++;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      void addFiles([...(e.dataTransfer?.files ?? [])]);
    };
    // Colar uma imagem (um print, por exemplo) com Ctrl+V.
    const paste = (e: ClipboardEvent) => {
      // Colando texto num campo, o Ctrl+V é do campo.
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        void addFiles(files.map((f, i) => (f.name === 'image.png' ? new File([f], `colado-${i + 1}.png`, { type: f.type }) : f)));
      }
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
    };
  }, [addFiles]);

  const { inputs, openFiles } = useFilePickers((files) => void addFiles(files));

  const removePage = (id: string) => {
    const index = state.pages.findIndex((p) => p.id === id);
    const page = state.pages[index];
    if (!page) return;
    dispatch({ type: 'remove', id });
    show(`Página ${index + 1} retirada.`, { action: { label: 'Desfazer', run: () => dispatch({ type: 'restore', page, index }) } });
  };

  const empty = state.pages.length === 0;
  const result = processing.status === 'done' ? processing.result : null;
  const download = useDownload(result, state.settings.fileName, state.settings.format);

  return (
    <>
      {inputs}
      <div className="mx-auto max-w-[1180px] px-4 pb-28 sm:px-8 lg:pb-16">
        <header className="flex items-start justify-between gap-4 pb-6">
          {/* A etiqueta na aba da pasta */}
          <a
            href="./"
            className="rounded-b-[3px] bg-papel px-4 pt-4 pb-2 text-[1.4rem] leading-none font-extrabold tracking-tight shadow-folha sm:px-5 sm:pt-5"
          >
            Enxuto
          </a>
          <p className="flex items-center gap-1.5 pt-4 text-sm text-suave sm:pt-5">
            <Lock />
            <span>
              <span className="hidden sm:inline">Seus arquivos </span>
              <span className="sm:hidden">Nada </span>
              <span className="hidden sm:inline">não saem</span>
              <span className="sm:hidden">sai</span> deste aparelho
            </span>
          </p>
        </header>

        {empty ? (
          <main id="conteudo" className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:items-start lg:gap-16">
            <div>
              <h1 className="mt-6 max-w-[15ch] text-[2.5rem] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance sm:mt-10 sm:text-[3.9rem]">
                Seus documentos no tamanho que o site pede.
              </h1>
              <p className="mt-5 max-w-[46ch] text-[1.08rem] leading-relaxed text-pretty">
                Junte fotos e PDFs, endireite o que foi fotografado torto e comprima até caber no limite. Tudo acontece
                aqui, no navegador: nenhum arquivo é enviado para a internet.
              </p>
              <Measured />
            </div>
            <div className="mt-8 lg:mt-0">
              <Envelope open={dragging} onFiles={(files) => void addFiles(files)} />
              {importing && <ImportingNote {...importing} />}
            </div>
          </main>
        ) : (
          <main id="conteudo" className="lg:grid lg:grid-cols-[minmax(0,1fr)_23.5rem] lg:items-start lg:gap-10">
            <section aria-labelledby="titulo-paginas">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h1 id="titulo-paginas" className="text-[1.6rem] font-extrabold tracking-tight">
                  {state.pages.length} {state.pages.length === 1 ? 'página' : 'páginas'}
                </h1>
                <p className="text-sm text-suave">Arraste para mudar a ordem. Ela é a ordem do arquivo.</p>
              </div>
              {importing && <ImportingNote {...importing} />}
              <PageGrid
                pages={state.pages}
                sources={state.sources}
                settings={state.settings}
                onMove={(from, to) => dispatch({ type: 'move', from, to })}
                onRotate={(id, by) => dispatch({ type: 'rotate', id, by })}
                onEdit={setEditing}
                onRemove={removePage}
                onAdd={openFiles}
              />
              <button
                type="button"
                className="btn btn-leve mt-8 text-suave"
                onClick={() => {
                  const snapshot = state;
                  dispatch({ type: 'clear' });
                  show('Tudo limpo.', {
                    action: {
                      label: 'Desfazer',
                      run: () => dispatch({ type: 'add', sources: Object.values(snapshot.sources), pages: snapshot.pages }),
                    },
                  });
                }}
              >
                Começar de novo
              </button>
            </section>

            <aside aria-label="Envio" className="folha mt-10 p-5 sm:p-6 lg:sticky lg:top-6 lg:mt-0">
              <SendPanel
                settings={state.settings}
                pageCount={state.pages.length}
                processing={processing}
                download={download}
                onChange={(patch) => dispatch({ type: 'settings', patch })}
                onPreview={() => setPreviewing(true)}
              />
            </aside>
          </main>
        )}

        <footer className="mt-16 text-sm text-suave">
          Código aberto. Funciona sem internet depois da primeira visita.
        </footer>
      </div>

      {/* No celular, o resultado e o botão de baixar ficam sempre à mão. */}
      {!empty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-linha bg-papel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className={`text-lg leading-tight font-extrabold ${result && !result.fits ? 'text-erro' : ''}`}>
                {result ? formatBytes(result.size) : 'Calculando…'}
              </p>
              <p className="text-xs text-suave">
                {result ? (result.fits ? 'cabe' : 'não cabe') : ''} no limite de {formatBytes(state.settings.limit)}
              </p>
            </div>
            <a
              href={download.url ?? undefined}
              download={download.name}
              aria-disabled={!download.url}
              onClick={(e) => {
                if (!download.url) e.preventDefault();
              }}
              className={`btn btn-primario ${download.url ? '' : 'pointer-events-none opacity-45'}`}
            >
              <Download />
              Baixar
            </a>
          </div>
        </div>
      )}

      {dragging && !empty && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-kraft/30 backdrop-blur-[2px]">
          <p className="rounded-2xl bg-papel px-6 py-4 text-lg font-bold shadow-folha-alta">Solte para adicionar as páginas</p>
        </div>
      )}

      {editing &&
        (() => {
          const index = state.pages.findIndex((p) => p.id === editing);
          const page = state.pages[index];
          if (!page) return null;
          return (
            <ScanEditor
              page={page}
              number={index + 1}
              settings={state.settings}
              onClose={() => setEditing(null)}
              onApply={(r) => {
                dispatch({ type: 'crop', id: page.id, crop: r.crop, physical: r.physical, auto: false, color: r.color, turns: r.turns });
                setEditing(null);
              }}
            />
          );
        })()}

      {previewing && result && <PreviewDialog result={result} fileName={download.name} onClose={() => setPreviewing(false)} />}

      {password && (
        <PasswordDialog
          fileName={password.fileName}
          incorrect={password.incorrect}
          onSubmit={(value) => {
            password.resolve(value);
            setPassword(null);
          }}
          onCancel={() => {
            password.resolve(null);
            setPassword(null);
          }}
        />
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

/** Números medidos no próprio app (os mesmos do README). */
const MEASURED = [
  { input: 'Foto torta de um comprovante, 8 MP', output: '184 KB, folha A4 endireitada' },
  { input: 'Frente e verso do RG, 1,7 MB', output: '15 KB em preto e branco' },
  { input: 'Três fotos e um PDF, 2,5 MB', output: '360 KB, texto do PDF intacto' },
];

function Measured() {
  return (
    <table className="mt-10 hidden w-full max-w-[34rem] border-collapse text-left text-[0.95rem] sm:table">
      <caption className="mb-2 text-left text-sm text-suave">Medido no próprio Enxuto, num notebook comum:</caption>
      <thead>
        <tr className="border-b-2 border-tinta text-[0.8rem]">
          <th scope="col" className="py-1.5 pr-4 font-bold">
            Entrou
          </th>
          <th scope="col" className="py-1.5 font-bold">
            Saiu
          </th>
        </tr>
      </thead>
      <tbody>
        {MEASURED.map((m) => (
          <tr key={m.input} className="border-b border-tinta/30">
            <td className="py-2.5 pr-4">{m.input}</td>
            <td className="py-2.5 font-bold">{m.output}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ImportingNote({ done, total }: { done: number; total: number }) {
  return (
    <p role="status" className="mt-4 mb-4 text-center font-medium text-suave">
      Abrindo {total === 1 ? 'o arquivo' : `os arquivos (${Math.min(done + 1, total)} de ${total})`}…
    </p>
  );
}
