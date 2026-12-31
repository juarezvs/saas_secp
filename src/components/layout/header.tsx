"use client";

import { Suspense, useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  Gavel,
  LogOut,
  Menu,
  ShieldCheck,
  WandSparkles,
} from "lucide-react";
import { AccessibilityToolbar } from "@/components/accessibility/accessibility-toolbar";
import { NewYearCountdown } from "@/components/seasonal/NewYearCountdown";
import { SeasonalHeader } from "@/components/seasonal/SeasonalHeaderAnimation";
import { SecpLogo } from "@/components/brand/secp-logo";
import type { PerfilNavegacao } from "@/components/layout/sidebar";
import type { PreferenciasAcessibilidade } from "@/modules/auth/application/services/preferencias-acessibilidade.service";
import { PerfilPessoalDrawer } from "@/modules/perfil-pessoal/presentation/perfil-pessoal-drawer";

type HeaderProps = {
  nomeUsuario: string;
  matricula: string;
  funcaoOuCargo?: string | null;
  fotoUrl?: string | null;
  unidadeAtual: string;
  instituicaoLabel: string;
  perfis: PerfilNavegacao[];
  perfilAtivo: PerfilNavegacao;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onPerfilAtivoChange: (perfil: PerfilNavegacao) => void;
  onLogout: () => Promise<void>;
  sidebarRecolhida: boolean;
  drawerAberto: boolean;
  totalNotificacoes: number;
  alertaChefiaInicial?: {
    total: number;
    perfilCodigo: string;
    perfilNome: string;
  } | null;
  preferenciasAcessibilidade: PreferenciasAcessibilidade;
  onStartTour?: () => void;
};

