import { useEffect, useRef, type ReactNode } from 'react';
import { Close } from './icons';

/** Diálogo nativo (<dialog>): foco preso dentro, Esc fecha, fundo inerte. */
export function Dialog({
  title,
  onClose,
  children,
  size = 'md',
  labelledBy,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: 'md' | 'full';
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const sizing =
    size === 'full'
      ? 'h-[100dvh] max-h-none w-screen max-w-none sm:h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:rounded-[4px]'
      : 'w-[min(28rem,calc(100vw-2rem))] rounded-[4px]';

  return (
    <dialog
      ref={ref}
      aria-label={labelledBy ? undefined : title}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`m-auto bg-papel p-0 text-tinta shadow-folha-alta backdrop:bg-[rgb(10_12_16/0.55)] ${sizing}`}
    >
      {size === 'md' ? (
        <div className="p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="text-[1.3rem] leading-tight font-extrabold">{title}</h2>
            <button type="button" aria-label="Fechar" className="btn btn-leve -mt-1 -mr-2 h-9 px-2" onClick={onClose}>
              <Close />
            </button>
          </div>
          {children}
        </div>
      ) : (
        children
      )}
    </dialog>
  );
}
