import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import {
  ACOES_AUDITORIA,
  dentroDoPeriodo,
  getAuditoria,
  PERIODOS,
  rotuloAcao,
  type PeriodoRelatorio,
  type RegistroAuditoria,
} from "@/lib/gestao";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const POR_PAGINA = 25;

export const Route = createFileRoute("/atividades")({
  head: () => ({
    meta: [
      { title: "Log de Atividades — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Auditoria completa das ações realizadas nos pedidos do Grupo Sun7: usuário, data, ação e pedido afetado.",
      },
      { property: "og:title", content: "Log de Atividades — Central de Produção Sun7" },
      {
        property: "og:description",
        content: "Histórico auditável das ações do sistema do Grupo Sun7.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Atividades,
});

function Atividades() {
  const user = useRequireAuth(["proprietario", "gerente"]);
  const [logs, setLogs] = useState<RegistroAuditoria[]>([]);
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("mes");
  const [usuario, setUsuario] = useState("todos");
  const [acao, setAcao] = useState("todas");
  const [pagina, setPagina] = useState(0);

  useEffect(() => {
    getAuditoria(200)
      .then(setLogs)
      .catch(() => toast.error("Não foi possível carregar o log"));
  }, []);

  const usuarios = useMemo(
    () => [...new Set(logs.map((l) => l.usuarioNome).filter(Boolean))].sort(),
    [logs],
  );

  const filtrados = useMemo(() => {
    setPagina(0);
    return logs.filter(
      (l) =>
        dentroDoPeriodo(l.createdAt, periodo) &&
        (usuario === "todos" || l.usuarioNome === usuario) &&
        (acao === "todas" || l.acao === acao),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, periodo, usuario, acao]);

  const totalPaginas = Math.max(Math.ceil(filtrados.length / POR_PAGINA), 1);
  const visiveis = filtrados.slice(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA);

  if (!user) return null;

  return (
    <AppShell>
      <div className="p-4 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: "#1a365d" }}>
            Log de Atividades
          </h1>
          <p className="text-muted-foreground">Últimos 200 registros de ações no sistema.</p>
        </div>

        <div className="flex flex-wrap gap-3 items-end">
          <div className="w-44">
            <Label className="text-xs">Período</Label>
            <Select value={periodo} onValueChange={(v) => setPeriodo(v as PeriodoRelatorio)}>
              <SelectTrigger className="min-h-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODOS.map((p) => (
                  <SelectItem key={p.key} value={p.key}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-52">
            <Label className="text-xs">Usuário</Label>
            <Select value={usuario} onValueChange={setUsuario}>
              <SelectTrigger className="min-h-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {usuarios.map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-56">
            <Label className="text-xs">Tipo de ação</Label>
            <Select value={acao} onValueChange={setAcao}>
              <SelectTrigger className="min-h-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas</SelectItem>
                {ACOES_AUDITORIA.map((a) => (
                  <SelectItem key={a.key} value={a.key}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Card className="p-4 overflow-x-auto">
          {visiveis.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum registro para os filtros atuais.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Data/hora</th>
                  <th>Usuário</th>
                  <th>Ação</th>
                  <th>Pedido</th>
                  <th>Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((l) => (
                  <tr key={l.id} className="border-t align-top">
                    <td className="py-2 whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString("pt-BR")}
                    </td>
                    <td>{l.usuarioNome || "—"}</td>
                    <td>{rotuloAcao(l.acao)}</td>
                    <td className="font-medium">{l.pedidoCodigo ?? "—"}</td>
                    <td className="text-muted-foreground">
                      {(l.detalhes ?? "").replace(/\[etapa:[^\]]+\]/g, "").trim() || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            className="min-h-12"
            disabled={pagina === 0}
            onClick={() => setPagina((p) => Math.max(p - 1, 0))}
          >
            Anterior
          </Button>
          <span className="text-sm text-muted-foreground">
            Página {pagina + 1} de {totalPaginas}
          </span>
          <Button
            variant="outline"
            className="min-h-12"
            disabled={pagina + 1 >= totalPaginas}
            onClick={() => setPagina((p) => Math.min(p + 1, totalPaginas - 1))}
          >
            Próxima
          </Button>
        </div>
      </div>
    </AppShell>
  );
}