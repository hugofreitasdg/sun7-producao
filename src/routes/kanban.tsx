import { useRealtime } from "@/hooks/use-realtime";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getPedidos, getClienteById, contarNotas } from "@/lib/storage";
import type { KanbanStatus, Pedido } from "@/lib/types";
import { Gem, AlertTriangle, User, StickyNote, MessageSquare } from "lucide-react";
import { ehOrcamento } from "@/lib/orcamento";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatMoeda } from "@/lib/masks";
import {
  PRIORIDADE_BADGE,
  PRIORIDADE_BORDA,
  PRIORIDADE_LABEL,
  badgePersonalizacao,
  gradeTexto,
  MODELO_BADGE,
  modelosDoPedido,
  labelPersonalizacao,
  ordenarPorPrioridade,
  pedrariasAtrasadas,
  entregaAtrasada,
  entregaProxima,
  temDesconto,
  valorFinalPedido,
  podeVerFinanceiro,
} from "@/lib/regras";
import { PagamentoBadge } from "@/components/ControlePagamento";
import { RetrabalhoBadge } from "@/components/RetrabalhoDialog";
import { AtribuirCostureiras } from "@/components/AtribuirCostureiras";

export const Route = createFileRoute("/kanban")({
  head: () => ({ meta: [{ title: "Painel Kanban — Sun7" }] }),
  component: KanbanPage,
});

const COLUNAS: { key: KanbanStatus; label: string }[] = [
  { key: "criado", label: "Pedido Criado" },
  { key: "aprovacao_arte", label: "Aprovação de Arte" },
  { key: "compra_insumos", label: "Compra de Insumos" },
  { key: "corte", label: "Corte" },
  { key: "faccao", label: "Facção" },
  { key: "personalizacao", label: "Personalização" },
  { key: "prensa_termica", label: "Prensa Térmica (DTF)" },
  { key: "acabamento", label: "Acabamento" },
  { key: "pronto", label: "Pronto" },
  { key: "entregue", label: "Entregue" },
];

function horasAteEntrega(dateStr: string): number {
  const target = new Date(dateStr + "T23:59:59").getTime();
  return (target - Date.now()) / 36e5;
}

