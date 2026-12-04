import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Page, Settings, SourceFile } from '../engine/types';
import { specOf } from '../engine/pipeline';
import { Crop, Plus, RotateLeft, RotateRight, Trash } from './icons';
import { useThumbnail } from './useThumbnail';

interface Props {
  pages: Page[];
  sources: Record<string, SourceFile>;
  settings: Settings;
  onMove: (from: number, to: number) => void;
  onRotate: (id: string, by: 1 | -1) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
}

export function PageGrid({ pages, sources, settings, onMove, onRotate, onEdit, onRemove, onAdd }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const position = (id: string | number) => pages.findIndex((p) => p.id === id) + 1;

  // Leitores de tela ouvem o que acontece ao reordenar, em português.
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Página ${position(active.id)} selecionada. Use as setas para mover e espaço para soltar.`,
    onDragOver: ({ active, over }) => (over ? `Página ${position(active.id)} sobre a posição ${position(over.id)}.` : undefined),
    onDragEnd: ({ over }) => (over ? `Página movida para a posição ${position(over.id)}.` : 'Página solta.'),
    onDragCancel: () => 'Movimento cancelado.',
  };

  const end = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onMove(position(active.id) - 1, position(over.id) - 1);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={end}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: 'Para mover a página, aperte espaço, use as setas e aperte espaço de novo para soltar.',
        },
      }}
    >
      <SortableContext items={pages.map((p) => p.id)} strategy={rectSortingStrategy}>
        <ol className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4" aria-label="Páginas, na ordem do arquivo">
          {pages.map((page, i) => (
            <PageCard
              key={page.id}
              page={page}
              number={i + 1}
              source={sources[page.sourceId]}
              settings={settings}
              onRotate={onRotate}
              onEdit={onEdit}
              onRemove={onRemove}
            />
          ))}
          {/* No celular, uma faixa larga; no computador, uma folha em branco ao lado das outras */}
          <li className="col-span-2 sm:col-span-1">
            <button
              type="button"
              onClick={onAdd}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-[2px] border-2 border-dashed border-kraft-texto/45 font-bold text-kraft-texto transition-colors hover:border-kraft-texto hover:bg-papel/40 sm:aspect-[3/4] sm:h-auto sm:flex-col"
            >
              <Plus width="1.6em" height="1.6em" />
              Adicionar páginas
            </button>
          </li>
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function PageCard({
  page,
  number,
  source,
  settings,
  onRotate,
  onEdit,
  onRemove,
}: {
  page: Page;
  number: number;
  source: SourceFile | undefined;
  settings: Settings;
  onRotate: (id: string, by: 1 | -1) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.id });
  const spec = specOf(page, settings);
  const thumb = useThumbnail(spec, source, page.pageIndex);
  const odd = page.turns % 2 === 1;
  const label = `Página ${number}${page.autoCropped ? ', endireitada' : ''}${
    source ? `, ${source.name}${source.pageCount > 1 ? ` página ${page.pageIndex + 1}` : ''}` : ''
  }`;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className="group"
    >
      <div className="relative">
        <div
          {...attributes}
          {...listeners}
          aria-label={`${label}. Arraste para mudar a ordem.`}
          title={label}
          className={`relative aspect-[3/4] w-full cursor-grab touch-manipulation overflow-hidden rounded-[2px] bg-papel transition-shadow active:cursor-grabbing ${
            isDragging ? 'shadow-folha-alta' : 'shadow-folha'
          }`}
        >
          {thumb ? (
            <img
              src={thumb}
              alt=""
              draggable={false}
              className="absolute top-1/2 left-1/2 select-none transition-transform duration-200 ease-out motion-reduce:transition-none"
              style={{
                maxWidth: odd ? '133.33%' : '100%',
                maxHeight: odd ? '75%' : '100%',
                transform: `translate(-50%, -50%) rotate(${page.turns * 90}deg)`,
              }}
            />
          ) : (
            <div className="absolute inset-0 animate-pulse bg-linha/50 motion-reduce:animate-none" />
          )}
        </div>
        {/* Fora da área arrastável: o nome dela, para leitores de tela, já diz isso. */}
        {/* O número da folha, carimbado no canto como nas folhas de um processo */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 right-1.5 rotate-[4deg] border-[1.5px] border-carimbo bg-papel/85 px-1 text-[0.7rem] leading-tight font-bold text-carimbo tabular-nums sm:top-2 sm:right-2 sm:text-[0.75rem]"
        >
          fl. {number}
        </span>
        {page.autoCropped && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1.5 -rotate-2 border-[1.5px] border-caneta bg-papel/85 px-1 text-[0.68rem] leading-tight font-bold text-caneta sm:bottom-2 sm:left-2 sm:text-[0.72rem]"
          >
            Endireitada
          </span>
        )}
      </div>
      <div className="mt-1 -ml-1.5 flex items-center">
        <div className="flex items-center">
          <ToolButton label={`Girar a página ${number} para a esquerda`} onClick={() => onRotate(page.id, -1)}>
            <RotateLeft />
          </ToolButton>
          <ToolButton label={`Girar a página ${number} para a direita`} onClick={() => onRotate(page.id, 1)}>
            <RotateRight />
          </ToolButton>
          <ToolButton label={`Recortar e ajustar a página ${number}`} onClick={() => onEdit(page.id)}>
            <Crop />
          </ToolButton>
          <ToolButton label={`Tirar a página ${number}`} onClick={() => onRemove(page.id)}>
            <Trash />
          </ToolButton>
        </div>
      </div>
    </li>
  );
}

function ToolButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-9 items-center justify-center rounded-[3px] text-suave transition-colors hover:bg-tinta/[0.08] hover:text-tinta"
    >
      {children}
    </button>
  );
}
