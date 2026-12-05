import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { formatBytes, KB } from './core/bytes';
import { importFiles } from './state/importFiles';
import { initialState, reducer, saveSettings } from './state/store';
import { useFilePickers } from './ui/useFilePickers';
import { Download, Lock } from './ui/icons';
import { Bookmark } from './ui/Bookmark';
import { Home, SAMPLE } from './ui/Home';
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
  const [loadingSample, setLoadingSample] = useState(false);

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

  const { inputs, openFiles, openCamera } = useFilePickers((files) => void addFiles(files));

  // A mesma foto do antes e depois da tela inicial, com o mesmo limite.
  const loadSample = async () => {
    setLoadingSample(true);
    try {
      const response = await fetch(SAMPLE.url);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      dispatch({ type: 'settings', patch: { limit: 200 * KB } });
      await addFiles([new File([blob], SAMPLE.name, { type: 'image/jpeg' })]);
    } catch {
      show('Não consegui abrir a foto de exemplo. Confira a internet e tente de novo.', { tone: 'erro' });
    } finally {
      setLoadingSample(false);
    }
  };

  const removePage = (id: string) => {
    const index = state.pages.findIndex((p) => p.id === id);
    const page = state.pages[index];
    if (!page) return;
    dispatch({ type: 'remove', id });
    show(`Página ${index + 1} retirada.`, { action: { label: 'Desfazer', run: () => dispatch({ type: 'restore', page, index }) } });
  };

  // "Começar de novo" e a fita do topo fazem o mesmo, com desfazer.
  const startOver = () => {
    const snapshot = state;
    dispatch({ type: 'clear' });
    show('Tudo limpo.', {
      action: {
        label: 'Desfazer',
        run: () => dispatch({ type: 'add', sources: Object.values(snapshot.sources), pages: snapshot.pages }),
      },
    });
  };

  const empty = state.pages.length === 0;
  const result = processing.status === 'done' ? processing.result : null;
  const download = useDownload(result, state.settings.fileName, state.settings.format);

  return (
    <>
      {inputs}
      {empty ? (
        <Home
          limit={state.settings.limit}
          onLimit={(limit) => dispatch({ type: 'settings', patch: { limit } })}
          onOpenFiles={openFiles}
          onOpenCamera={openCamera}
          onSample={() => void loadSample()}
          loadingSample={loadingSample}
          status={importing ? importingText(importing) : null}
        />
      ) : (
        // Tela inteira, sem rolagem da página no computador: as folhas rolam por dentro
        // só quando são muitas, e o painel de envio ocupa toda a altura à direita.
        <div className="lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_clamp(30rem,44vw,44rem)]">
          <div className="flex flex-col px-4 sm:px-6 lg:min-h-0 lg:px-[clamp(2rem,4vw,4.5rem)]">
            <header className="flex items-start justify-between gap-4 pb-5">
              <Bookmark
                onClick={(e) => {
                  e.preventDefault();
                  startOver();
                }}
              />
              <p className="flex items-center gap-1.5 pt-5 text-sm text-suave">
                <Lock />
                <span>
                  <span className="hidden sm:inline">Seus arquivos </span>
                  <span className="sm:hidden">Nada </span>
                  <span className="hidden sm:inline">não saem</span>
                  <span className="sm:hidden">sai</span> deste aparelho
                </span>
              </p>
            </header>

            <main id="conteudo" className="lg:-mx-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-3 lg:pt-1 lg:pb-6">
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
                <button type="button" className="btn btn-leve mt-8 text-suave" onClick={startOver}>
                  Começar de novo
                </button>
              </section>
            </main>

            <footer className="hidden py-4 text-sm text-suave lg:block">
              Código aberto. Funciona sem internet depois da primeira visita.
            </footer>
          </div>

          <aside
            aria-label="Envio"
            className="@container folha mx-4 mt-10 mb-28 p-5 sm:mx-6 sm:p-6 lg:m-0 lg:h-dvh lg:overflow-y-auto lg:rounded-none lg:px-[clamp(1.75rem,2.6vw,2.75rem)] lg:py-[clamp(1rem,2.6vh,2rem)] lg:shadow-[-1px_0_0_var(--linha),-28px_0_60px_-40px_rgb(20_24_30/0.35)]"
          >
            <SendPanel
              settings={state.settings}
              pageCount={state.pages.length}
              processing={processing}
              download={download}
              onChange={(patch) => dispatch({ type: 'settings', patch })}
              onPreview={() => setPreviewing(true)}
            />
          </aside>
        </div>
      )}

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

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-kraft/30 backdrop-blur-[2px]">
          <p className="rounded-2xl bg-papel px-6 py-4 text-lg font-bold shadow-folha-alta">
            {empty ? 'Solte para começar' : 'Solte para adicionar as páginas'}
          </p>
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

function importingText({ done, total }: { done: number; total: number }) {
  return `Abrindo ${total === 1 ? 'o arquivo' : `os arquivos (${Math.min(done + 1, total)} de ${total})`}…`;
}

function ImportingNote(progress: { done: number; total: number }) {
  return (
    <p role="status" className="mt-4 mb-4 text-center font-medium text-suave">
      {importingText(progress)}
    </p>
  );
}
