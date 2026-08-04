import { useRealtime } from "@/hooks/use-realtime";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getClienteById, getClientes, getPedidoById, registrarHistorico } from "@/lib/storage";
import type { Cliente, Pedido } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatMoeda } from "@/lib/masks";
import {
  STATUS_CLASS,
  STATUS_LABEL,
  dataExpiracao,
  ehEditavel,
  ehOrcamento,
  estaExpirado,
  gerarTextoOrcamento,
  linkWhatsApp,
} from "@/lib/orcamento";
import {
  PRIORIDADE_BADGE,
  PRIORIDADE_LABEL,
  badgePersonalizacao,
  labelPersonalizacao,
  linkRastreio,
  pedrariasAtrasadas,
  temDesconto,
  valorFinalPedido,
} from "@/lib/regras";
import { GradeResumo } from "@/components/GradeTamanhos";
import { ControlePagamento } from "@/components/ControlePagamento";
import { NotasInternas } from "@/components/NotasInternas";
import { RetrabalhoBadge } from "@/components/RetrabalhoDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { exportarOrcamentoPDF } from "@/lib/pdf";
import { ArquivosPedido, PastaCliente } from "@/components/ArquivosPedido";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  ArrowLeft,
  StickyNote,
  MessageCircle,
  Copy,
  CheckCircle2,
  XCircle,
  FileDown,
  Pencil,
  RotateCcw,
  AlertCircle,
} from "lucide-react";

