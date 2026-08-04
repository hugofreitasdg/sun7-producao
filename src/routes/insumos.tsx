import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { useRealtime } from "@/hooks/use-realtime";
import {
  aprovarSolicitacaoCompra,
  criarSolicitacaoCompra,
  getClienteById,
  getClientes,
  getCortesExternos,
  getPedidos,
  getSolicitacoesCompra,
  receberSolicitacaoCompra,
  registrarEnvioCorte,
  registrarHistorico,
  registrarRetornoCorte,
  somarDiasUteis,
} from "@/lib/storage";
import type { CorteExterno, Pedido, SolicitacaoCompra, StatusCompra } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, CheckCircle2, Gem, PackageCheck, Scissors, ShoppingCart } from "lucide-react";
import { pedrariasAtrasadas, temPersonalizacao } from "@/lib/regras";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/insumos")({
  head: () => ({
    meta: [
      { title: "Insumos e Corte Externo — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Solicite a compra de insumos, aprove valores e controle o envio e retorno de tecido do corte externo no Grupo Sun7.",
      },
      { property: "og:title", content: "Insumos e Corte Externo — Sun7" },
      {
        property: "og:description",
        content: "Gestão de compras de insumos e controle de corte externo do Grupo Sun7.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InsumosPage,
});

const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (d?: string) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—");
const hoje = () => new Date().toISOString().slice(0, 10);

const STATUS_BADGE: Record<StatusCompra, string> = {
  solicitado: "bg-yellow-100 text-yellow-800",
  aprovado: "bg-blue-100 text-blue-800",
  recebido: "bg-emerald-100 text-emerald-800",
};

const STATUS_LABEL: Record<StatusCompra, string> = {
  solicitado: "Solicitado",
  aprovado: "Aprovado",
  recebido: "Recebido",
};

function InsumosPage() {
  const user = useRequireAuth(["proprietario", "gerente"]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [compras, setCompras] = useState<SolicitacaoCompra[]>([]);
  const [cortes, setCortes] = useState<CorteExterno[]>([]);

  const refresh = () => {
    getClientes().catch(() => []);
    getPedidos()
      .then((l) => setPedidos(l.filter((p) => !p.arquivado)))
      .catch(() => setPedidos([]));
    getSolicitacoesCompra()
      .then(setCompras)
      .catch(() => setCompras([]));
    getCortesExternos()
      .then(setCortes)
      .catch(() => setCortes([]));
  };

  useEffect(refresh, []);
  useRealtime(["purchase_requests", "external_cuts", "orders"], refresh);

  if (!user) return null;

  const emProducao = pedidos.filter((p) => p.status === "em_producao");
  const pendentes = compras.filter((c) => c.status !== "recebido").length;
  const divergentes = cortes.filter(
    (c) => c.quantidadeRecebida !== undefined && !c.liberado,
  ).length;

  return (
    <AppShell>
      <div className="p-4 sm:p-6">
        <h1 className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
          Insumos e Corte Externo
        </h1>
        <p className="text-muted-foreground mb-6">
          Solicitações de compra e controle de tecido enviado ao cortador
        </p>

        <Tabs defaultValue="compras">
          <TabsList className="w-full grid grid-cols-3 h-auto">
            <TabsTrigger value="compras" className="min-h-12 sm:min-h-9">
              <ShoppingCart className="w-4 h-4 mr-1" /> Compras ({pendentes})
            </TabsTrigger>
            <TabsTrigger value="corte" className="min-h-12 sm:min-h-9">
              <Scissors className="w-4 h-4 mr-1" /> Corte externo{" "}
              {divergentes > 0 ? `(${divergentes} divergência)` : ""}
            </TabsTrigger>
            <TabsTrigger value="pedrarias" className="min-h-12 sm:min-h-9">
              <Gem className="w-4 h-4 mr-1" /> Pedrarias
            </TabsTrigger>
          </TabsList>

          <TabsContent value="compras" className="mt-4 space-y-4">
            <NovaCompra pedidos={emProducao} usuario={user} onSalvo={refresh} />
            <ListaCompras compras={compras} usuario={user} pedidos={pedidos} onAtualizado={refresh} />
          </TabsContent>

          <TabsContent value="corte" className="mt-4 space-y-4">
            <NovoCorte pedidos={emProducao} usuario={user} onSalvo={refresh} />
            <ListaCortes cortes={cortes} pedidos={pedidos} usuario={user} onAtualizado={refresh} />
          </TabsContent>

          <TabsContent value="pedrarias" className="mt-4 space-y-4">
            <ListaPedrarias
              pedidos={emProducao.filter((p) => temPersonalizacao(p, "Pedrarias"))}
              usuario={user}
              onAtualizado={refresh}
            />
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
  );
}

function rotuloPedido(p?: Pedido) {
  if (!p) return "Sem pedido vinculado";
  const cliente = getClienteById(p.clienteId)?.nome ?? "Cliente";
  return `${p.codigo} — ${cliente}`;
}

function NovaCompra({
  pedidos,
  usuario,
  onSalvo,
}: {
  pedidos: Pedido[];
  usuario: { nome: string; id: string; role: string };
  onSalvo: () => void;
}) {
  const [item, setItem] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [valor, setValor] = useState("");
  const [pedidoId, setPedidoId] = useState("nenhum");
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);

  const enviar = async () => {
    if (!item.trim()) return toast.error("Informe o item a comprar");
    const estimado = Number(valor.replace(",", "."));
    if (!Number.isFinite(estimado) || estimado <= 0) return toast.error("Informe o valor estimado");
    setSalvando(true);
    try {
      await criarSolicitacaoCompra(
        {
          item: item.trim(),
          fornecedor: fornecedor.trim() || undefined,
          valorEstimado: estimado,
          observacoes: obs.trim() || undefined,
          pedidoId: pedidoId === "nenhum" ? undefined : pedidoId,
        },
        usuario as never,
      );
      toast.success("Solicitação de compra enviada para aprovação");
      setItem("");
      setFornecedor("");
      setValor("");
      setObs("");
      setPedidoId("nenhum");
      onSalvo();
    } catch {
      toast.error("Não foi possível criar a solicitação");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Card className="p-4">
      <h2 className="font-semibold mb-3" style={{ color: "#1a365d" }}>
        Nova solicitação de compra
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div>
          <Label className="text-xs">Item *</Label>
          <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Ex: Malha PV azul" />
        </div>
        <div>
          <Label className="text-xs">Fornecedor</Label>
          <Input value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Valor estimado (R$) *</Label>
          <Input
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="0,00"
          />
        </div>
        <div>
          <Label className="text-xs">Pedido vinculado</Label>
          <Select value={pedidoId} onValueChange={setPedidoId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nenhum">Sem pedido vinculado</SelectItem>
              {pedidos.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {rotuloPedido(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs">Observações</Label>
          <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} />
        </div>
      </div>
      <Button
        className="mt-3 min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
        disabled={salvando}
        onClick={enviar}
      >
        Enviar solicitação
      </Button>
    </Card>
  );
}

function ListaCompras({
  compras,
  pedidos,
  usuario,
  onAtualizado,
}: {
  compras: SolicitacaoCompra[];
  pedidos: Pedido[];
  usuario: { nome: string; role: string };
  onAtualizado: () => void;
}) {
  if (compras.length === 0)
    return <Card className="p-8 text-center text-sm text-muted-foreground">Nenhuma solicitação registrada.</Card>;
  const podeAprovar = usuario.role === "proprietario";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {compras.map((c) => (
        <CompraCard
          key={c.id}
          c={c}
          pedido={pedidos.find((p) => p.id === c.pedidoId)}
          podeAprovar={podeAprovar}
          usuario={usuario}
          onAtualizado={onAtualizado}
        />
      ))}
    </div>
  );
}

function CompraCard({
  c,
  pedido,
  podeAprovar,
  usuario,
  onAtualizado,
}: {
  c: SolicitacaoCompra;
  pedido?: Pedido;
  podeAprovar: boolean;
  usuario: { nome: string };
  onAtualizado: () => void;
}) {
  const [valorReal, setValorReal] = useState(String(c.valorReal ?? ""));
  const [ocupado, setOcupado] = useState(false);

  const aprovar = async () => {
    setOcupado(true);
    try {
      await aprovarSolicitacaoCompra(c, usuario as never);
      toast.success("Compra aprovada");
      onAtualizado();
    } catch {
      toast.error("Não foi possível aprovar");
    } finally {
      setOcupado(false);
    }
  };

  const receber = async () => {
    const v = Number(valorReal.replace(",", "."));
    if (!Number.isFinite(v) || v <= 0) return toast.error("Informe o valor real pago");
    setOcupado(true);
    try {
      await receberSolicitacaoCompra(c, v, usuario as never);
      toast.success(
        c.pedidoId ? "Insumo recebido — pedido liberado para Corte" : "Insumo recebido",
      );
      onAtualizado();
    } catch {
      toast.error("Não foi possível registrar o recebimento");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Card className="p-4 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", STATUS_BADGE[c.status])}>
          {STATUS_LABEL[c.status]}
        </span>
        <span className="text-xs text-muted-foreground">{dataBR(c.createdAt)}</span>
      </div>
      <p className="font-semibold">{c.item}</p>
      <p className="text-xs text-muted-foreground">
        Fornecedor: {c.fornecedor || "—"} · Pedido: {rotuloPedido(pedido)}
      </p>
      <p className="text-sm">
        Estimado: <strong>{BRL(c.valorEstimado)}</strong>
        {c.valorReal !== undefined && (
          <>
            {" "}
            · Pago: <strong className="text-emerald-700">{BRL(c.valorReal)}</strong>
          </>
        )}
      </p>
      {c.observacoes && <p className="text-xs whitespace-pre-wrap">{c.observacoes}</p>}
      <p className="text-xs text-muted-foreground">
        Solicitado por {c.solicitanteNome ?? "—"}
        {c.aprovadorNome ? ` · aprovado por ${c.aprovadorNome}` : ""}
      </p>

      {podeAprovar && c.status === "solicitado" && (
        <Button className="w-full min-h-12 sm:min-h-10" disabled={ocupado} onClick={aprovar}>
          <CheckCircle2 className="w-4 h-4 mr-1" /> Aprovar compra
        </Button>
      )}

      {podeAprovar && c.status === "aprovado" && (
        <div className="space-y-2 border-t pt-2">
          <Label className="text-xs">Valor real pago (R$)</Label>
          <Input
            inputMode="decimal"
            value={valorReal}
            onChange={(e) => setValorReal(e.target.value)}
            placeholder="0,00"
          />
          <Button
            className="w-full min-h-12 sm:min-h-10"
            style={{ backgroundColor: "#e85d2f" }}
            disabled={ocupado}
            onClick={receber}
          >
            <PackageCheck className="w-4 h-4 mr-1" /> Marcar como recebido
          </Button>
        </div>
      )}

      {c.status === "recebido" && (
        <p className="text-xs text-emerald-700">Recebido em {dataBR(c.recebidoEm)}</p>
      )}
    </Card>
  );
}

function NovoCorte({
  pedidos,
  usuario,
  onSalvo,
}: {
  pedidos: Pedido[];
  usuario: { nome: string };
  onSalvo: () => void;
}) {
  return <NovoCorteImpl pedidos={pedidos} usuario={usuario} onSalvo={onSalvo} />;
}

/** Controle de pedrarias externas: envio ao fornecedor e retorno (5 dias úteis). */
function ListaPedrarias({
  pedidos,
  usuario,
  onAtualizado,
}: {
  pedidos: Pedido[];
  usuario: { nome: string };
  onAtualizado: () => void;
}) {
  if (pedidos.length === 0)
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Nenhum pedido em produção com pedrarias.
      </Card>
    );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {pedidos.map((p) => (
        <PedrariaCard key={p.id} p={p} usuario={usuario} onAtualizado={onAtualizado} />
      ))}
    </div>
  );
}

function PedrariaCard({
  p,
  usuario,
  onAtualizado,
}: {
  p: Pedido;
  usuario: { nome: string };
  onAtualizado: () => void;
}) {
  const [fornecedor, setFornecedor] = useState(p.pedrariasFornecedor ?? "");
  const [envio, setEnvio] = useState(p.pedrariasEnvio ?? "");
  const [retorno, setRetorno] = useState(p.pedrariasRetorno ?? "");
  const [ocupado, setOcupado] = useState(false);
  const atrasada = pedrariasAtrasadas(p);
  const previsto = envio ? somarDiasUteis(envio, 5) : "";

  const salvar = async () => {
    if (!fornecedor.trim()) return toast.error("Informe o fornecedor de pedrarias");
    if (!envio) return toast.error("Informe a data de envio");
    setOcupado(true);
    try {
      await registrarHistorico(
        {
          ...p,
          pedrariasFornecedor: fornecedor.trim(),
          pedrariasEnvio: envio,
          pedrariasRetorno: retorno || undefined,
        },
        retorno
          ? `Pedrarias retornaram de ${fornecedor.trim()} em ${dataBR(retorno)}`
          : `Pedrarias enviadas a ${fornecedor.trim()} em ${dataBR(envio)} (retorno previsto ${dataBR(somarDiasUteis(envio, 5))})`,
        usuario.nome,
      );
      toast.success(retorno ? "Retorno das pedrarias registrado" : "Envio das pedrarias registrado");
      onAtualizado();
    } catch {
      toast.error("Não foi possível salvar");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Card className={cn("p-4 space-y-2", atrasada && "ring-2 ring-amber-500")}>
      {atrasada && (
        <div className="rounded-md bg-amber-500 text-white px-3 py-2 text-sm font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> PEDRARIAS ATRASADAS
        </div>
      )}
      <p className="font-semibold">{rotuloPedido(p)}</p>
      <p className="text-xs text-muted-foreground">
        {p.quantidade} pçs · etapa {p.kanban.replace(/_/g, " ")}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label className="text-xs">Fornecedor externo</Label>
          <Input value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Data de envio</Label>
          <Input type="date" value={envio} onChange={(e) => setEnvio(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Data de retorno</Label>
          <Input type="date" value={retorno} onChange={(e) => setRetorno(e.target.value)} />
        </div>
      </div>
      {envio && !retorno && (
        <p className="text-xs text-muted-foreground">
          Retorno previsto (5 dias úteis): {dataBR(previsto)}
        </p>
      )}
      <Button
        className="w-full min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
        disabled={ocupado}
        onClick={salvar}
      >
        Salvar controle de pedrarias
      </Button>
    </Card>
  );
}

function NovoCorteImpl({
  pedidos,
  usuario,
  onSalvo,
}: {
  pedidos: Pedido[];
  usuario: { nome: string };
  onSalvo: () => void;
}) {
  const [pedidoId, setPedidoId] = useState("");
  const [cortador, setCortador] = useState("");
  const [tecido, setTecido] = useState("");
  const [qtd, setQtd] = useState("");
  const [envio, setEnvio] = useState(hoje());
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);

  const prazo = useMemo(() => (envio ? somarDiasUteis(envio, 3) : ""), [envio]);

  const enviar = async () => {
    if (!pedidoId) return toast.error("Selecione o pedido");
    if (!cortador.trim()) return toast.error("Informe o cortador externo");
    const q = Number(qtd);
    if (!Number.isFinite(q) || q <= 0) return toast.error("Informe a quantidade enviada");
    setSalvando(true);
    try {
      await registrarEnvioCorte(
        {
          pedidoId,
          cortador: cortador.trim(),
          descricaoTecido: tecido.trim() || undefined,
          quantidadeEnviada: q,
          dataEnvio: envio,
          observacoes: obs.trim() || undefined,
        },
        usuario as never,
      );
      toast.success(`Envio registrado — retorno previsto em ${dataBR(prazo)}`);
      setPedidoId("");
      setCortador("");
      setTecido("");
      setQtd("");
      setObs("");
      onSalvo();
    } catch {
      toast.error("Não foi possível registrar o envio");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Card className="p-4">
      <h2 className="font-semibold mb-3" style={{ color: "#1a365d" }}>
        Registrar envio ao cortador externo
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div>
          <Label className="text-xs">Pedido *</Label>
          <Select value={pedidoId} onValueChange={setPedidoId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione o pedido" />
            </SelectTrigger>
            <SelectContent>
              {pedidos.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {rotuloPedido(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Cortador externo *</Label>
          <Input value={cortador} onChange={(e) => setCortador(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Tecido enviado</Label>
          <Input value={tecido} onChange={(e) => setTecido(e.target.value)} placeholder="Ex: PV branco" />
        </div>
        <div>
          <Label className="text-xs">Quantidade enviada (pçs) *</Label>
          <Input type="number" min={1} value={qtd} onChange={(e) => setQtd(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Data de envio *</Label>
          <Input type="date" value={envio} onChange={(e) => setEnvio(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">Retorno previsto (3 dias úteis)</Label>
          <Input value={dataBR(prazo)} readOnly className="bg-muted" />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs">Observações</Label>
          <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} />
        </div>
      </div>
      <Button
        className="mt-3 min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
        disabled={salvando}
        onClick={enviar}
      >
        Registrar envio
      </Button>
    </Card>
  );
}

function ListaCortes({
  cortes,
  pedidos,
  usuario,
  onAtualizado,
}: {
  cortes: CorteExterno[];
  pedidos: Pedido[];
  usuario: { nome: string };
  onAtualizado: () => void;
}) {
  if (cortes.length === 0)
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Nenhum envio para corte externo registrado.
      </Card>
    );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {cortes.map((c) => (
        <CorteCard
          key={c.id}
          c={c}
          pedido={pedidos.find((p) => p.id === c.pedidoId)}
          usuario={usuario}
          onAtualizado={onAtualizado}
        />
      ))}
    </div>
  );
}

function CorteCard({
  c,
  pedido,
  usuario,
  onAtualizado,
}: {
  c: CorteExterno;
  pedido?: Pedido;
  usuario: { nome: string };
  onAtualizado: () => void;
}) {
  const [recebida, setRecebida] = useState(String(c.quantidadeRecebida ?? ""));
  const [condicao, setCondicao] = useState<"conforme" | "defeito">(c.condicao ?? "conforme");
  const [obs, setObs] = useState(c.observacoes ?? "");
  const [ocupado, setOcupado] = useState(false);

  const retornado = c.quantidadeRecebida !== undefined;
  const divergencia = retornado && !c.liberado;
  const atrasado = !retornado && c.prazoRetorno < hoje();

  const registrar = async () => {
    const q = Number(recebida);
    if (!Number.isFinite(q) || q < 0) return toast.error("Informe a quantidade recebida");
    setOcupado(true);
    try {
      const { divergencia: div } = await registrarRetornoCorte(
        c,
        { quantidadeRecebida: q, condicao, observacoes: obs.trim() || undefined },
        usuario as never,
      );
      if (div) toast.error("DIVERGÊNCIA registrada — liberação para Facção bloqueada");
      else toast.success("Corte conforme — pedido liberado para Facção");
      onAtualizado();
    } catch {
      toast.error("Não foi possível registrar o retorno");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Card className={cn("p-4 space-y-2", divergencia && "ring-2 ring-red-500")}>
      {divergencia && (
        <div className="rounded-md bg-red-600 text-white px-3 py-2 flex items-center gap-2 animate-pulse">
          <AlertTriangle className="w-5 h-5" />
          <span className="font-bold text-sm">
            DIVERGÊNCIA — liberação para Facção bloqueada
          </span>
        </div>
      )}
      <p className="font-semibold">{rotuloPedido(pedido)}</p>
      <p className="text-xs text-muted-foreground">
        Cortador: {c.cortador}
        {c.descricaoTecido ? ` · ${c.descricaoTecido}` : ""}
      </p>
      <p className="text-sm">
        Enviadas: <strong>{c.quantidadeEnviada}</strong> pçs em {dataBR(c.dataEnvio)}
      </p>
      <p className={cn("text-xs", atrasado ? "text-red-700 font-semibold" : "text-muted-foreground")}>
        Retorno previsto: {dataBR(c.prazoRetorno)}
        {atrasado ? " — em atraso" : ""}
      </p>
      {retornado && (
        <p className="text-sm">
          Recebidas: <strong>{c.quantidadeRecebida}</strong> pçs · condição{" "}
          {c.condicao === "defeito" ? "com defeito" : "conforme"} em {dataBR(c.dataRetorno)}
        </p>
      )}
      {c.liberado && (
        <p className="text-xs text-emerald-700 font-medium">
          Liberado para Facção automaticamente.
        </p>
      )}

      {!c.liberado && (
        <div className="space-y-2 border-t pt-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <Label className="text-xs">Quantidade recebida</Label>
              <Input
                type="number"
                min={0}
                value={recebida}
                onChange={(e) => setRecebida(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Condição</Label>
              <Select value={condicao} onValueChange={(v) => setCondicao(v as "conforme" | "defeito")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="conforme">Conforme</SelectItem>
                  <SelectItem value="defeito">Defeito</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Textarea
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            rows={2}
            placeholder="Observações do retorno"
          />
          <Button
            className="w-full min-h-12 sm:min-h-10"
            style={{ backgroundColor: "#e85d2f" }}
            disabled={ocupado}
            onClick={registrar}
          >
            {retornado ? "Atualizar retorno" : "Registrar retorno do cortador"}
          </Button>
        </div>
      )}
    </Card>
  );
}