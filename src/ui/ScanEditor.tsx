import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { ColorMode } from '../core/filters';
import { fullQuad, isConvex, rectifiedSizeIn, type Point, type Quad } from '../core/geometry';
import { A4, ID_CARD, snapToKnownFormat, type Physical } from '../core/paper';
import { getEngine } from '../engine/client';
import { specOf } from '../engine/pipeline';
import type { Page, QuarterTurns, Settings } from '../engine/types';
import { Dialog } from './Dialog';
import { Expand, RotateLeft, RotateRight, Wand } from './icons';

type FormatChoice = 'auto' | 'a4' | 'card' | 'free';

const CORNER_NAMES = ['Canto superior esquerdo', 'Canto superior direito', 'Canto inferior direito', 'Canto inferior esquerdo'];

const COLOR_CHOICES: { value: ColorMode | null; label: string }[] = [
  { value: null, label: 'Igual às outras' },
  { value: 'original', label: 'Como está' },
  { value: 'enhance', label: 'Realçado' },
  { value: 'gray', label: 'Cinza' },
  { value: 'bw', label: 'Preto e branco' },
];

export interface EditorResult {
  crop: Quad | null;
  physical: Physical | null;
  color: ColorMode | null;
  turns: QuarterTurns;
}

/**
 * Editor de recorte: arraste os quatro cantos até as pontas da folha. Uma
 * lupa mostra de perto onde o canto está (o dedo esconde o que está embaixo
 * dele). As setas do teclado movem o canto selecionado pixel a pixel.
 */
