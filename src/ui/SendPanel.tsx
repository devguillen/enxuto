import { useId, useState, type ReactNode } from 'react';
import { formatBytes, KB, MB, parseSize } from '../core/bytes';
import type { ColorMode } from '../core/filters';
import type { Settings } from '../engine/types';
import { FitMeter } from './FitMeter';
import { Download, Eye } from './icons';
import type { Processing } from './useProcessing';
import type { Download as DownloadInfo } from './useDownload';

const LIMITS = [200 * KB, 500 * KB, 1 * MB, 2 * MB, 5 * MB, 10 * MB];

const COLORS: { value: ColorMode; label: string; hint: string }[] = [
  { value: 'original', label: 'Como está', hint: 'Mantém as cores. Fotos de documentos endireitadas ganham realce automático.' },
  { value: 'enhance', label: 'Realçado', hint: 'Tira sombra e amarelado: o papel fica branco e o texto escuro.' },
  { value: 'gray', label: 'Cinza', hint: 'Realçado e em tons de cinza. Fica um pouco menor.' },
  { value: 'bw', label: 'Preto e branco', hint: 'O texto fica mais nítido e o arquivo, muito menor. Ótimo para documentos só de texto.' },
];

interface Props {
  settings: Settings;
  pageCount: number;
  processing: Processing;
  download: DownloadInfo;
  onChange: (patch: Partial<Settings>) => void;
  onPreview: () => void;
}

export function SendPanel({ settings, pageCount, processing, download, onChange, onPreview }: Props) {
  const result = processing.status === 'done' ? processing.result : null;
  const ready = !!result && !!download.url;
  const { extension, url, name: downloadName } = download;
  const label =
    extension === '.zip' ? `Baixar ${pageCount} imagens (.zip)` : extension === '.jpg' ? 'Baixar imagem' : 'Baixar PDF';

  return (
    <div className="formulario">
      <LimitField limit={settings.limit} onChange={(limit) => onChange({ limit })} />

      <Field label="Formato">
        <Segmented
          name="formato"
          value={settings.format}
          options={[
            { value: 'pdf', label: 'PDF único' },
            { value: 'jpg', label: 'Imagem JPG' },
          ]}
          onChange={(format) => onChange({ format })}
        />
        {settings.format === 'jpg' && pageCount > 1 && (
          <Hint>Cada página vira uma imagem, e cada uma respeita o limite sozinha. Elas vêm juntas num .zip.</Hint>
        )}
      </Field>

      <Field label="Cores">
        <div className="flex flex-wrap gap-x-1 gap-y-0.5" role="radiogroup" aria-label="Cores">
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={settings.color === c.value}
              className="ficha"
              onClick={() => onChange({ color: c.value })}
            >
              {c.label}
            </button>
          ))}
        </div>
        <Hint>{COLORS.find((c) => c.value === settings.color)?.hint}</Hint>
      </Field>

      {settings.format === 'pdf' && (
        <Field label="Folha">
          <Segmented
            name="folha"
            value={settings.page}
            options={[
              { value: 'a4', label: 'A4' },
              { value: 'fit', label: 'Do tamanho da imagem' },
            ]}
            onChange={(page) => onChange({ page })}
          />
          {settings.page === 'a4' && (
            <label className="mt-2 flex cursor-pointer items-center gap-2.5 pl-1.5 text-[0.95rem]">
              <input
                type="checkbox"
                className="marca"
                checked={settings.perSheet === 2}
                onChange={(e) => onChange({ perSheet: e.target.checked ? 2 : 1 })}
              />
              Duas imagens por folha (frente e verso)
            </label>
          )}
        </Field>
      )}

      <NameField value={settings.fileName} extension={extension} onChange={(fileName) => onChange({ fileName })} />

      <div className="campo-caixa space-y-3">
        <FitMeter processing={processing} limit={settings.limit} multiple={result?.mime === 'application/zip'} />
        <a
          href={ready && url ? url : undefined}
          download={downloadName}
          aria-disabled={!ready}
          onClick={(e) => {
            if (!ready) e.preventDefault();
          }}
          className={`btn btn-primario h-12 w-full text-[1.02rem] ${ready ? '' : 'pointer-events-none opacity-45'}`}
        >
          <Download />
          {label}
          {result && <span className="font-normal opacity-80">{formatBytes(result.bytes.length)}</span>}
        </a>
        <button type="button" className="btn btn-leve w-full" disabled={!result} onClick={onPreview}>
          <Eye />
          Conferir como ficou
        </button>
      </div>
    </div>
  );
}

/** Uma caixa do formulário, com o nome do campo no canto de cima. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="campo-caixa">
      <legend className="rotulo float-left w-full">{label}</legend>
      <div className="clear-left">{children}</div>
    </fieldset>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-sm leading-snug text-suave">{children}</p>;
}

function Segmented<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-1 gap-y-0.5" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="ficha" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function LimitField({ limit, onChange }: { limit: number; onChange: (limit: number) => void }) {
  const preset = LIMITS.includes(limit);
  const [custom, setCustom] = useState(!preset);
  const [text, setText] = useState(preset ? '' : formatBytes(limit));
  const [invalid, setInvalid] = useState(false);
  const id = useId();

  const commit = () => {
    const value = parseSize(text);
    if (value && value >= 20 * KB) {
      setInvalid(false);
      onChange(value);
    } else setInvalid(true);
  };

  return (
    <Field label="Limite do site">
      <div className="flex flex-wrap gap-x-1 gap-y-0.5" role="radiogroup" aria-label="Limite do site">
        {LIMITS.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={!custom && limit === l}
            className="ficha"
            onClick={() => {
              setCustom(false);
              onChange(l);
            }}
          >
            {formatBytes(l)}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={custom} className="ficha" onClick={() => setCustom(true)}>
          Outro
        </button>
      </div>
      {custom ? (
        <div className="mt-3">
          <label htmlFor={id} className="sr-only">
            Limite personalizado
          </label>
          <input
            id={id}
            className="campo"
            placeholder="Ex.: 3 MB ou 800 KB"
            value={text}
            autoFocus
            inputMode="decimal"
            aria-invalid={invalid}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
          />
          {invalid && <p className="mt-1.5 text-sm text-erro">Escreva um tamanho como 3 MB ou 800 KB (mínimo 20 KB).</p>}
        </div>
      ) : (
        <Hint>Procure no site algo como “tamanho máximo: 2 MB”.</Hint>
      )}
    </Field>
  );
}

function NameField({ value, extension, onChange }: { value: string; extension: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="campo-caixa">
      <label htmlFor={id} className="rotulo">
        Nome do arquivo
      </label>
      <div className="relative">
        <input
          id={id}
          className="campo pr-14"
          value={value}
          placeholder="documento"
          maxLength={80}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-suave">{extension}</span>
      </div>
    </div>
  );
}
