import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAdminUser, useAuth } from "../lib/auth";
import { COLLECTIONS, COLLECTION_GROUPS, type CollectionGroup } from "../lib/schemas";
import { useCollection } from "../lib/store";
import { initials } from "./ui";
import { Icon, type IconName } from "./Icon";

interface NavEntry {
  to: string;
  label: string;
  icon: IconName;
  /** Contador do que exige ação. */
  badge?: number;
}

const MOBILE_QUERY = "(max-width: 900px)";
const COLLAPSE_KEY = "taxi-viana-admin:menu-recolhido";
const OPEN_GROUPS_KEY = "taxi-viana-admin:menu-grupos";

/** Verdadeiro em ecrãs onde a barra lateral se comporta como gaveta sobreposta. */
function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignorado: a preferência de menu é conveniência, não um requisito.
  }
}

/**
 * ESTRUTURA DO PAINEL
 * ===================
 *
 * A barra lateral tem dois comportamentos, escolhidos pela largura do ecrã:
 *
 *   - Em ecrã largo, o botão RECOLHE a barra para uma faixa só de ícones. O
 *     conteúdo ganha o espaço libertado. É o comportamento que se espera de um
 *     menu lateral — encolher, não crescer por cima do que se está a ler.
 *
 *   - Em ecrã estreito, não há espaço para as duas colunas: a barra vira gaveta
 *     sobreposta, com fundo escurecido, e fecha ao navegar ou ao clicar fora.
 *
 * Os grupos de coleções são secções recolhíveis. Com 19 coleções, uma lista
 * plana obrigava a rolar a barra inteira para chegar ao fim — abre-se apenas o
 * grupo onde se está a trabalhar.
 */
