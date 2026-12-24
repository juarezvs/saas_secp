"use client";
import { useState, type ReactNode } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
export function JanelaRecesso({
  titulo,
  iniciarEmTelaCheia = false,
  children,
}: {
  titulo: string;
  iniciarEmTelaCheia?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [telaCheia, setTelaCheia] = useState(iniciarEmTelaCheia);
  const acao = telaCheia
    ? "Restaurar tamanho da janela"
    : "Expandir para tela cheia";
  const botao =
    "inline-flex size-9 items-center justify-center rounded-lg border border-white/50 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white";
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open)
          router.replace("/cadastros/recessos-forenses", { scroll: false });
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/50" />
        <Dialog.Content
          aria-describedby={undefined}
          onPointerDownOutside={(e) => e.preventDefault()}
          className={
            "fixed inset-0 z-[61] flex flex-col overflow-auto bg-[var(--card)] text-[var(--foreground)] shadow-xl " +
            (telaCheia
              ? "h-dvh w-full"
              : "m-auto h-fit max-h-[90dvh] w-[95vw] max-w-6xl rounded-2xl")
          }
        >
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-[#002f6c] px-5 py-4 text-white">
            <Dialog.Title className="font-bold">{titulo}</Dialog.Title>
            <div className="flex shrink-0 items-center gap-2">
              {iniciarEmTelaCheia && (
                <button
                  type="button"
                  aria-label={acao}
                  title={acao}
                  className={botao}
                  onClick={() => setTelaCheia((atual) => !atual)}
                >
                  {telaCheia ? (
                    <Minimize2 size={18} />
                  ) : (
                    <Maximize2 size={18} />
                  )}
                </button>
              )}
              <Dialog.Close aria-label="Fechar janela" className={botao}>
                <X size={18} />
              </Dialog.Close>
            </div>
          </header>
          <div className="grow p-4">{children}</div>
          <footer className="flex justify-end border-t px-5 py-3">
            <Dialog.Close className="rounded-xl border px-4 py-2 text-xs font-bold">
              Fechar
            </Dialog.Close>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
