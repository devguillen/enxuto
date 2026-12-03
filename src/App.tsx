import { useState } from 'react';
import { Envelope } from './ui/Envelope';

export default function App() {
  const [dragging] = useState(false);
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <span className="text-[1.45rem] font-extrabold tracking-tight">Enxuto</span>
      </header>
      <main>
        <h1 className="mx-auto max-w-[38rem] text-center text-[2.1rem] leading-[1.08] font-extrabold tracking-tight text-balance sm:text-[3rem]">
          Seus documentos no tamanho que o site pede
        </h1>
        <p className="mx-auto mt-4 max-w-[36rem] text-center text-[1.08rem] leading-relaxed text-suave text-balance">
          Junte fotos e PDFs, endireite o que foi fotografado torto e comprima até caber no limite. Nada sai do seu
          computador: tudo acontece aqui, no navegador.
        </p>
        <Envelope open={dragging} onFiles={() => undefined} />
      </main>
    </div>
  );
}