export function ScanEditor({
  page,
  number,
  settings,
  onApply,
  onClose,
}: {
  page: Page;
  number: number;
  settings: Settings;
  onApply: (result: EditorResult) => void;
  onClose: () => void;
}) {
  const baseKey = `${page.sourceId}#${page.pageIndex}`;
  const [image, setImage] = useState<string | null>(null);
  const [quad, setQuad] = useState<Quad>(page.crop ?? fullQuad(page.width, page.height));
  const [format, setFormat] = useState<FormatChoice>(page.crop ? (page.physical ? 'auto' : 'free') : 'auto');
  const [color, setColor] = useState<ColorMode | null>(page.color);
  const [turns, setTurns] = useState<QuarterTurns>(page.turns);
  const [detecting, setDetecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const headingId = useId();

  useEffect(() => {
    let url: string | null = null;
    void getEngine()
      .baseImage(baseKey, 1800)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setImage(url);
      });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [baseKey]);

  const whole = isWhole(quad, page);
  const size = rectifiedSizeIn(quad, page.width, page.height);
  const physical: Physical | null =
    whole || format === 'free'
      ? null
      : format === 'a4'
        ? oriented(A4, size)
        : format === 'card'
          ? oriented(ID_CARD, size)
          : snapToKnownFormat(size.width, size.height);

  const detect = async () => {
    setDetecting(true);
    setNotice(null);
    const found = await getEngine().detect(baseKey);
    setDetecting(false);
    if (found && found.confidence > 0.6) setQuad(found.quad);
    else setNotice('Não achei a borda da folha. Arraste os cantos até as pontas do documento.');
  };

  const result: EditorResult = { crop: whole ? null : quad, physical, color, turns };

  return (
    <Dialog title={`Ajustar a página ${number}`} labelledBy={headingId} size="full" onClose={onClose}>
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-linha px-4 py-3 sm:px-6">
          <h2 id={headingId} className="text-lg font-extrabold">
            Ajustar a página {number}
          </h2>
          <div className="flex gap-2">
            <button type="button" className="btn btn-leve" onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primario" onClick={() => onApply(result)}>
              Aplicar
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1">
          <div className="relative min-h-[45dvh] bg-mesa p-4 sm:p-6">
            {image ? (
              <CropArea image={image} page={page} quad={quad} onChange={setQuad} />
            ) : (
              <p className="absolute inset-0 flex items-center justify-center text-suave">Abrindo a imagem…</p>
            )}
          </div>

          <div className="space-y-6 overflow-y-auto border-t border-linha p-4 sm:p-6 lg:border-t-0 lg:border-l">
            <section>
              <h3 className="rotulo">Recorte</h3>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="ficha" onClick={detect} disabled={detecting}>
                  <Wand />
                  {detecting ? 'Procurando…' : 'Achar a folha'}
                </button>
                <button type="button" className="ficha" onClick={() => setQuad(fullQuad(page.width, page.height))}>
                  <Expand />
                  Imagem inteira
                </button>
              </div>
              {notice && <p className="mt-2 text-sm text-erro">{notice}</p>}
              <p className="mt-2 text-sm text-suave">Arraste os pontos até as pontas da folha. Com o teclado, use Tab e as setas.</p>
            </section>

            {!whole && (
              <section>
                <h3 className="rotulo">Tamanho no PDF</h3>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tamanho no PDF">
                  {(
                    [
                      ['auto', 'Automático'],
                      ['a4', 'Folha A4'],
                      ['card', 'Cartão (RG, CNH)'],
                      ['free', 'Livre'],
                    ] as const
                  ).map(([value, label]) => (
                    <button key={value} type="button" role="radio" aria-checked={format === value} className="ficha" onClick={() => setFormat(value)}>
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-suave">
                  {physical
                    ? `${physical.label}: sai no PDF em tamanho real (${fmtCm(physical.widthMm)} × ${fmtCm(physical.heightMm)} cm), como numa cópia.`
                    : 'Sem tamanho fixo: ocupa a folha.'}
                </p>
              </section>
            )}

            <section>
              <h3 className="rotulo">Cores desta página</h3>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cores desta página">
                {COLOR_CHOICES.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    role="radio"
                    aria-checked={color === c.value}
                    className="ficha"
                    onClick={() => setColor(c.value)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h3 className="rotulo">Resultado</h3>
              <div className="flex items-start gap-3">
                <ResultPreview page={page} settings={settings} result={result} />
                <div className="flex flex-col gap-1">
                  <button type="button" className="btn btn-contorno h-10 px-3" aria-label="Girar para a esquerda" onClick={() => setTurns(((turns + 3) % 4) as QuarterTurns)}>
                    <RotateLeft />
                  </button>
                  <button type="button" className="btn btn-contorno h-10 px-3" aria-label="Girar para a direita" onClick={() => setTurns(((turns + 1) % 4) as QuarterTurns)}>
                    <RotateRight />
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function fmtCm(mm: number) {
  return (mm / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function oriented(format: Physical, size: { width: number; height: number }): Physical {
  const long = Math.max(format.widthMm, format.heightMm);
  const short = Math.min(format.widthMm, format.heightMm);
  return size.width >= size.height
    ? { widthMm: long, heightMm: short, label: format.label }
    : { widthMm: short, heightMm: long, label: format.label };
}

function isWhole(quad: Quad, page: Page): boolean {
  const full = fullQuad(page.width, page.height);
  return quad.every((p, i) => Math.abs(p.x - full[i].x) < 2 && Math.abs(p.y - full[i].y) < 2);
}

/* ------------------------------------------------------------------ */

function CropArea({ image, page, quad, onChange }: { image: string; page: Page; quad: Quad; onChange: (q: Quad) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [active, setActive] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A imagem ocupa o maior espaço possível sem distorcer.
  const scale = box.width && box.height ? Math.min(box.width / page.width, box.height / page.height) : 0;
  const shown = { width: page.width * scale, height: page.height * scale };
  const offset = { x: (box.width - shown.width) / 2, y: (box.height - shown.height) / 2 };
  const toScreen = (p: Point) => ({ x: offset.x + p.x * scale, y: offset.y + p.y * scale });
  const pts = quad.map(toScreen);

  const move = (index: number, p: Point) => {
    const next = [...quad] as Quad;
    next[index] = { x: Math.min(page.width, Math.max(0, p.x)), y: Math.min(page.height, Math.max(0, p.y)) };
    if (isConvex(next)) onChange(next); // não deixa o recorte se cruzar
  };

  const pointer = (index: number) => ({
    onPointerDown: (e: PointerEvent<SVGGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setActive(index);
      setDragging(true);
    },
    onPointerMove: (e: PointerEvent<SVGGElement>) => {
      if (!dragging || active !== index || !boxRef.current) return;
      const rect = boxRef.current.getBoundingClientRect();
      move(index, { x: (e.clientX - rect.left - offset.x) / scale, y: (e.clientY - rect.top - offset.y) / scale });
    },
    onPointerUp: () => setDragging(false),
    onPointerCancel: () => setDragging(false),
  });

  const key = (index: number) => (e: KeyboardEvent<SVGGElement>) => {
    const step = (e.shiftKey ? 10 : 1) / Math.max(scale, 0.01);
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    move(index, { x: quad[index].x + d[0], y: quad[index].y + d[1] });
  };

  const outline = useMemo(() => pts.map((p) => `${p.x},${p.y}`).join(' '), [pts]);

  return (
    <div ref={boxRef} className="relative h-full w-full touch-none select-none">
      {scale > 0 && (
        <>
          <img
            src={image}
            alt="Foto original"
            draggable={false}
            className="absolute"
            style={{ left: offset.x, top: offset.y, width: shown.width, height: shown.height }}
          />
          <svg className="absolute inset-0 h-full w-full overflow-visible" aria-label="Recorte">
            {/* Escurece o que fica fora do recorte */}
            <path
              d={`M${offset.x},${offset.y}h${shown.width}v${shown.height}h${-shown.width}z M${outline.replace(/ /g, ' L')}z`}
              fill="rgb(10 12 16 / 0.5)"
              fillRule="evenodd"
            />
            <polygon points={outline} fill="none" stroke="var(--caneta)" strokeWidth={2.5} />
            {pts.map((p, i) => (
              <g
                key={i}
                role="slider"
                tabIndex={0}
                aria-label={CORNER_NAMES[i]}
                aria-valuetext={`${Math.round(quad[i].x)}, ${Math.round(quad[i].y)}`}
                className="cursor-grab outline-none active:cursor-grabbing [&:focus-visible>circle:last-child]:stroke-tinta"
                onFocus={() => setActive(i)}
                onKeyDown={key(i)}
                {...pointer(i)}
              >
                <circle cx={p.x} cy={p.y} r={24} fill="transparent" />
                <circle cx={p.x} cy={p.y} r={10} fill="var(--papel)" stroke="var(--caneta)" strokeWidth={3} />
              </g>
            ))}
          </svg>
          {dragging && active !== null && (
            <Loupe image={image} point={quad[active]} screen={pts[active]} scale={scale} page={page} box={box} />
          )}
        </>
      )}
    </div>
  );
}

/** Lupa de 3× acima do dedo, com uma mira no ponto exato do canto. */
function Loupe({
  image,
  point,
  screen,
  scale,
  page,
  box,
}: {
  image: string;
  point: Point;
  screen: Point;
  scale: number;
  page: Page;
  box: { width: number; height: number };
}) {
  const size = 128;
  const zoom = 3;
  const left = Math.min(box.width - size, Math.max(0, screen.x - size / 2));
  const top = screen.y - size - 36 < 0 ? screen.y + 36 : screen.y - size - 36;
  const bgW = page.width * scale * zoom;
  const bgH = page.height * scale * zoom;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute overflow-hidden rounded-full border-4 border-papel shadow-folha-alta"
      style={{
        left,
        top,
        width: size,
        height: size,
        backgroundImage: `url(${image})`,
        backgroundSize: `${bgW}px ${bgH}px`,
        backgroundPosition: `${size / 2 - point.x * scale * zoom}px ${size / 2 - point.y * scale * zoom}px`,
        backgroundRepeat: 'no-repeat',
        backgroundColor: 'var(--mesa)',
      }}
    >
      <div className="absolute top-1/2 left-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-caneta" />
      <div className="absolute top-1/2 left-1/2 h-0.5 w-5 -translate-x-1/2 -translate-y-1/2 bg-caneta" />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ResultPreview({ page, settings, result }: { page: Page; settings: Settings; result: EditorResult }) {
  const spec = specOf({ ...page, crop: result.crop, physical: result.physical, color: result.color, turns: 0 }, settings);
  const key = JSON.stringify(spec);
  const [shown, setShown] = useState<{ key: string; url: string } | null>(null);
  const busy = shown?.key !== key;
  const url = shown?.url ?? null;

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(async () => {
      const blob = await getEngine().preview(JSON.parse(key), 640);
      if (!alive) return;
      const made = URL.createObjectURL(blob);
      setShown((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return { key, url: made };
      });
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [key]);

  const odd = result.turns % 2 === 1;
  return (
    <div className="relative flex aspect-[3/4] w-44 items-center justify-center overflow-hidden rounded-[2px] bg-papel shadow-folha">
      {url && (
        <img
          src={url}
          alt="Como a página vai ficar"
          className={`transition-[transform,opacity] duration-200 ${busy ? 'opacity-60' : ''}`}
          style={{
            maxWidth: odd ? '133.33%' : '100%',
            maxHeight: odd ? '75%' : '100%',
            transform: `rotate(${result.turns * 90}deg)`,
          }}
        />
      )}
    </div>
  );
}