export function Header({
  nomeUsuario,
  matricula,
  funcaoOuCargo,
  fotoUrl,
  unidadeAtual,
  instituicaoLabel,
  perfis,
  perfilAtivo,
  onToggleSidebar,
  onOpenMobileMenu,
  onPerfilAtivoChange,
  onLogout,
  sidebarRecolhida,
  drawerAberto,
  totalNotificacoes,
  alertaChefiaInicial,
  preferenciasAcessibilidade,
  onStartTour,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [totalNotificacoesAtual, setTotalNotificacoesAtual] =
    useState(totalNotificacoes);
  const [alertaChefia, setAlertaChefia] = useState(alertaChefiaInicial ?? null);
  const [seletorPerfilAberto, setSeletorPerfilAberto] = useState(false);
  const [perfilPendente, startTransition] = useTransition();
  const seletorPerfilRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const update = () => document.documentElement.style.setProperty("--secp-header-height", `${header.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(update);
    observer.observe(header);
    update();
    return () => { observer.disconnect(); document.documentElement.style.removeProperty("--secp-header-height"); };
  }, []);

  const buscarTotalNotificacoes = useCallback(async () => {
    try {
      const response = await fetch("/api/notificacoes/contador", {
        cache: "no-store",
      });

      if (!response.ok) {
        return totalNotificacoes;
      }

      const payload = (await response.json()) as { total?: number };
      return Number(payload.total ?? 0);
    } catch {
      return totalNotificacoes;
    }
  }, [totalNotificacoes]);

  const buscarAlertaChefia = useCallback(async () => {
    if (perfilAtivo.codigo.toUpperCase() !== "SERVIDOR") {
      return null;
    }

    try {
      const response = await fetch("/api/notificacoes/chefia-contador", {
        cache: "no-store",
      });

      if (!response.ok) {
        return alertaChefiaInicial ?? null;
      }

      const payload = (await response.json()) as {
        total?: number;
        perfilCodigo?: string | null;
        perfilNome?: string | null;
      };
      const total = Number(payload.total ?? 0);

      if (total <= 0 || !payload.perfilCodigo) {
        return null;
      }

      return {
        total,
        perfilCodigo: payload.perfilCodigo,
        perfilNome: payload.perfilNome ?? "Chefia",
      };
    } catch {
      return alertaChefiaInicial ?? null;
    }
  }, [alertaChefiaInicial, perfilAtivo.codigo]);

  useEffect(() => {
    let ativo = true;

    buscarTotalNotificacoes().then((total) => {
      if (ativo) {
        setTotalNotificacoesAtual(total);
      }
    });
    buscarAlertaChefia().then((alerta) => {
      if (ativo) {
        setAlertaChefia(alerta);
      }
    });

    return () => {
      ativo = false;
    };
  }, [pathname, perfilAtivo.codigo, buscarAlertaChefia, buscarTotalNotificacoes]);

  useEffect(() => {
    function atualizarAoFocar() {
      buscarTotalNotificacoes().then(setTotalNotificacoesAtual);
      buscarAlertaChefia().then(setAlertaChefia);
    }

    window.addEventListener("focus", atualizarAoFocar);
    document.addEventListener("visibilitychange", atualizarAoFocar);

    return () => {
      window.removeEventListener("focus", atualizarAoFocar);
      document.removeEventListener("visibilitychange", atualizarAoFocar);
    };
  }, [buscarAlertaChefia, buscarTotalNotificacoes]);

  useEffect(() => {
    if (!seletorPerfilAberto) {
      return;
    }

    function fecharAoClicarFora(event: MouseEvent) {
      if (!seletorPerfilRef.current?.contains(event.target as Node)) {
        setSeletorPerfilAberto(false);
      }
    }

    function fecharComEsc(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSeletorPerfilAberto(false);
      }
    }

    document.addEventListener("mousedown", fecharAoClicarFora);
    document.addEventListener("keydown", fecharComEsc);

    return () => {
      document.removeEventListener("mousedown", fecharAoClicarFora);
      document.removeEventListener("keydown", fecharComEsc);
    };
  }, [seletorPerfilAberto]);

  function selecionarPerfil(codigo: string, destino = "/dashboard") {
    const novoPerfil = perfis.find((perfil) => perfil.codigo === codigo);

    if (novoPerfil) {
      setSeletorPerfilAberto(false);
      startTransition(async () => {
        const response = await fetch("/api/sessao/perfil-ativo", {
          method: "POST",
          headers: {
            "Content-Type": "application/json; charset=utf-8",
          },
          body: JSON.stringify({
            perfilCodigo: novoPerfil.codigo,
          }),
        });

        if (response.ok) {
          const payload = (await response.json()) as {
            perfilAtivo?: PerfilNavegacao;
          };
          onPerfilAtivoChange(payload.perfilAtivo ?? novoPerfil);
          router.push(destino);
          router.refresh();
          buscarTotalNotificacoes().then(setTotalNotificacoesAtual);
          buscarAlertaChefia().then(setAlertaChefia);
        }
      });
    }
  }

  function abrirCaixaChefia() {
    if (!alertaChefia) {
      return;
    }

    selecionarPerfil(alertaChefia.perfilCodigo, "/notificacoes");
  }

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-white/15 secp-institutional-gradient text-white shadow-lg shadow-slate-950/20 backdrop-blur">
      <Suspense fallback={null}>
        <SeasonalHeader />
      </Suspense>
      <div className="grid min-h-[4.5rem] grid-cols-[minmax(0,1fr)_auto] items-stretch ring-1 ring-white/5 2xl:flex">
        <div data-header-brand className="secp-sidebar secp-sidebar-header order-1 flex min-w-0 flex-col justify-center border-r border-border bg-card px-3 py-2 text-card-foreground 2xl:order-none 2xl:w-72 2xl:shrink-0 2xl:px-4">
          <p className="w-full truncate text-left text-[11px] font-black uppercase leading-4 text-secp-blue-800 dark:text-blue-200">
            {instituicaoLabel}
          </p>

          <div className="mt-0.5 flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="secp-brand-menu-button secp-theme-action inline-flex size-10 shrink-0 items-center justify-center rounded-md border p-0 shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
              aria-label="Abrir menu principal"
              aria-controls="secp-sidebar-mobile"
              aria-expanded={drawerAberto}
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleSidebar}
              className="secp-brand-menu-button secp-theme-action hidden size-10 shrink-0 items-center justify-center rounded-md border p-0 shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:inline-flex"
              aria-label={
                sidebarRecolhida ? "Exibir menu lateral" : "Ocultar menu lateral"
              }
              aria-controls="secp-sidebar-desktop"
              aria-expanded={!sidebarRecolhida}
              title={
                sidebarRecolhida ? "Exibir menu lateral" : "Ocultar menu lateral"
              }
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>

            <SecpLogo
              variant="mark"
              className="size-11 shrink-0 rounded-md bg-white p-1 shadow-sm ring-1 ring-secp-blue-900/10"
            />

            <div className="min-w-0">
              <p className="truncate text-xl font-black leading-6 tracking-normal text-foreground">
                SECP
              </p>
              <span className="mt-1 inline-flex max-w-full rounded bg-secp-blue-900/10 px-2 py-0.5 text-[11px] font-semibold text-secp-blue-900 dark:bg-white/10 dark:text-blue-200">
                <span className="truncate">{perfilAtivo.nome}</span>
              </span>
            </div>
          </div>

          <Link href="/dashboard" className="sr-only">
            Ir para a dashboard
          </Link>
        </div>

        <div className="contents 2xl:flex 2xl:min-w-0 2xl:flex-1 2xl:items-center 2xl:justify-end 2xl:gap-2 2xl:px-6 2xl:py-2">
          <Suspense fallback={null}><NewYearCountdown compact /></Suspense>
          {unidadeAtual && (
            <div className="mr-auto hidden min-w-0 items-center gap-2 rounded-md border border-white/15 bg-white/10 px-3 py-2 text-sm shadow-sm backdrop-blur 2xl:flex">
              <Building2
                className="size-4 shrink-0 text-white/85"
                aria-hidden="true"
              />
              <span className="max-w-72 truncate text-white/90">
                {unidadeAtual}
              </span>
            </div>
          )}

          <div className="hidden shrink-0 items-center gap-3 2xl:flex">
            {perfilAtivo.codigo.toUpperCase() === "SERVIDOR" && alertaChefia ? (
              <button
                type="button"
                onClick={abrirCaixaChefia}
                disabled={perfilPendente}
                className="secp-theme-action relative inline-flex size-12 shrink-0 animate-pulse items-center justify-center rounded-md border shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-70"
                aria-label={`${alertaChefia.total} pendência(s) no perfil ${alertaChefia.perfilNome}`}
                title={`${alertaChefia.total} pendência(s) no perfil ${alertaChefia.perfilNome}`}
              >
                <Gavel className="size-5" aria-hidden="true" />
                <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-[var(--secp-theme-accent)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--secp-theme-accent-contrast)] ring-2 ring-white/90">
                  {alertaChefia.total > 99 ? "99+" : alertaChefia.total}
                </span>
              </button>
            ) : null}
          </div>

          <div
            ref={seletorPerfilRef}
            className="relative order-3 col-span-2 mx-3 mb-2 min-w-0 2xl:order-none 2xl:mx-0 2xl:mb-0 2xl:min-w-56"
            data-tour="perfil-ativo"
          >
            <button
              type="button"
              onClick={() => setSeletorPerfilAberto((aberto) => !aberto)}
              disabled={perfilPendente}
              className="flex h-11 w-full items-center gap-2 rounded-md border border-white/15 bg-white/10 px-3 text-left shadow-sm backdrop-blur transition hover:border-white/35 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-70"
              aria-label="Selecionar perfil ativo"
              aria-haspopup="listbox"
              aria-expanded={seletorPerfilAberto}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-white text-secp-blue-900 shadow-sm ring-1 ring-white/40">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold uppercase leading-none text-white/65">
                  Perfil ativo
                </span>
                <span className="mt-1 block truncate text-xs font-semibold text-white">
                  {perfilAtivo.nome}
                </span>
              </span>
              <ChevronDown
                className={`size-4 shrink-0 text-white/80 transition ${
                  seletorPerfilAberto ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {seletorPerfilAberto && (
              <div
                className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--card-foreground)] shadow-2xl shadow-slate-950/25 ring-1 ring-white/70 2xl:left-auto 2xl:w-80"
                role="listbox"
                aria-label="Perfis disponiveis"
              >
                <div className="border-b border-[var(--border)] bg-gradient-to-r from-secp-blue-900 via-secp-blue-800 to-secp-blue-700 px-4 py-3 text-white">
                  <p className="text-xs font-semibold uppercase text-white/70">
                    Alternar perfil
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold">
                    {nomeUsuario}
                  </p>
                </div>

                <div className="max-h-[min(20rem,50dvh)] overflow-y-auto p-2">
                  {perfis.map((perfil) => {
                    const ativo = perfil.codigo === perfilAtivo.codigo;
                    const detalhePerfil = perfil.descricao;

                    return (
                      <button
                        key={perfil.codigo}
                        type="button"
                        onClick={() => selecionarPerfil(perfil.codigo)}
                        disabled={perfilPendente || ativo}
                        className={`group flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--secp-theme-accent)] ${
                          ativo
                            ? "bg-[var(--secp-theme-soft)] text-[var(--secp-theme-strong)]"
                            : "text-foreground hover:bg-muted"
                        } disabled:cursor-default`}
                        role="option"
                        aria-selected={ativo}
                      >
                        <span
                          className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border ${
                            ativo
                              ? "border-[var(--secp-theme-border)] bg-white text-[var(--secp-theme-strong)]"
                              : "border-[var(--border)] bg-background text-muted-foreground group-hover:text-[var(--secp-theme-strong)]"
                          }`}
                        >
                          {ativo ? (
                            <Check className="size-4" aria-hidden="true" />
                          ) : (
                            <ShieldCheck
                              className="size-4"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {perfil.nome}
                          </span>
                          {detalhePerfil && (
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                              {detalhePerfil}
                            </span>
                          )}
                        </span>
                        {ativo && (
                          <span className="mt-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--secp-theme-strong)] ring-1 ring-[var(--secp-theme-border)]">
                            Atual
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {onStartTour && perfilAtivo.codigo.toUpperCase() === "SERVIDOR" && (
            <button
              type="button"
              onClick={onStartTour}
              className="hidden size-10 items-center justify-center rounded-md border border-white/20 bg-white/10 shadow-sm backdrop-blur transition hover:border-white/35 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white 2xl:inline-flex"
              aria-label="Iniciar tour explicativo do SECP"
              title="Tour explicativo"
              data-tour="tour-secp"
            >
              <WandSparkles className="size-5" aria-hidden="true" />
            </button>
          )}

          <div data-header-accessibility className="order-4 col-span-2 flex min-w-0 justify-center border-t border-white/15 px-3 py-2 2xl:order-none 2xl:border-0 2xl:p-0">
          <AccessibilityToolbar
            preferenciasIniciais={preferenciasAcessibilidade}
          />
          </div>

          <div data-header-account className="order-2 flex shrink-0 items-center justify-end gap-2 px-2 py-2 2xl:order-none 2xl:p-0">
          <Link
            href="/notificacoes"
            className="relative hidden size-10 items-center justify-center rounded-md border border-white/20 bg-white/10 shadow-sm backdrop-blur transition hover:border-white/35 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:inline-flex"
            aria-label={`Ver notificações${totalNotificacoesAtual > 0 ? `: ${totalNotificacoesAtual} não lida(s)` : ""}`}
          >
            <Bell className="size-5" aria-hidden="true" />
            {totalNotificacoesAtual > 0 && (
              <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-secp-danger px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {totalNotificacoesAtual > 99 ? "99+" : totalNotificacoesAtual}
              </span>
            )}
          </Link>

          <PerfilPessoalDrawer
            nome={nomeUsuario}
            matricula={matricula}
            funcaoOuCargo={funcaoOuCargo || perfilAtivo.nome}
            fotoUrl={fotoUrl}
          />

          <form action={onLogout}>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 text-sm font-semibold shadow-sm backdrop-blur transition hover:border-white/35 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              aria-label="Sair do sistema"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </form>
          </div>
        </div>
      </div>
    </header>
  );
}
