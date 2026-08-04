import { useRealtime } from "@/hooks/use-realtime";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getCortesExternos, getPedidos, getClienteById } from "@/lib/storage";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CorteExterno, Pedido } from "@/lib/types";
import { estoqueBaixo, getInsumos, type Insumo } from "@/lib/gestao";
import { Card } from "@/components/ui/card";
import {
  PlusCircle,
  KanbanSquare,
  Package,
  Clock,
  AlertTriangle,
  DollarSign,
  Zap,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatMoeda } from "@/lib/masks";
import { atrasado, pedrariasAtrasadas, valorFinalPedido } from "@/lib/regras";
import { ehOrcamento, estaExpirado } from "@/lib/orcamento";
import { cn } from "@/lib/utils";

const COLUNAS_KANBAN: { key: Pedido["kanban"]; label: string }[] = [
  { key: "criado", label: "Criado" },
  { key: "aprovacao_arte", label: "Aprovação" },
  { key: "compra_insumos", label: "Insumos" },
  { key: "corte", label: "Corte" },
  { key: "faccao", label: "Facção" },
  { key: "personalizacao", label: "Personalização" },
  { key: "prensa_termica", label: "Prensa" },
  { key: "acabamento", label: "Acabamento" },
  { key: "pronto", label: "Pronto" },
  { key: "entregue", label: "Entregue" },
];

type Periodo = "hoje" | "semana" | "mes" | "tudo";

function dentroPeriodo(p: Pedido, periodo: Periodo): boolean {
  if (periodo === "tudo") return true;
  const criado = new Date(p.createdAt).getTime();
  const agora = new Date();
  if (periodo === "hoje") {
    const inicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
    return criado >= inicio;
  }
  const dias = periodo === "semana" ? 7 : 30;
  return criado >= agora.getTime() - dias * 86400000;
}

interface Alerta {
  id: string;
  pedidoId: string;
  peso: number;
  titulo: string;
  detalhe: string;
  cor: string;
}

function montarAlertas(pedidos: Pedido[], cortes: CorteExterno[] = []): Alerta[] {
  const out: Alerta[] = [];
  const hoje = new Date().toISOString().slice(0, 10);
  for (const c of cortes) {
    const p = pedidos.find((x) => x.id === c.pedidoId);
    if (!p) continue;
    const nome = getClienteById(p.clienteId)?.nome ?? p.nome ?? "Cliente";
    const base = `${p.codigo} · ${nome}`;
    if (c.quantidadeRecebida !== undefined && !c.liberado)
      out.push({
        id: `${c.id}-div`,
        pedidoId: p.id,
        peso: 0,
        titulo: "DIVERGÊNCIA no corte",
        detalhe: `${base} — enviadas ${c.quantidadeEnviada}, recebidas ${c.quantidadeRecebida} (${c.cortador})`,
        cor: "bg-red-600 text-white",
      });
    else if (c.quantidadeRecebida === undefined && c.prazoRetorno < hoje)
      out.push({
        id: `${c.id}-atr`,
        pedidoId: p.id,
        peso: 2,
        titulo: "Corte externo atrasado",
        detalhe: `${base} — ${c.cortador}, retorno previsto ${new Date(`${c.prazoRetorno}T12:00:00`).toLocaleDateString("pt-BR")}`,
        cor: "bg-orange-100 text-orange-800",
      });
  }
  for (const p of pedidos) {
    const nome = getClienteById(p.clienteId)?.nome ?? p.nome ?? "Cliente";
    const base = `${p.codigo} · ${nome}`;
    if (p.retrabalhoAtivo)
      out.push({
        id: `${p.id}-rt`,
        pedidoId: p.id,
        peso: 1,
        titulo: "Retrabalho ativo",
        detalhe: `${base} — ${p.retrabalhoMotivo ?? ""}`,
        cor: "bg-red-100 text-red-800",
      });
    if (p.status === "em_producao" && p.kanban === "corte" && atrasado(p))
      out.push({
        id: `${p.id}-corte`,
        pedidoId: p.id,
        peso: 3,
        titulo: "Corte atrasado",
        detalhe: base,
        cor: "bg-orange-100 text-orange-800",
      });
    if (p.status === "em_producao" && p.kanban === "compra_insumos")
      out.push({
        id: `${p.id}-ins`,
        pedidoId: p.id,
        peso: 4,
        titulo: "Compra pendente",
        detalhe: base,
        cor: "bg-amber-100 text-amber-800",
      });
    if (pedrariasAtrasadas(p))
      out.push({
        id: `${p.id}-ped`,
        pedidoId: p.id,
        peso: 4,
        titulo: "Pedrarias atrasadas",
        detalhe: `${base} — ${p.pedrariasFornecedor ?? ""}`,
        cor: "bg-amber-100 text-amber-900",
      });
    if (p.status === "em_producao" && atrasado(p))
      out.push({
        id: `${p.id}-atr`,
        pedidoId: p.id,
        peso: 5,
        titulo: "Pedido atrasado",
        detalhe: base,
        cor: "bg-red-100 text-red-700",
      });
    if (p.statusPagamento === "parcial")
      out.push({
        id: `${p.id}-pag`,
        pedidoId: p.id,
        peso: 6,
        titulo: "Pagamento parcial",
        detalhe: `${base} — recebido ${formatMoeda(p.valorRecebido ?? 0)} de ${formatMoeda(p.valorTotal ?? 0)}`,
        cor: "bg-yellow-100 text-yellow-800",
      });
    if (ehOrcamento(p.status) && estaExpirado(p))
      out.push({
        id: `${p.id}-exp`,
        pedidoId: p.id,
        peso: 7,
        titulo: "Orçamento expirado",
        detalhe: base,
        cor: "bg-slate-200 text-slate-800",
      });
  }
  return out.sort((a, b) => a.peso - b.peso);
}

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Sun7" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  return <DashboardConteudo />;
}

