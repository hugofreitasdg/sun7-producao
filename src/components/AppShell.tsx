import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  PlusCircle,
  KanbanSquare,
  LogOut,
  Factory,
  ListChecks,
  Users,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  BarChart3,
  Boxes,
  ScrollText,
  Images,
  ShoppingCart,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useEffect, useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
}

const NAV: NavItem[] = [
  {
    to: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["proprietario"],
  },
  {
    to: "/pedidos/novo",
    label: "Novo Pedido",
    icon: PlusCircle,
    roles: ["proprietario", "vendedor"],
  },
  {
    to: "/pedidos",
    label: "Meus Pedidos",
    icon: Package,
    roles: ["proprietario", "gerente", "vendedor"],
  },
  {
    to: "/clientes",
    label: "Clientes",
    icon: Users,
    roles: ["proprietario", "gerente", "vendedor"],
  },
  { to: "/kanban", label: "Painel Kanban", icon: KanbanSquare, roles: ["proprietario", "gerente"] },
  {
    to: "/tarefas",
    label: "Minhas Tarefas",
    icon: ListChecks,
    roles: ["proprietario", "impressor", "costureira", "acabamento"],
  },
  {
    to: "/comissoes",
    label: "Comissões",
    icon: Percent,
    roles: ["proprietario", "vendedor"],
  },
  {
    to: "/relatorios",
    label: "Relatórios",
    icon: BarChart3,
    roles: ["proprietario", "gerente"],
  },
  { to: "/estoque", label: "Estoque", icon: Boxes, roles: ["proprietario", "gerente"] },
  { to: "/insumos", label: "Insumos", icon: ShoppingCart, roles: ["proprietario", "gerente"] },
  {
    to: "/galeria",
    label: "Galeria de Artes",
    icon: Images,
    roles: ["proprietario", "gerente", "impressor"],
  },
  {
    to: "/atividades",
    label: "Log de Atividades",
    icon: ScrollText,
    roles: ["proprietario", "gerente"],
  },
];

/** Rótulos específicos por perfil (ex.: acabamento vê "Acabamento e Expedição"). */
const ROTULOS: Partial<Record<Role, Record<string, string>>> = {
  acabamento: { "/tarefas": "Acabamento e Expedição" },
  vendedor: { "/comissoes": "Minhas Comissões" },
};

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [aberto, setAberto] = useState(false);
  const [recolhido, setRecolhido] = useState(false);

  // Detecta o dispositivo: em tablets (<1280px) o menu lateral inicia recolhido,
  // em desktop permanece fixo e expandido.
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1280px)");
    const aplicar = () => setRecolhido(!mql.matches);
    aplicar();
    mql.addEventListener("change", aplicar);
    return () => mql.removeEventListener("change", aplicar);
  }, []);

  if (!user) return null;

  const items = NAV.filter((n) => n.roles.includes(user.role));
  const rotulo = (to: string, label: string) => ROTULOS[user.role]?.[to] ?? label;

  const Menu2 = ({ mini = false }: { mini?: boolean }) => (
    <div
      className={cn(
        "h-full bg-sidebar text-sidebar-foreground flex flex-col transition-all",
        mini ? "w-16" : "w-64",
      )}
    >
      <div
        className={cn(
          "border-b border-sidebar-border flex items-center gap-2",
          mini ? "p-3 justify-center" : "p-6",
        )}
      >
        <div className="w-9 h-9 shrink-0 rounded-md bg-sidebar-primary flex items-center justify-center">
          <Factory className="w-5 h-5 text-sidebar-primary-foreground" />
        </div>
        {!mini && (
          <div className="min-w-0">
            <h1 className="font-bold text-sm leading-tight truncate">Grupo Sun7</h1>
            <p className="text-xs opacity-70 leading-tight truncate">Central de Produção</p>
          </div>
        )}
      </div>
      <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
        {items.map((it) => {
          const active = pathname === it.to;
          const label = rotulo(it.to, it.label);
          return (
            <Link
              key={it.to}
              to={it.to}
              onClick={() => setAberto(false)}
              title={label}
              className={cn(
                "flex items-center gap-3 rounded-md text-sm transition-colors min-h-12",
                mini ? "justify-center px-0 w-12" : "px-3",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium"
                  : "hover:bg-sidebar-accent",
              )}
            >
              <it.icon className="w-5 h-5 shrink-0" />
              {!mini && <span className="truncate">{label}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="p-2 border-t border-sidebar-border">
        {!mini && (
          <div className="px-3 py-2 mb-2">
            <p className="text-sm font-medium truncate">{user.nome}</p>
            <p className="text-xs opacity-70 capitalize">{user.role}</p>
          </div>
        )}
        <button
          onClick={() => {
            setAberto(false);
            logout();
            navigate({ to: "/" });
          }}
          title="Sair"
          className={cn(
            "flex items-center gap-3 rounded-md min-h-12 text-sm hover:bg-sidebar-accent transition-colors",
            mini ? "w-12 justify-center" : "w-full px-3",
          )}
        >
          <LogOut className="w-5 h-5 shrink-0" /> {!mini && "Sair"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex w-full bg-background">
      <aside className={cn("hidden md:block shrink-0", recolhido ? "w-16" : "w-64")}>
        <div className="sticky top-0 h-screen">
          <Menu2 mini={recolhido} />
        </div>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b bg-background px-3 py-2">
          <Sheet open={aberto} onOpenChange={setAberto}>
            <SheetTrigger asChild>
              <button
                aria-label="Abrir menu"
                className="md:hidden h-12 w-12 inline-flex items-center justify-center rounded-md border"
              >
                <Menu className="w-5 h-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-64">
              <SheetTitle className="sr-only">Menu de navegação</SheetTitle>
              <Menu2 />
            </SheetContent>
          </Sheet>
          <button
            onClick={() => setRecolhido((v) => !v)}
            aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
            className="hidden md:inline-flex h-12 w-12 items-center justify-center rounded-md border"
          >
            {recolhido ? (
              <PanelLeftOpen className="w-5 h-5" />
            ) : (
              <PanelLeftClose className="w-5 h-5" />
            )}
          </button>
          <span className="font-bold text-sm truncate" style={{ color: "#1a365d" }}>
            Central de Produção Sun7
          </span>
          <button
            onClick={() => {
              logout();
              navigate({ to: "/" });
            }}
            aria-label="Sair"
            title="Sair"
            className="md:hidden ml-auto h-12 w-12 inline-flex items-center justify-center rounded-md border"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </header>
        <main className="flex-1 overflow-auto min-w-0">{children}</main>
      </div>
    </div>
  );
}
