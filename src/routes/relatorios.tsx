import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getAtribuicoes, getClienteById, getClientes, getPedidos } from "@/lib/storage";
import type { Atribuicao, Pedido } from "@/lib/types";
import {
  dentroDoPeriodo,
  getAuditoria,
  PERIODOS,
  tempoMedioPorEtapa,
  type PeriodoRelatorio,
  type RegistroAuditoria,
} from "@/lib/gestao";
import { formatMoeda } from "@/lib/masks";
import { MOTIVOS_RETRABALHO, totalGrade, valorFinalPedido } from "@/lib/regras";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const ETAPA_LABEL: Record<string, string> = {
  criado: "Criado",
  aprovacao_arte: "Aprovação de arte",
  compra_insumos: "Compra de insumos",
  corte: "Corte",
  faccao: "Facção",
  personalizacao: "Personalização",
  prensa_termica: "Prensa térmica",
  acabamento: "Acabamento",
  pronto: "Pronto",
  entregue: "Entregue",
};

export const Route = createFileRoute("/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios de Produção — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Produtividade das costureiras, gargalos por etapa, faturamento e qualidade da produção do Grupo Sun7.",
      },
      { property: "og:title", content: "Relatórios de Produção — Central de Produção Sun7" },
      {
        property: "og:description",
        content: "Indicadores de produtividade, faturamento e retrabalho do Grupo Sun7.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Relatorios,
});

function Barra({ valor, max, label, sufixo }: { valor: number; max: number; label: string; sufixo: string }) {
  const pct = max > 0 ? Math.max((valor / max) * 100, 3) : 0;
  const gargalo = max > 0 && valor >= max * 0.75;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className={gargalo ? "font-semibold text-red-600" : ""}>
          {label} {gargalo && "· GARGALO"}
        </span>
        <span className="text-muted-foreground">
          {valor.toFixed(1)} {sufixo}
        </span>
      </div>
      <div className="h-3 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, backgroundColor: gargalo ? "#e85d2f" : "#1a365d" }}
        />
      </div>
    </div>
  );
}

