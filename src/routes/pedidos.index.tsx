import { useRealtime } from "@/hooks/use-realtime";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getPedidos, getClienteById, expirarOrcamentos } from "@/lib/storage";
import type { Pedido, PedidoStatus } from "@/lib/types";
import { STATUS_CLASS, STATUS_LABEL, diasParaExpirar, expiraEmBreve } from "@/lib/orcamento";
import { formatMoeda } from "@/lib/masks";
import {
  PRIORIDADE_BADGE,
  PRIORIDADE_BORDA,
  PRIORIDADE_LABEL,
  PRIORIDADES,
  PAGAMENTO_BADGE,
  PAGAMENTO_LABEL,
  badgePersonalizacao,
  labelPersonalizacao,
  gradeTexto,
  ordenarPorPrioridade,
  entregaAtrasada,
  entregaProxima,
  temDesconto,
  valorFinalPedido,
} from "@/lib/regras";
import type { Prioridade } from "@/lib/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PlusCircle, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pedidos/")({
  head: () => ({
    meta: [
      { title: "Meus Pedidos — Central de Produção Sun7" },
      {
        name: "description",
        content: "Acompanhe orçamentos, aprovações e pedidos em produção do Grupo Sun7.",
      },
      { property: "og:title", content: "Meus Pedidos — Central de Produção Sun7" },
      { property: "og:description", content: "Orçamentos e pedidos por status no Grupo Sun7." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MeusPedidos,
});

const FILTROS: { key: PedidoStatus | "todos"; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "orcamento", label: "Orçamento" },
  { key: "orcamento_enviado", label: "Enviado" },
  { key: "entregue", label: "Aprovado" },
  { key: "orcamento_reprovado", label: "Reprovado" },
  { key: "orcamento_expirado", label: "Expirados" },
  { key: "em_producao", label: "Em Produção" },
  { key: "concluido", label: "Concluídos" },
  { key: "arquivado", label: "Arquivados" },
];

function MeusPedidos() {
  const user = useRequireAuth(["proprietario", "vendedor", "gerente"]);
  const navigate = useNavigate();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [filtro, setFiltro] = useState<PedidoStatus | "todos">("todos");
  const [prioridade, setPrioridade] = useState<Prioridade | "todas">("todas");

  const carregar = useCallback(() => {
    getPedidos()
      .then((lista) => expirarOrcamentos(lista).catch(() => lista))
      .then(setPedidos)
      .catch(() => setPedidos([]));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useRealtime(["orders"], carregar);

  const meus = useMemo(() => {
    if (!user) return [];
    const base =
      user.role === "vendedor" ? pedidos.filter((p) => p.vendedorId === user.id) : pedidos;
    return ordenarPorPrioridade([...base].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
  }, [pedidos, user]);

  const lista = meus
    .filter((p) => (filtro === "todos" ? p.status !== "arquivado" : p.status === filtro))
    .filter((p) => prioridade === "todas" || (p.prioridade ?? "normal") === prioridade);

  if (!user) return null;

  return (
    <AppShell>
      <div className="p-4 sm:p-8 max-w-5xl">
        <h1 className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
          Meus Pedidos
        </h1>
        <p className="text-muted-foreground mb-4">{meus.length} pedido(s)</p>

        <div className="flex gap-2 overflow-x-auto pb-2 mb-4 -mx-1 px-1">
          {FILTROS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFiltro(f.key)}
              className={cn(
                "shrink-0 rounded-full border px-4 min-h-11 sm:min-h-9 text-sm",
                filtro === f.key
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="mb-4 max-w-xs">
          <label className="text-xs text-muted-foreground">Prioridade</label>
          <Select
            value={prioridade}
            onValueChange={(v) => setPrioridade(v as Prioridade | "todas")}
          >
            <SelectTrigger className="min-h-12 sm:min-h-10 mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas</SelectItem>
              {PRIORIDADES.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Link to="/pedidos/novo" className="block mb-4 sm:inline-block">
          <Button
            className="w-full sm:w-auto min-h-12 sm:min-h-10"
            style={{ backgroundColor: "#e85d2f" }}
          >
            <PlusCircle className="w-4 h-4 mr-1" /> Novo Pedido
          </Button>
        </Link>

        {lista.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground text-sm">
            Nenhum pedido neste filtro.
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {lista.map((p) => (
              <Link key={p.id} to="/pedidos/$id" params={{ id: p.id }}>
                <Card
                  className={cn(
                    "p-4 hover:ring-1 hover:ring-primary/40",
                    PRIORIDADE_BORDA[p.prioridade ?? "normal"],
                    p.status === "orcamento_expirado" && "bg-slate-100 text-slate-500 opacity-90",
                  )}
                >
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-muted-foreground">{p.codigo}</p>
                      <p className="font-semibold truncate">
                        {getClienteById(p.clienteId)?.nome ?? p.nome ?? "Cliente"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-[11px] font-semibold px-2 py-1 rounded-full",
                        STATUS_CLASS[p.status],
                      )}
                    >
                      {STATUS_LABEL[p.status]}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {p.tipoMalha} · {p.cor} · {p.quantidade}un
                  </p>
                  {gradeTexto(p.grade) && (
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Grade: {gradeTexto(p.grade)}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    {(p.prioridade ?? "normal") !== "normal" && (
                      <span
                        className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-full",
                          PRIORIDADE_BADGE[p.prioridade],
                        )}
                      >
                        {PRIORIDADE_LABEL[p.prioridade]}
                      </span>
                    )}
                    <span
                      className={cn(
                        "text-[10px] font-semibold px-2 py-0.5 rounded-full",
                        PAGAMENTO_BADGE[p.statusPagamento ?? "pendente"],
                      )}
                    >
                      {PAGAMENTO_LABEL[p.statusPagamento ?? "pendente"]}
                    </span>
                    {(p.personalizacoes ?? []).map((t) => (
                      <span
                        key={t}
                        className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-full",
                          badgePersonalizacao(t),
                        )}
                      >
                        {labelPersonalizacao(t)}
                      </span>
                    ))}
                    {p.retrabalhoAtivo && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                        RETRABALHO
                      </span>
                    )}
                    {entregaAtrasada(p) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                        ATRASADO
                      </span>
                    )}
                    {entregaProxima(p) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-yellow-400 text-yellow-950">
                        ENTREGA PRÓXIMA
                      </span>
                    )}
                    {temDesconto(p) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-600 text-white">
                        COM DESCONTO
                      </span>
                    )}
                  </div>
                  {expiraEmBreve(p) && (
                    <span className="inline-block mt-2 text-[11px] font-semibold px-2 py-1 rounded-full bg-yellow-100 text-yellow-800">
                      Expira em breve ({diasParaExpirar(p)}d)
                    </span>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p className="font-bold" style={{ color: "#e85d2f" }}>
                      {formatMoeda(valorFinalPedido(p))}
                      {temDesconto(p) && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground line-through">
                          {formatMoeda(p.valorTotal ?? 0)}
                        </span>
                      )}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 sm:min-h-9"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        navigate({ to: "/pedidos/novo", search: { duplicar: p.id } });
                      }}
                    >
                      <Copy className="w-4 h-4 mr-1" /> Duplicar
                    </Button>
                  </div>
                  {p.descontoAprovacao === "pendente" && (
                    <p className="mt-1 text-[11px] font-semibold text-amber-700">
                      Aguardando aprovação do proprietário
                    </p>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