function Kpi({
  titulo,
  valor,
  Icone,
  alerta,
}: {
  titulo: string;
  valor: string;
  Icone: typeof Package;
  alerta?: boolean;
}) {
  return (
    <Card className={cn("p-4", alerta && "ring-1 ring-red-400")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">{titulo}</p>
          <p className="text-2xl font-bold" style={{ color: "#1a365d" }}>
            {valor}
          </p>
        </div>
        <Icone className="w-6 h-6" style={{ color: alerta ? "#dc2626" : "#e85d2f" }} />
      </div>
    </Card>
  );
}

function DashboardConteudo() {
  const user = useRequireAuth(["proprietario"]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [insumosBaixos, setInsumosBaixos] = useState<Insumo[]>([]);
  const [cortes, setCortes] = useState<CorteExterno[]>([]);
  const [periodo, setPeriodo] = useState<Periodo>("tudo");
  const [vendedor, setVendedor] = useState("todos");

  const carregar = useCallback(() => {
    getPedidos()
      .then(setPedidos)
      .catch(() => setPedidos([]));
    getInsumos()
      .then((lista) => setInsumosBaixos(lista.filter(estoqueBaixo)))
      .catch(() => setInsumosBaixos([]));
    getCortesExternos()
      .then(setCortes)
      .catch(() => setCortes([]));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useRealtime(["orders", "stock_items", "external_cuts"], carregar);

  const gestao = user?.role === "proprietario" || user?.role === "gerente";
  const vendedores = useMemo(
    () => Array.from(new Set(pedidos.map((p) => p.vendedorNome).filter(Boolean))).sort(),
    [pedidos],
  );

  const filtrados = useMemo(
    () =>
      pedidos.filter(
        (p) => dentroPeriodo(p, periodo) && (vendedor === "todos" || p.vendedorNome === vendedor),
      ),
    [pedidos, periodo, vendedor],
  );

  if (!user) return null;

  const meus =
    user.role === "vendedor" ? filtrados.filter((p) => p.vendedorId === user.id) : filtrados;
  const emProducao = meus.filter((p) => p.status === "em_producao").length;
  const rascunhos = meus.filter(
    (p) => p.status === "orcamento" || p.status === "orcamento_enviado",
  ).length;
  const entregues = meus.filter((p) => p.status === "entregue" || p.status === "concluido").length;
  const atrasados = meus.filter((p) => p.status === "em_producao" && atrasado(p)).length;
  const valorProducao = meus
    .filter((p) => p.status === "em_producao")
    .reduce((s, p) => s + valorFinalPedido(p), 0);
  const urgentes = meus.filter(
    (p) => p.status === "em_producao" && (p.prioridade === "urgente" || p.prioridade === "express"),
  ).length;
  const alertas = gestao ? montarAlertas(meus, cortes) : [];
  const porEtapa = COLUNAS_KANBAN.map((c) => ({
    ...c,
    qtd: meus.filter((p) => p.status === "em_producao" && p.kanban === c.key).length,
  }));
  const maxEtapa = Math.max(1, ...porEtapa.map((e) => e.qtd));

  return (
    <AppShell>
      <div className="p-4 sm:p-8 max-w-6xl">
        <h1 className="text-3xl font-bold" style={{ color: "#1a365d" }}>
          Olá, {user.nome}
        </h1>
        <p className="text-muted-foreground mb-6 capitalize">Perfil: {user.role}</p>

        {gestao && (
          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <div className="flex-1">
              <label className="text-xs text-muted-foreground">Período</label>
              <Select value={periodo} onValueChange={(v) => setPeriodo(v as Periodo)}>
                <SelectTrigger className="min-h-12 sm:min-h-10 mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hoje">Hoje</SelectItem>
                  <SelectItem value="semana">Esta semana</SelectItem>
                  <SelectItem value="mes">Este mês</SelectItem>
                  <SelectItem value="tudo">Tudo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1">
              <label className="text-xs text-muted-foreground">Vendedor</label>
              <Select value={vendedor} onValueChange={setVendedor}>
                <SelectTrigger className="min-h-12 sm:min-h-10 mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {vendedores.map((v) => (
                    <SelectItem key={v} value={v}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {gestao && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <Kpi titulo="Pedidos em Produção" valor={String(emProducao)} Icone={Package} />
            <Kpi
              titulo="Pedidos Atrasados"
              valor={String(atrasados)}
              Icone={AlertTriangle}
              alerta={atrasados > 0}
            />
            <Kpi titulo="Valor em Produção" valor={formatMoeda(valorProducao)} Icone={DollarSign} />
            <Kpi
              titulo="Pedidos Urgentes"
              valor={String(urgentes)}
              Icone={Zap}
              alerta={urgentes > 0}
            />
          </div>
        )}

        {gestao && (
          <>
            <Card className="p-4 sm:p-6 mb-8">
              <h2 className="font-bold mb-4" style={{ color: "#1a365d" }}>
                Precisa de Atenção
              </h2>
              {insumosBaixos.length > 0 && (
                <div className="space-y-2 mb-2">
                  {insumosBaixos.map((i) => (
                    <Link
                      key={i.id}
                      to="/estoque"
                      className="flex items-center gap-3 rounded-md border p-2 hover:bg-muted/60"
                    >
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap bg-red-600 text-white">
                        ESTOQUE BAIXO
                      </span>
                      <span className="text-sm truncate">
                        {i.nome} — saldo {i.quantidade} {i.unidade} (mínimo {i.minimo})
                      </span>
                    </Link>
                  ))}
                </div>
              )}
              {alertas.length === 0 && insumosBaixos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada crítico por aqui. 🎉</p>
              ) : (
                <div className="space-y-2">
                  {alertas.map((a) => (
                    <Link
                      key={a.id}
                      to="/pedidos/$id"
                      params={{ id: a.pedidoId }}
                      className="flex items-center gap-3 rounded-md border p-2 hover:bg-muted/60"
                    >
                      <span
                        className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap",
                          a.cor,
                        )}
                      >
                        {a.titulo}
                      </span>
                      <span className="text-sm truncate">{a.detalhe}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-4 sm:p-6 mb-8">
              <h2 className="font-bold mb-4" style={{ color: "#1a365d" }}>
                Pedidos por etapa
              </h2>
              <div className="space-y-2">
                {porEtapa.map((e) => (
                  <div key={e.key} className="flex items-center gap-2">
                    <span className="w-28 shrink-0 text-xs text-muted-foreground">{e.label}</span>
                    <div className="flex-1 h-4 bg-muted rounded">
                      <div
                        className="h-4 rounded"
                        style={{
                          width: `${(e.qtd / maxEtapa) * 100}%`,
                          backgroundColor: "#e85d2f",
                          minWidth: e.qtd ? 8 : 0,
                        }}
                      />
                    </div>
                    <span className="w-8 text-right text-xs font-semibold">{e.qtd}</span>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Em Produção</p>
                <p className="text-3xl font-bold" style={{ color: "#1a365d" }}>
                  {emProducao}
                </p>
              </div>
              <Package className="w-8 h-8" style={{ color: "#e85d2f" }} />
            </div>
          </Card>
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Orçamentos</p>
                <p className="text-3xl font-bold" style={{ color: "#1a365d" }}>
                  {rascunhos}
                </p>
              </div>
              <Clock className="w-8 h-8" style={{ color: "#e85d2f" }} />
            </div>
          </Card>
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Entregues</p>
                <p className="text-3xl font-bold" style={{ color: "#1a365d" }}>
                  {entregues}
                </p>
              </div>
              <Package className="w-8 h-8" style={{ color: "#e85d2f" }} />
            </div>
          </Card>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-3">
          {(user.role === "proprietario" || user.role === "vendedor") && (
            <Link
              to="/pedidos/novo"
              className="inline-flex items-center justify-center gap-2 rounded-md px-4 min-h-12 sm:min-h-10 text-white font-medium"
              style={{ backgroundColor: "#e85d2f" }}
            >
              <PlusCircle className="w-4 h-4" /> Novo Pedido
            </Link>
          )}
          {(user.role === "proprietario" || user.role === "vendedor") && (
            <Link
              to="/pedidos"
              className="inline-flex items-center justify-center gap-2 rounded-md px-4 min-h-12 sm:min-h-10 border font-medium"
            >
              <Package className="w-4 h-4" /> Meus Pedidos
            </Link>
          )}
          {(user.role === "proprietario" || user.role === "gerente") && (
            <Link
              to="/kanban"
              className="inline-flex items-center justify-center gap-2 rounded-md px-4 min-h-12 sm:min-h-10 text-white font-medium"
              style={{ backgroundColor: "#1a365d" }}
            >
              <KanbanSquare className="w-4 h-4" /> Ver Kanban
            </Link>
          )}
        </div>
      </div>
    </AppShell>
  );
}
