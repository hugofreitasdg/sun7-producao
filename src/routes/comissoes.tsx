import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getPedidos, getVendedores } from "@/lib/storage";
import type { Pedido, User } from "@/lib/types";
import {
  baixarCSV,
  calcularComissoes,
  dentroDoPeriodo,
  getConfigComissoes,
  PERCENTUAL_PADRAO,
  PERIODOS,
  salvarConfigComissao,
  type ComissaoCalculada,
  type ConfigComissao,
  type PeriodoRelatorio,
} from "@/lib/gestao";
import { formatMoeda } from "@/lib/masks";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Download, Percent } from "lucide-react";

export const Route = createFileRoute("/comissoes")({
  head: () => ({
    meta: [
      { title: "Comissões de Vendas — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Configure percentuais por vendedor e acompanhe as comissões geradas pelos pedidos pagos do Grupo Sun7.",
      },
      { property: "og:title", content: "Comissões de Vendas — Central de Produção Sun7" },
      {
        property: "og:description",
        content: "Relatório de comissões por vendedor e período no Grupo Sun7.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Comissoes,
});

function Comissoes() {
  const user = useRequireAuth(["proprietario", "gerente", "vendedor"]);
  const admin = user?.role === "proprietario" || user?.role === "gerente";
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [vendedores, setVendedores] = useState<User[]>([]);
  const [configs, setConfigs] = useState<ConfigComissao[]>([]);
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("mes");
  const [filtroVendedor, setFiltroVendedor] = useState("todos");
  const [rascunho, setRascunho] = useState<Record<string, string>>({});

  useEffect(() => {
    Promise.all([getPedidos(), getVendedores(), getConfigComissoes()])
      .then(([ps, vs, cs]) => {
        setPedidos(ps);
        setVendedores(vs);
        setConfigs(cs);
      })
      .catch(() => toast.error("Não foi possível carregar as comissões"));
  }, []);

  const linhas: ComissaoCalculada[] = useMemo(() => {
    const base = calcularComissoes(pedidos, configs).filter((c) =>
      dentroDoPeriodo(c.data, periodo),
    );
    const meus = admin ? base : base.filter((c) => c.vendedorId === user?.id);
    return filtroVendedor === "todos" ? meus : meus.filter((c) => c.vendedorId === filtroVendedor);
  }, [pedidos, configs, periodo, admin, user?.id, filtroVendedor]);

  const total = linhas.reduce((s, l) => s + l.comissao, 0);
  const totalVendido = linhas.reduce((s, l) => s + l.valorFinal, 0);
  const aPagar = linhas.filter((l) => l.status === "pago").reduce((s, l) => s + l.comissao, 0);

  const porVendedor = useMemo(() => {
    const m = new Map<string, { nome: string; qtd: number; vendido: number; comissao: number }>();
    linhas.forEach((l) => {
      const at = m.get(l.vendedorNome) ?? { nome: l.vendedorNome, qtd: 0, vendido: 0, comissao: 0 };
      at.qtd += 1;
      at.vendido += l.valorFinal;
      at.comissao += l.comissao;
      m.set(l.vendedorNome, at);
    });
    return [...m.values()].sort((a, b) => b.comissao - a.comissao);
  }, [linhas]);

  const salvarPercentual = async (v: User) => {
    const valor = Number((rascunho[v.id] ?? "").replace(",", "."));
    if (!Number.isFinite(valor) || valor < 0 || valor > 100) {
      toast.error("Informe um percentual entre 0 e 100");
      return;
    }
    try {
      await salvarConfigComissao({ vendedorId: v.id, vendedorNome: v.nome, percentual: valor });
      setConfigs(await getConfigComissoes());
      toast.success(`Comissão de ${v.nome} salva em ${valor}%`);
    } catch {
      toast.error("Não foi possível salvar o percentual");
    }
  };

  const exportar = () =>
    baixarCSV(`comissoes-${periodo}.csv`, [
      ["Vendedor", "Pedido", "Valor final", "Recebido", "%", "Comissão", "Status", "Data"],
      ...linhas.map((l) => [
        l.vendedorNome,
        l.codigo,
        l.valorFinal.toFixed(2),
        l.valorRecebido.toFixed(2),
        l.percentual,
        l.comissao.toFixed(2),
        l.status,
        l.data.slice(0, 10),
      ]),
    ]);

  if (!user) return null;

  return (
    <AppShell>
      <div className="p-4 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: "#1a365d" }}>
            {admin ? "Comissões" : "Minhas Comissões"}
          </h1>
          <p className="text-muted-foreground">
            Comissão gerada apenas sobre valores recebidos (pagamento parcial gera valor
            proporcional).
          </p>
        </div>

        <div className="flex flex-wrap gap-3 items-end">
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
          {admin && (
            <div className="w-56">
              <Label className="text-xs">Vendedor</Label>
              <Select value={filtroVendedor} onValueChange={setFiltroVendedor}>
                <SelectTrigger className="min-h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {vendedores.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button variant="outline" className="min-h-12" onClick={exportar}>
            <Download className="w-4 h-4 mr-2" /> Exportar CSV
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Comissões no período</p>
            <p className="text-2xl font-bold" style={{ color: "#e85d2f" }}>
              {formatMoeda(total)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Liberadas (pedidos pagos)</p>
            <p className="text-2xl font-bold" style={{ color: "#1a365d" }}>
              {formatMoeda(aPagar)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Total vendido</p>
            <p className="text-2xl font-bold" style={{ color: "#1a365d" }}>
              {formatMoeda(totalVendido)}
            </p>
          </Card>
        </div>

        {admin && (
          <Card className="p-4">
            <h2 className="font-semibold mb-3 flex items-center gap-2">
              <Percent className="w-4 h-4" /> Percentual por vendedor
            </h2>
            <div className="space-y-2">
              {vendedores.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum vendedor cadastrado.</p>
              )}
              {vendedores.map((v) => {
                const atual =
                  configs.find((c) => c.vendedorId === v.id)?.percentual ?? PERCENTUAL_PADRAO;
                return (
                  <div key={v.id} className="flex flex-wrap items-center gap-2">
                    <span className="w-40 text-sm font-medium truncate">{v.nome}</span>
                    <Input
                      className="w-24 min-h-12"
                      inputMode="decimal"
                      value={rascunho[v.id] ?? String(atual)}
                      onChange={(e) => setRascunho({ ...rascunho, [v.id]: e.target.value })}
                    />
                    <span className="text-sm text-muted-foreground">%</span>
                    <Button variant="outline" className="min-h-12" onClick={() => salvarPercentual(v)}>
                      Salvar
                    </Button>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {admin && porVendedor.length > 0 && (
          <Card className="p-4 overflow-x-auto">
            <h2 className="font-semibold mb-3">Resumo por vendedor</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Vendedor</th>
                  <th>Pedidos</th>
                  <th>Vendido</th>
                  <th>Comissão</th>
                </tr>
              </thead>
              <tbody>
                {porVendedor.map((v) => (
                  <tr key={v.nome} className="border-t">
                    <td className="py-2">{v.nome}</td>
                    <td>{v.qtd}</td>
                    <td>{formatMoeda(v.vendido)}</td>
                    <td className="font-semibold">{formatMoeda(v.comissao)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        <Card className="p-4 overflow-x-auto">
          <h2 className="font-semibold mb-3">Pedidos que geraram comissão</h2>
          {linhas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma comissão no período selecionado.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Pedido</th>
                  {admin && <th>Vendedor</th>}
                  <th>Valor final</th>
                  <th>Recebido</th>
                  <th>%</th>
                  <th>Comissão</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.pedidoId} className="border-t">
                    <td className="py-2 font-medium">{l.codigo}</td>
                    {admin && <td>{l.vendedorNome}</td>}
                    <td>{formatMoeda(l.valorFinal)}</td>
                    <td>{formatMoeda(l.valorRecebido)}</td>
                    <td>{l.percentual}%</td>
                    <td className="font-semibold">{formatMoeda(l.comissao)}</td>
                    <td>
                      <span
                        className={
                          l.status === "pago"
                            ? "text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800"
                            : "text-[10px] font-semibold px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800"
                        }
                      >
                        {l.status === "pago" ? "PAGO" : "PENDENTE"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </AppShell>
  );
}