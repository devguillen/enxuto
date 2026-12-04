import { useRef } from 'react';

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
