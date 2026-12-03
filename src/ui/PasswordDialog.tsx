import { useId, useState } from 'react';
import { Dialog } from './Dialog';
import { Lock } from './icons';

/**
 * Faturas, holerites e extratos costumam vir com senha (muitas vezes o CPF).
 * A senha só é usada para abrir o arquivo aqui; o resultado sai sem senha.
 */
export function PasswordDialog({
  fileName,
  incorrect,
  onSubmit,
  onCancel,
}: {
  fileName: string;
  incorrect: boolean;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState('');
  const id = useId();
  return (
    <Dialog title="Este PDF tem senha" onClose={onCancel}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value) onSubmit(value);
        }}
      >
        <p className="text-[0.95rem] leading-relaxed text-suave">
          <strong className="font-semibold text-tinta">{fileName}</strong> está protegido. Muitas faturas e holerites
          usam os números do CPF como senha.
        </p>
        <label htmlFor={id} className="rotulo mt-4">
          Senha
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-suave" />
          <input
            id={id}
            type="password"
            className="campo pl-11"
            autoFocus
            autoComplete="off"
            value={value}
            aria-invalid={incorrect}
            aria-describedby={incorrect ? `${id}-erro` : undefined}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        {incorrect && (
          <p id={`${id}-erro`} className="mt-2 text-sm text-erro">
            Senha incorreta. Tente de novo.
          </p>
        )}
        <p className="mt-3 text-sm text-suave">A senha não sai deste computador. O arquivo final vem sem senha.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-leve" onClick={onCancel}>
            Pular este arquivo
          </button>
          <button type="submit" className="btn btn-primario" disabled={!value}>
            Abrir
          </button>
        </div>
      </form>
    </Dialog>
  );
}