function KanbanPage() {
  const user = useRequireAuth(["proprietario", "gerente"]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [notas, setNotas] = useState<Map<string, number>>(new Map());

  const carregar = () => {
    getPedidos()
      .then((lista) =>
        setPedidos(lista.filter((p) => !ehOrcamento(p.status) && p.status !== "arquivado")),
      )
      .catch(() => setPedidos([]));
    contarNotas()
      .then(setNotas)
      .catch(() => setNotas(new Map()));
  };

  useEffect(() => {
    carregar();
  }, []);

  useRealtime(["orders", "order_notes", "order_assignments"], carregar);

  const [etapaMobile, setEtapaMobile] = useState<KanbanStatus>("criado");

  if (!user) return null;

  const daEtapa = (k: KanbanStatus) => ordenarPorPrioridade(pedidos.filter((p) => p.kanban === k));

  return (
    <AppShell>
      <div className="p-4 sm:p-6">
        <h1 className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
          Painel de Produção
        </h1>
        <p className="text-muted-foreground mb-6">
          Kanban de acompanhamento — {pedidos.length} pedido(s)
        </p>

        {/* Mobile: lista vertical com filtro por etapa */}
        <div className="md:hidden">
          <label className="text-xs text-muted-foreground">Mostrar etapa</label>
          <Select value={etapaMobile} onValueChange={(v) => setEtapaMobile(v as KanbanStatus)}>
            <SelectTrigger className="min-h-12 mt-1 mb-4">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COLUNAS.map((c) => (
                <SelectItem key={c.key} value={c.key}>
                  {c.label} ({pedidos.filter((p) => p.kanban === c.key).length})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="space-y-3">
            {daEtapa(etapaMobile).length === 0 && (
              <div className="text-sm text-muted-foreground text-center py-8">
                Nenhum pedido nesta etapa.
              </div>
            )}
            {daEtapa(etapaMobile).map((p) => (
              <div key={p.id} className="space-y-2">
                <KanbanCard
                  p={p}
                  notas={notas.get(p.id) ?? 0}
                  verValores={podeVerFinanceiro(user.role)}
                  compacto
                />
                {etapaMobile === "faccao" && !p.costureiraId && (
                  <AtribuirCostureiras pedido={p} usuario={user} onAtribuido={carregar} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Tablet/Desktop: colunas */}
        <div className="hidden md:flex gap-4 overflow-x-auto pb-4 snap-x">
          {COLUNAS.map((col) => {
            const cards = daEtapa(col.key);
            return (
              <div
                key={col.key}
                className="snap-start shrink-0 bg-muted/50 rounded-lg p-3 w-[calc(50%-0.5rem)] min-w-[240px] xl:w-[280px] xl:min-w-[280px]"
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <h3 className="font-semibold text-sm" style={{ color: "#1a365d" }}>
                    {col.label}
                  </h3>
                  <span className="text-xs bg-background rounded-full px-2 py-0.5 border">
                    {cards.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {cards.length === 0 && (
                    <div className="text-xs text-muted-foreground text-center py-6">Vazio</div>
                  )}
                  {cards.map((p) => (
                    <KanbanCard
                      key={p.id}
                      p={p}
                      notas={notas.get(p.id) ?? 0}
                      verValores={podeVerFinanceiro(user.role)}
                    />
                  ))}
                  {col.key === "faccao" &&
                    cards
                      .filter((c) => !c.costureiraId)
                      .map((p) => (
                        <AtribuirCostureiras
                          key={`assign-${p.id}`}
                          pedido={p}
                          usuario={user}
                          onAtribuido={carregar}
                        />
                      ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

function KanbanCard({
  p,
  notas,
  verValores,
  compacto = false,
}: {
  p: Pedido;
  notas: number;
  verValores: boolean;
  compacto?: boolean;
}) {
  const cliente = getClienteById(p.clienteId)?.nome ?? p.nome ?? "Cliente";
  const horas = horasAteEntrega(p.prazoEntrega);
  const urgente = horas < 48;
  const prioridade = p.prioridade ?? "normal";

  return (
    <Link
      to="/pedidos/$id"
      params={{ id: p.id }}
      className={cn(
        "block bg-card rounded-md p-3 shadow-sm border hover:ring-1 hover:ring-primary/40",
        PRIORIDADE_BORDA[prioridade],
      )}
    >
      <div className="flex items-center justify-between mb-2 gap-1">
        <span className="text-xs font-mono font-semibold text-muted-foreground flex items-center gap-1">
          {p.codigo}
          {p.observacoesEnvio && <StickyNote className="w-3 h-3 text-amber-600" />}
          {notas > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-700">
              <MessageSquare className="w-3 h-3" />
              {notas}
            </span>
          )}
        </span>
        <div className="flex flex-wrap gap-1 justify-end">
          {(compacto ? [] : (p.personalizacoes ?? [])).map((t) => (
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
        </div>
      </div>
      <div className="flex flex-wrap gap-1 mb-2">
        {prioridade !== "normal" && (
          <span
            className={cn(
              "text-[10px] font-bold px-2 py-0.5 rounded-full",
              PRIORIDADE_BADGE[prioridade],
            )}
          >
            {PRIORIDADE_LABEL[prioridade]}
          </span>
        )}
        <RetrabalhoBadge p={p} />
        {verValores && <PagamentoBadge p={p} />}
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
        {verValores && temDesconto(p) && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-600 text-white">
            COM DESCONTO
          </span>
        )}
        {pedrariasAtrasadas(p) && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-600 text-white">
            PEDRARIAS ATRASADA
          </span>
        )}
        {modelosDoPedido(p.grade).map((m) => (
          <span
            key={m}
            className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", MODELO_BADGE[m])}
          >
            {m.toUpperCase()}
          </span>
        ))}
      </div>
      <p className="font-semibold text-sm mb-1 truncate">{cliente}</p>
      {!compacto && (
        <p className="text-xs text-muted-foreground mb-2" title={gradeTexto(p.grade) || p.tamanhos}>
          {p.tipoMalha} · {p.cor} ·{" "}
          <span className="font-medium text-foreground">{p.quantidade}un</span>
        </p>
      )}
      {verValores && (
        <div
          className="mb-2 rounded-md px-2 py-1 text-base font-bold text-white"
          style={{ backgroundColor: "#e85d2f" }}
        >
          {formatMoeda(valorFinalPedido(p))}
          <span className="ml-1 text-[10px] font-normal opacity-90">
            ({formatMoeda(p.valorUnitario ?? 0)} un)
          </span>
        </div>
      )}
      {!compacto && (
      <div className="flex items-center gap-2 flex-wrap">
        {(p.personalizacoes ?? []).includes("Pedrarias") && (
          <span className="inline-flex items-center gap-1 text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
            <Gem className="w-3 h-3" />{" "}
            {p.pedrariasRetorno ? "Pedrarias retornaram" : "Pedrarias externas"}
          </span>
        )}
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full",
            urgente ? "bg-red-100 text-red-700 font-semibold" : "bg-slate-100 text-slate-700",
          )}
        >
          {urgente && <AlertTriangle className="w-3 h-3" />}
          {new Date(p.prazoEntrega).toLocaleDateString("pt-BR")}
        </span>
      </div>
      )}
      {!compacto && (
        <div className="flex items-center gap-1 mt-2 text-xs text-muted-foreground">
          <User className="w-3 h-3" /> {p.vendedorNome}
        </div>
      )}
      {!compacto && p.costureiraNome && (
        <div className="text-[10px] mt-1 text-muted-foreground">Costureira: {p.costureiraNome}</div>
      )}
      {!compacto && p.observacoesEnvio && (
        <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-1.5 text-[10px] text-amber-900 whitespace-pre-wrap">
          {p.observacoesEnvio}
        </div>
      )}
    </Link>
  );
}