export const Route = createFileRoute("/pedidos/$id")({
  validateSearch: (s: Record<string, unknown>): { orcamento?: "1" } =>
    s.orcamento === "1" ? { orcamento: "1" } : {},
  head: () => ({
    meta: [
      { title: "Detalhe do Pedido — Sun7" },
      {
        name: "description",
        content:
          "Detalhes do pedido, dados do cliente vinculado, arquivos, produção e envio na Central de Produção Sun7.",
      },
      { property: "og:title", content: "Detalhe do Pedido — Sun7" },
      {
        property: "og:description",
        content: "Detalhes completos do pedido e do cliente vinculado.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PedidoDetalhe,
});

function PedidoDetalhe() {
  const { id } = Route.useParams();
  const { orcamento: abrirAuto } = Route.useSearch();
  const user = useRequireAuth();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState<Pedido | undefined>();
  const [cliente, setCliente] = useState<Cliente | undefined>();
  const [modal, setModal] = useState(false);
  const [texto, setTexto] = useState("");

  const carregar = useCallback(async () => {
    await getClientes().catch(() => []);
    const p = await getPedidoById(id);
    setPedido(p);
    setCliente(getClienteById(p?.clienteId));
    return p;
  }, [id]);

  useEffect(() => {
    let ativo = true;
    carregar()
      .then((p) => {
        if (!ativo || !p) return;
        if (abrirAuto) {
          setTexto(gerarTextoOrcamento(p, getClienteById(p.clienteId)));
          setModal(true);
        }
      })
      .catch(() => toast.error("Não foi possível carregar o pedido"));
    return () => {
      ativo = false;
    };
  }, [carregar, abrirAuto]);

  useRealtime(["orders", "order_notes", "order_history", "order_payments"], () => {
    void carregar();
  });

  if (!user) return null;

  const podeVerValores = ["proprietario", "gerente", "vendedor"].includes(user.role);
  const podeVerCliente = ["proprietario", "gerente", "vendedor"].includes(user.role);
  const podeGerenciarOrcamento = ["proprietario", "gerente", "vendedor"].includes(user.role);

  const atualizar = (p: Pedido) => setPedido(p);

  const abrirOrcamento = (p: Pedido) => {
    setTexto(gerarTextoOrcamento(p, cliente));
    setModal(true);
  };

  const enviarWhats = async (p: Pedido) => {
    window.open(linkWhatsApp(cliente?.telefone, texto), "_blank", "noopener");
    try {
      atualizar(
        await registrarHistorico(
          { ...p, status: "orcamento_enviado", orcamentoEnviadoEm: new Date().toISOString() },
          "Orçamento enviado por WhatsApp",
          user.nome,
        ),
      );
    } catch {
      toast.error("Não foi possível atualizar o status do orçamento");
    }
  };

  const mudarStatus = async (p: Pedido, patch: Partial<Pedido>, evento: string, msg: string) => {
    try {
      atualizar(await registrarHistorico({ ...p, ...patch } as Pedido, evento, user.nome));
      toast.success(msg);
    } catch {
      toast.error("Não foi possível atualizar o orçamento");
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success("Texto copiado!");
    } catch {
      toast.error("Não foi possível copiar automaticamente. Selecione e copie o texto.");
    }
  };

  const expirado = pedido ? estaExpirado(pedido) : false;

  return (
    <AppShell>
      <div className="p-4 sm:p-8 max-w-4xl">
        <Link
          to="/pedidos"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Link>

        {!pedido ? (
          <Card className="p-8 text-center text-muted-foreground">Pedido não encontrado.</Card>
        ) : (
          <>
            <h1 className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
              Pedido {pedido.codigo}
            </h1>
            <div className="flex items-center gap-2 mb-6 flex-wrap">
              <span
                className={cn(
                  "text-xs font-semibold px-2 py-1 rounded-full",
                  STATUS_CLASS[expirado ? "orcamento_expirado" : pedido.status],
                )}
              >
                {STATUS_LABEL[expirado ? "orcamento_expirado" : pedido.status]}
              </span>
              {(pedido.prioridade ?? "normal") !== "normal" && (
                <span
                  className={cn(
                    "text-xs font-bold px-2 py-1 rounded-full",
                    PRIORIDADE_BADGE[pedido.prioridade],
                  )}
                >
                  {PRIORIDADE_LABEL[pedido.prioridade]}
                </span>
              )}
              <RetrabalhoBadge p={pedido} />
              <span className="text-muted-foreground text-sm capitalize">
                Etapa: {pedido.kanban.replace(/_/g, " ")}
              </span>
            </div>

            {pedido.retrabalhoAtivo && (
              <Card className="p-4 mb-6 border-red-300 bg-red-50 text-sm text-red-900">
                <p className="font-semibold mb-1">
                  Retrabalho #{pedido.retrabalhoCount} — {pedido.retrabalhoMotivo}
                </p>
                <p className="whitespace-pre-wrap">{pedido.retrabalhoDescricao}</p>
                <p className="text-xs mt-1">
                  {pedido.retrabalhoQuantidade ?? 0} peça(s) devolvida(s) para{" "}
                  {pedido.retrabalhoDestino}
                </p>
              </Card>
            )}

            {pedrariasAtrasadas(pedido) && (
              <Card className="p-4 mb-6 border-amber-400 bg-amber-50 text-sm text-amber-900">
                <p className="font-semibold">PEDRARIAS ATRASADA</p>
                <p>
                  Enviadas ao fornecedor {pedido.pedrariasFornecedor ?? "externo"} em{" "}
                  {new Date(`${pedido.pedrariasEnvio}T12:00:00`).toLocaleDateString("pt-BR")} e
                  ainda sem retorno.
                </p>
              </Card>
            )}

            {expirado && (
              <Card className="p-4 mb-6 border-orange-300 bg-orange-50">
                <div className="flex items-start gap-2 text-sm text-orange-900">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <p>
                    Este orçamento expirou em{" "}
                    <strong>{dataExpiracao(pedido)?.toLocaleDateString("pt-BR")}</strong>. Você pode
                    editar e reenviar.
                  </p>
                </div>
                <Button
                  className="mt-3 w-full sm:w-auto min-h-12 sm:min-h-10"
                  style={{ backgroundColor: "#e85d2f" }}
                  onClick={() =>
                    mudarStatus(
                      pedido,
                      { status: "orcamento", orcamentoEnviadoEm: undefined },
                      "Orçamento reaberto para reenvio",
                      "Orçamento reaberto — edite e reenvie",
                    )
                  }
                >
                  <RotateCcw className="w-4 h-4 mr-1" /> Reenviar Orçamento
                </Button>
              </Card>
            )}

            {podeGerenciarOrcamento && ehOrcamento(pedido.status) && (
              <Card className="p-4 sm:p-6 mb-6 space-y-3">
                <h2 className="font-semibold text-lg" style={{ color: "#1a365d" }}>
                  Orçamento
                </h2>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Button
                    className="w-full sm:w-auto min-h-12 sm:min-h-10"
                    style={{ backgroundColor: "#25D366", color: "#fff" }}
                    onClick={() => abrirOrcamento(pedido)}
                  >
                    <MessageCircle className="w-4 h-4 mr-1" /> Gerar Orçamento para WhatsApp
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full sm:w-auto min-h-12 sm:min-h-10"
                    onClick={() => exportarOrcamentoPDF(pedido, cliente)}
                  >
                    <FileDown className="w-4 h-4 mr-1" /> Exportar Orçamento (PDF)
                  </Button>
                  {ehEditavel(pedido.status) && (
                    <Button
                      variant="outline"
                      className="w-full sm:w-auto min-h-12 sm:min-h-10"
                      onClick={() =>
                        navigate({ to: "/pedidos/$id/editar", params: { id: pedido.id } })
                      }
                    >
                      <Pencil className="w-4 h-4 mr-1" /> Editar Orçamento
                    </Button>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Button
                    className="w-full sm:w-auto min-h-12 sm:min-h-10 bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() =>
                      mudarStatus(
                        pedido,
                        { status: "em_producao", kanban: "criado" },
                        "Orçamento aprovado pelo cliente",
                        "Pedido aprovado e enviado ao Kanban",
                      )
                    }
                  >
                    <CheckCircle2 className="w-4 h-4 mr-1" /> Marcar como Aprovado pelo Cliente
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full sm:w-auto min-h-12 sm:min-h-10 border-red-300 text-red-700"
                    onClick={() =>
                      mudarStatus(
                        pedido,
                        { status: "orcamento_reprovado" },
                        "Orçamento reprovado pelo cliente",
                        "Orçamento marcado como reprovado",
                      )
                    }
                  >
                    <XCircle className="w-4 h-4 mr-1" /> Marcar como Reprovado pelo Cliente
                  </Button>
                </div>
              </Card>
            )}

            <Card className="p-6 mb-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold text-lg" style={{ color: "#1a365d" }}>
                  Cliente
                </h2>
                {cliente && podeVerCliente && (
                  <Link
                    to="/clientes/$id"
                    params={{ id: cliente.id }}
                    className="text-xs underline text-muted-foreground"
                  >
                    Editar na página de Clientes
                  </Link>
                )}
              </div>
              {!cliente ? (
                <p className="text-sm text-muted-foreground">Cliente não localizado na base.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <Campo label="Nome / Razão Social" valor={cliente.nome} />
                  <Campo
                    label={cliente.tipo === "PF" ? "CPF" : "CNPJ"}
                    valor={cliente.tipo === "PF" ? cliente.cpf : cliente.cnpj}
                  />
                  <Campo label="Telefone" valor={cliente.telefone} />
                  {cliente.tipo === "PF" && <Campo label="CEP" valor={cliente.cep} />}
                  {cliente.tipo === "PF" && <Campo label="Número" valor={cliente.numero} />}
                  {cliente.tipo === "PF" && (
                    <Campo
                      label="Data de nascimento"
                      valor={
                        cliente.dataNascimento &&
                        new Date(cliente.dataNascimento).toLocaleDateString("pt-BR")
                      }
                    />
                  )}
                  {cliente.tipo === "PJ" && <Campo label="Estado" valor={cliente.estado} />}
                </div>
              )}
              <p className="text-xs text-muted-foreground mt-3">
                Os dados do cliente não são editáveis nesta tela.
              </p>
            </Card>

            <Card className="p-6 mb-6 space-y-5">
              <h2 className="font-semibold text-lg" style={{ color: "#1a365d" }}>
                Arquivos
              </h2>
              <PastaCliente url={pedido.pastaClienteUrl} />
              <ArquivosPedido
                pedidoId={pedido.id}
                categoria="cliente"
                titulo="Arquivos do Cliente"
                usuarioNome={user.nome}
                usuarioId={user.id}
              />
              <div className="border-t pt-5">
                <ArquivosPedido
                  pedidoId={pedido.id}
                  categoria="producao"
                  titulo="Arquivos de Produção"
                  usuarioNome={user.nome}
                  usuarioId={user.id}
                  comTipo
                />
              </div>
            </Card>

            <Card className="p-6 mb-6">
              <h2 className="font-semibold text-lg mb-3" style={{ color: "#1a365d" }}>
                Pedido
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <Campo label="Quantidade" valor={String(pedido.quantidade)} />
                <Campo label="Tipo de malha" valor={pedido.tipoMalha} />
                <Campo label="Cor" valor={pedido.cor} />
                <Campo label="Prioridade" valor={PRIORIDADE_LABEL[pedido.prioridade ?? "normal"]} />
                <div className="md:col-span-2">
                  <p className="text-xs text-muted-foreground mb-1">Grade de tamanhos</p>
                  <GradeResumo grade={pedido.grade} />
                  {!(pedido.grade ?? []).length && (
                    <p className="font-medium">{pedido.tamanhos || "-"}</p>
                  )}
                </div>
                <div className="md:col-span-2">
                  <p className="text-xs text-muted-foreground mb-1">Personalização</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(pedido.personalizacoes ?? []).map((t) => (
                      <span
                        key={t}
                        className={cn(
                          "text-[11px] font-bold px-2 py-0.5 rounded-full",
                          badgePersonalizacao(t),
                        )}
                      >
                        {labelPersonalizacao(t)}
                      </span>
                    ))}
                  </div>
                  {pedido.ordemAplicacao && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Ordem de aplicação: {pedido.ordemAplicacao}
                    </p>
                  )}
                </div>
                {(pedido.personalizacoes ?? []).includes("Pedrarias") && (
                  <>
                    <Campo label="Fornecedor de pedrarias" valor={pedido.pedrariasFornecedor} />
                    <Campo
                      label="Pedrarias: envio / retorno"
                      valor={`${pedido.pedrariasEnvio ? new Date(`${pedido.pedrariasEnvio}T12:00:00`).toLocaleDateString("pt-BR") : "-"} → ${pedido.pedrariasRetorno ? new Date(`${pedido.pedrariasRetorno}T12:00:00`).toLocaleDateString("pt-BR") : "pendente"}`}
                    />
                  </>
                )}
                {podeVerValores && (
                  <Campo label="Valor unitário" valor={formatMoeda(pedido.valorUnitario ?? 0)} />
                )}
                {podeVerValores && (
                  <Campo label="Valor total" valor={formatMoeda(pedido.valorTotal ?? 0)} />
                )}
                {podeVerValores && temDesconto(pedido) && (
                  <Campo
                    label="Desconto"
                    valor={`- ${formatMoeda((pedido.valorTotal ?? 0) - valorFinalPedido(pedido))}`}
                  />
                )}
                {podeVerValores && (
                  <Campo label="Valor final" valor={formatMoeda(valorFinalPedido(pedido))} />
                )}
                {podeVerValores && pedido.descontoAprovacao === "pendente" && (
                  <div className="md:col-span-2 text-sm font-semibold text-amber-700">
                    Aguardando aprovação do proprietário (desconto acima de 10%)
                  </div>
                )}
                <div className="md:col-span-2">
                  <Campo label="Desenho" valor={pedido.desenho} />
                </div>
                {pedido.imagem && (
                  <img
                    src={pedido.imagem}
                    alt="Referência do desenho do pedido"
                    className="md:col-span-2 max-h-48 rounded border"
                  />
                )}
              </div>
            </Card>

            {podeVerValores && (
              <ControlePagamento pedido={pedido} usuario={user} onAtualizado={atualizar} />
            )}

            <Card className="p-6">
              <h2 className="font-semibold text-lg mb-3" style={{ color: "#1a365d" }}>
                Envio
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <Campo label="Forma de envio" valor={pedido.formaEnvio} />
                <Campo
                  label="Data de entrega"
                  valor={
                    pedido.prazoEntrega
                      ? new Date(pedido.prazoEntrega).toLocaleDateString("pt-BR")
                      : "-"
                  }
                />
                {podeVerValores && (
                  <Campo label="Forma de pagamento" valor={pedido.formaPagamento} />
                )}
                {podeVerValores && (
                  <Campo label="Condição de pagamento" valor={pedido.condicaoPagamento} />
                )}
                <Campo label="Vendedor" valor={pedido.vendedorNome} />
                {pedido.transportadora && (
                  <Campo label="Empresa de transporte" valor={pedido.transportadora} />
                )}
                {pedido.rastreamento && (
                  <div>
                    <p className="text-xs text-muted-foreground">Rastreamento</p>
                    {linkRastreio(pedido) ? (
                      <a
                        href={linkRastreio(pedido)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium underline text-primary"
                      >
                        {pedido.rastreamento}
                      </a>
                    ) : (
                      <p className="font-medium">{pedido.rastreamento}</p>
                    )}
                  </div>
                )}
                {pedido.dataEnvio && (
                  <Campo
                    label="Data de envio"
                    valor={new Date(`${pedido.dataEnvio}T12:00:00`).toLocaleDateString("pt-BR")}
                  />
                )}
                {pedido.embalagem && <Campo label="Embalagem" valor={pedido.embalagem} />}
                {pedido.dataEntrega && (
                  <Campo
                    label="Entrega confirmada"
                    valor={new Date(`${pedido.dataEntrega}T12:00:00`).toLocaleDateString("pt-BR")}
                  />
                )}
                {pedido.observacoesExpedicao && (
                  <div className="md:col-span-2">
                    <Campo label="Observações de expedição" valor={pedido.observacoesExpedicao} />
                  </div>
                )}
              </div>
              {pedido.observacoesEnvio && (
                <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <div className="flex items-center gap-1 font-semibold mb-1">
                    <StickyNote className="w-4 h-4" /> Observações de envio
                  </div>
                  <p className="whitespace-pre-wrap">{pedido.observacoesEnvio}</p>
                </div>
              )}
            </Card>

            {(pedido.historico?.length ?? 0) > 0 && (
              <Card className="p-4 sm:p-6 mt-6">
                <h2 className="font-semibold text-lg mb-3" style={{ color: "#1a365d" }}>
                  Histórico
                </h2>
                <ul className="space-y-2 text-sm">
                  {pedido.historico!.map((h, i) => (
                    <li key={i} className="flex flex-col sm:flex-row sm:gap-2">
                      <span className="text-xs text-muted-foreground">
                        {new Date(h.data).toLocaleString("pt-BR")}
                      </span>
                      <span>
                        {h.evento}
                        {h.usuario ? ` — ${h.usuario}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card className="p-4 sm:p-6 mt-6">
              <Tabs defaultValue="notas">
                <TabsList>
                  <TabsTrigger value="notas" className="min-h-11 sm:min-h-9">
                    Notas Internas
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="notas" className="mt-4">
                  <NotasInternas pedido={pedido} usuario={user} />
                </TabsContent>
              </Tabs>
            </Card>
          </>
        )}

        <Dialog open={modal} onOpenChange={setModal}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Orçamento para WhatsApp</DialogTitle>
            </DialogHeader>
            <Textarea readOnly value={texto} rows={14} className="text-xs font-mono" />
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="outline"
                className="w-full sm:w-auto min-h-12 sm:min-h-10"
                onClick={copiar}
              >
                <Copy className="w-4 h-4 mr-1" /> Copiar texto
              </Button>
              <Button
                variant="outline"
                className="w-full sm:w-auto min-h-12 sm:min-h-10"
                onClick={() => pedido && exportarOrcamentoPDF(pedido, cliente)}
              >
                <FileDown className="w-4 h-4 mr-1" /> Exportar PDF
              </Button>
              <Button
                className="w-full sm:w-auto min-h-12 sm:min-h-10"
                style={{ backgroundColor: "#25D366", color: "#fff" }}
                onClick={() => pedido && enviarWhats(pedido)}
              >
                <MessageCircle className="w-4 h-4 mr-1" /> Abrir no WhatsApp
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}

function Campo({ label, valor }: { label: string; valor?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium whitespace-pre-wrap">{valor || "-"}</p>
    </div>
  );
}