export function Layout() {
  const admin = useAdminUser();
  const { logout } = useAuth();
  const location = useLocation();
  const isMobile = useIsMobile();

  const [collapsed, setCollapsed] = useState(() => readStored(COLLAPSE_KEY, false));
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Contadores do que exige ação, para o gestor não ter de abrir cada ecrã à
  // procura de trabalho pendente. Vêm do store partilhado, por isso são os
  // mesmos números que os ecrãs mostram — sem segunda subscrição.
  const { rows: users } = useCollection("users");
  const { rows: emergencies } = useCollection("emergencies");
  const { rows: ocorrencias } = useCollection("ocorrencias");

  const pendentes = users.filter((u) => u.status === "pendente_aprovacao").length;
  const sosAtivos = emergencies.filter((e) => !["resolvido", "falso_alarme"].includes(String(e.status))).length;
  const ocorrenciasAbertas = ocorrencias.filter((o) => o.status !== "resolvido").length;

  const activeGroup = useMemo<CollectionGroup | null>(() => {
    const match = location.pathname.match(/^\/dados\/(.+)$/);
    if (!match) return null;
    return COLLECTIONS.find((c) => c.slug === match[1])?.group ?? null;
  }, [location.pathname]);

  const [openGroups, setOpenGroups] = useState<CollectionGroup[]>(() =>
    readStored<CollectionGroup[]>(OPEN_GROUPS_KEY, ["Operação"])
  );

  // O grupo da página atual abre-se sozinho: chegar por um link direto não pode
  // deixar o item ativo escondido dentro de uma secção fechada.
  useEffect(() => {
    if (activeGroup && !openGroups.includes(activeGroup)) {
      setOpenGroups((prev) => [...prev, activeGroup]);
    }
  }, [activeGroup]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => writeStored(OPEN_GROUPS_KEY, openGroups), [openGroups]);
  useEffect(() => writeStored(COLLAPSE_KEY, collapsed), [collapsed]);

  // Fecha a gaveta ao navegar; em ecrã largo não há gaveta para fechar.
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  const toggleMenu = useCallback(() => {
    if (isMobile) setDrawerOpen((v) => !v);
    else setCollapsed((v) => !v);
  }, [isMobile]);

  const toggleGroup = (group: CollectionGroup) =>
    setOpenGroups((prev) => (prev.includes(group) ? prev.filter((g) => g !== group) : [...prev, group]));

  const principais: NavEntry[] = [
    { to: "/", label: "Painel", icon: "dashboard" },
    { to: "/utilizadores", label: "Utilizadores", icon: "users" },
    { to: "/aprovacoes", label: "Aprovações", icon: "check-circle", badge: pendentes },
    { to: "/tempo-real", label: "Tempo real", icon: "live" },
    { to: "/relatorios", label: "Relatórios", icon: "chart" },
  ];

  const badgeFor = (slug: string) =>
    slug === "emergencias" ? sosAtivos : slug === "ocorrencias" ? ocorrenciasAbertas : undefined;

  /** Em faixa de ícones os rótulos desaparecem; o `title` mantém-nos acessíveis. */
  const rail = collapsed && !isMobile;

  const shellClass = ["shell", rail ? "rail" : "", isMobile ? "mobile" : ""].filter(Boolean).join(" ");

  return (
    <div className={shellClass}>
      {isMobile && drawerOpen && <div className="scrim" onClick={() => setDrawerOpen(false)} />}

      <aside className={`sidebar ${isMobile && drawerOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <img src="./mark-taxiviana.png" alt="" className="brand-mark" />
          {!rail && (
            <div className="brand-text">
              <strong>Taxi Viana</strong>
              <span>Administração</span>
            </div>
          )}
        </div>

        <nav>
          {principais.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              title={rail ? item.label : undefined}
              className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
            >
              <Icon name={item.icon} size={18} />
              {!rail && <span className="nav-label">{item.label}</span>}
              {!!item.badge && <span className="count">{item.badge}</span>}
            </NavLink>
          ))}

          {COLLECTION_GROUPS.map((group) => {
            const items = COLLECTIONS.filter((c) => c.group === group.name);
            if (!items.length) return null;

            const isOpen = openGroups.includes(group.name) || rail;
            const groupBadge = items.reduce((sum, c) => sum + (badgeFor(c.slug) ?? 0), 0);

            return (
              <div className="nav-group" key={group.name}>
                {!rail && (
                  <button
                    className={`nav-group-head ${isOpen ? "open" : ""}`}
                    onClick={() => toggleGroup(group.name)}
                    aria-expanded={isOpen}
                  >
                    <Icon name={group.icon} size={15} />
                    <span className="nav-label">{group.name}</span>
                    {!isOpen && !!groupBadge && <span className="count">{groupBadge}</span>}
                    <Icon name="chevron-down" size={15} className="chev" />
                  </button>
                )}

                {isOpen && (
                  <div className="nav-group-items">
                    {items.map((c) => {
                      const badge = badgeFor(c.slug);
                      return (
                        <NavLink
                          key={c.slug}
                          to={`/dados/${c.slug}`}
                          title={rail ? c.title : undefined}
                          className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                        >
                          <Icon name={c.icon} size={18} />
                          {!rail && <span className="nav-label">{c.title}</span>}
                          {!!badge && <span className="count">{badge}</span>}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {!rail && (
          <div className="sidebar-footer">
            Projeto Firebase
            <br />
            <strong>taxi-viana-v3-novo</strong>
          </div>
        )}
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            className="btn ghost icon-only"
            onClick={toggleMenu}
            aria-label={rail ? "Expandir menu" : "Recolher menu"}
            title={rail ? "Expandir menu" : "Recolher menu"}
          >
            <Icon name={isMobile ? "menu" : rail ? "chevron-right" : "chevron-left"} size={20} />
          </button>

          <div className="spacer" />

          <div className="user-chip">
            <div className="user-meta">
              <div className="user-name">{admin.nome}</div>
              <div className="small muted">{admin.email}</div>
            </div>
            <div className="avatar">{initials(admin.nome)}</div>
            <button className="btn secondary sm" onClick={() => logout()} title="Terminar sessão">
              <Icon name="logout" size={15} />
              <span className="hide-sm">Sair</span>
            </button>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
