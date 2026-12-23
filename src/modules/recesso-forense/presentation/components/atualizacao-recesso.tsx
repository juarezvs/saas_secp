"use client";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
export function AtualizacaoRecesso() {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && !pending) start(() => router.refresh());
    };
    const id = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, pending]);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => router.refresh())}
      className="rounded-md border px-3 py-2 text-sm"
    >
      {pending ? "Atualizando…" : "Atualizar agora"}
    </button>
  );
}