function Relatorios() {
  const user = useRequireAuth(["proprietario", "gerente"]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [atribuicoes, setAtribuicoes] = useState<Atribuicao[]>([]);
  const [logs, setLogs] = useState<RegistroAuditoria[]>([]);
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("mes");

  useEffect(() => {
    Promise.all([getPedidos(), getAtribuicoes(), getAuditoria(200), getClientes()])
      .then(([ps, as, ls]) => {
        setPedidos(ps);
        setAtribuicoes(as);
        setLogs(ls);
      })
      .catch(() => toast.error("Não foi possível carregar os relatórios"));
  }, []);

  const doPeriodo = useMemo(
    () => pedidos.filter((p) => dentroDoPeriodo(p.concluidoEm ?? p.createdAt, periodo)),
    [pedidos, periodo],
  );

  /* ---- Produtividade por costureira ---- */
  const costureiras = useMemo(() => {
    const m = new Map<
      string,
      { nome: string; pedidos: Set<string>; pecas: number; retrabalhos: number; horas: number[] }
    >();
    const porId = new Map(pedidos.map((p) => [p.id, p]));
    atribuicoes.forEach((a) => {
      const p = porId.get(a.pedidoId);
      if (!p || !dentroDoPeriodo(p.concluidoEm ?? p.createdAt, periodo)) return;
      const at =
        m.get(a.costureiraNome) ??
        { nome: a.costureiraNome, pedidos: new Set<string>(), pecas: 0, retrabalhos: 0, horas: [] };
      at.pedidos.add(a.pedidoId);
      at.pecas += a.produzido || totalGrade(a.produzidoGrade);
      if (p.retrabalhoAtivo || (p.retrabalhoCount ?? 0) > 0) at.retrabalhos += 1;
      if (p.concluidoEm) {
        at.horas.push(
          (new Date(p.concluidoEm).getTime() - new Date(p.createdAt).getTime()) / 36e5,
        );
      }
      m.set(a.costureiraNome, at);
    });
    return [...m.values()]
      .map((c) => ({
        nome: c.nome,
        pedidos: c.pedidos.size,
        pecas: c.pecas,
        retrabalhos: c.retrabalhos,
        media: c.horas.length ? c.horas.reduce((s, h) => s + h, 0) / c.horas.length : 0,
      }))
      .sort((a, b) => b.pecas - a.pecas);
  }, [atribuicoes, pedidos, periodo]);

  /* ---- Tempo por etapa ---- */
  const etapas = useMemo(() => {
    const mapa = tempoMedioPorEtapa(logs.filter((l) => dentroDoPeriodo(l.createdAt, periodo)));
    return [...mapa.entries()]
      .map(([etapa, horas]) => ({
        etapa: ETAPA_LABEL[etapa] ?? etapa,
        media: horas.reduce((s, h) => s + h, 0) / horas.length,
      }))
      .sort((a, b) => b.media - a.media);
  }, [logs, periodo]);

  /* ---- Faturamento ---- */
  const faturamento = useMemo(() => {
    const pagos = pedidos.filter((p) => p.statusPagamento === "pago");
    const mes = (offset: number) => {
      const ref = new Date();
      ref.setMonth(ref.getMonth() - offset);
      const chave = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, "0")}`;
      return pagos
        .filter((p) => (p.dataPagamento || p.createdAt).startsWith(chave))
        .reduce((s, p) => s + valorFinalPedido(p), 0);
    };
    const atual = mes(0);
    const anterior = mes(1);
    const porCliente = new Map<string, number>();
    pagos
      .filter((p) => dentroDoPeriodo(p.dataPagamento || p.createdAt, periodo))
      .forEach((p) => {
        const nome = getClienteById(p.clienteId)?.nome ?? p.nome ?? "Cliente";
        porCliente.set(nome, (porCliente.get(nome) ?? 0) + valorFinalPedido(p));
      });
    const top = [...porCliente.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const tipos = { DTF: 0, Silk: 0, Ambos: 0, Outros: 0 };
    doPeriodo.forEach((p) => {
      const tem = p.personalizacoes ?? [];
      const dtf = tem.includes("DTF");
      const silk = tem.includes("Silk");
      if (dtf && silk) tipos.Ambos += 1;
      else if (dtf) tipos.DTF += 1;
      else if (silk) tipos.Silk += 1;
      else tipos.Outros += 1;
    });
    return { atual, anterior, top, tipos };
  }, [pedidos, doPeriodo, periodo]);

  /* ---- Qualidade ---- */
  const qualidade = useMemo(() => {
    const comRetrabalho = doPeriodo.filter((p) => (p.retrabalhoCount ?? 0) > 0);
    const concluidos = doPeriodo.filter((p) => p.status === "concluido" || p.status === "entregue");
    const porMotivo = MOTIVOS_RETRABALHO.map((m) => ({
      motivo: m,
      total: comRetrabalho.filter((p) => p.retrabalhoMotivo === m).length,
    })).filter((x) => x.total > 0);
    const porPessoa = new Map<string, number>();
    comRetrabalho.forEach((p) => {
      const alvo = p.retrabalhoDestino || p.costureiraNome || "Não informado";
      porPessoa.set(alvo, (porPessoa.get(alvo) ?? 0) + 1);
    });
    const total = comRetrabalho.reduce((s, p) => s + (p.retrabalhoCount ?? 0), 0);
    return {
      total,
      porMotivo,
      porPessoa: [...porPessoa.entries()].sort((a, b) => b[1] - a[1]),
      taxa: concluidos.length ? (comRetrabalho.length / concluidos.length) * 100 : 0,
    };
  }, [doPeriodo]);

  if (!user) return null;

  const variacao =
    faturamento.anterior > 0
      ? ((faturamento.atual - faturamento.anterior) / faturamento.anterior) * 100
      : 0;
  const maxEtapa = Math.max(...etapas.map((e) => e.media), 0);

  return (
    <AppShell>
      <div className="p-4 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: "#1a365d" }}>
              Relatórios
            </h1>
            <p className="text-muted-foreground">
              Produtividade, gargalos, faturamento e qualidade da produção.
            </p>
          </div>
          <div className="w-48">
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
        </div>

        <Card className="p-4 overflow-x-auto">
          <h2 className="font-semibold mb-3">Produtividade por costureira</h2>
          {costureiras.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem atribuições no período.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Costureira</th>
                  <th>Pedidos</th>
                  <th>Peças produzidas</th>
                  <th>Retrabalhos</th>
                  <th>Tempo médio/pedido</th>
                </tr>
              </thead>
              <tbody>
                {costureiras.map((c) => (
                  <tr key={c.nome} className="border-t">
                    <td className="py-2 font-medium">{c.nome}</td>
                    <td>{c.pedidos}</td>
                    <td>{c.pecas}</td>
                    <td className={c.retrabalhos > 0 ? "text-red-600 font-semibold" : ""}>
                      {c.retrabalhos}
                    </td>
                    <td>{c.media > 0 ? `${(c.media / 24).toFixed(1)} dias` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="font-semibold">Tempo médio por etapa do Kanban</h2>
          {etapas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sem movimentações suficientes registradas no período.
            </p>
          ) : (
            etapas.map((e) => (
              <Barra key={e.etapa} valor={e.media} max={maxEtapa} label={e.etapa} sufixo="h" />
            ))
          )}
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 space-y-3">
            <h2 className="font-semibold">Faturamento</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Mês atual (pagos)</p>
                <p className="text-2xl font-bold" style={{ color: "#1a365d" }}>
                  {formatMoeda(faturamento.atual)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Mês anterior</p>
                <p className="text-2xl font-bold text-muted-foreground">
                  {formatMoeda(faturamento.anterior)}
                </p>
              </div>
            </div>
            <p
              className="text-sm font-semibold"
              style={{ color: variacao >= 0 ? "#1a365d" : "#e85d2f" }}
            >
              {variacao >= 0 ? "▲" : "▼"} {Math.abs(variacao).toFixed(1)}% vs mês anterior
            </p>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Top 5 clientes</p>
              {faturamento.top.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sem pedidos pagos no período.</p>
              ) : (
                faturamento.top.map(([nome, valor]) => (
                  <div key={nome} className="flex justify-between text-sm border-t py-1">
                    <span className="truncate">{nome}</span>
                    <span className="font-medium">{formatMoeda(valor)}</span>
                  </div>
                ))
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Pedidos por personalização</p>
              <div className="flex flex-wrap gap-2 text-sm">
                <span className="px-2 py-1 rounded bg-blue-600 text-white">
                  DTF {faturamento.tipos.DTF}
                </span>
                <span className="px-2 py-1 rounded bg-purple-600 text-white">
                  Silk {faturamento.tipos.Silk}
                </span>
                <span className="px-2 py-1 rounded bg-slate-700 text-white">
                  Ambos {faturamento.tipos.Ambos}
                </span>
                <span className="px-2 py-1 rounded bg-muted">Outros {faturamento.tipos.Outros}</span>
              </div>
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <h2 className="font-semibold">Qualidade</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Retrabalhos no período</p>
                <p className="text-2xl font-bold" style={{ color: "#e85d2f" }}>
                  {qualidade.total}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Taxa de retrabalho</p>
                <p className="text-2xl font-bold" style={{ color: "#e85d2f" }}>
                  {qualidade.taxa.toFixed(1)}%
                </p>
              </div>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Por motivo</p>
              {qualidade.porMotivo.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum retrabalho registrado.</p>
              ) : (
                qualidade.porMotivo.map((m) => (
                  <div key={m.motivo} className="flex justify-between text-sm border-t py-1">
                    <span>{m.motivo}</span>
                    <span className="font-medium">{m.total}</span>
                  </div>
                ))
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Por responsável</p>
              {qualidade.porPessoa.length === 0 ? (
                <p className="text-sm text-muted-foreground">—</p>
              ) : (
                qualidade.porPessoa.map(([nome, total]) => (
                  <div key={nome} className="flex justify-between text-sm border-t py-1">
                    <span>{nome}</span>
                    <span className="font-medium">{total}</span>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}