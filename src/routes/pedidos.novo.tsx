import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getClientes, getPedidoById, notificar, savePedido } from "@/lib/storage";
import { PedidoForm } from "@/components/PedidoForm";
import type { Cliente, Pedido } from "@/lib/types";
import { gerarTextoOrcamento, linkWhatsApp } from "@/lib/orcamento";
import { exportarOrcamentoPDF } from "@/lib/pdf";
import { toast } from "sonner";

export const Route = createFileRoute("/pedidos/novo")({
  validateSearch: (search: Record<string, unknown>): { duplicar?: string } => ({
    duplicar: typeof search.duplicar === "string" ? search.duplicar : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Novo Pedido — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Cadastre um novo pedido personalizado do Grupo Sun7 com valores, prazos e arquivos do cliente.",
      },
      { property: "og:title", content: "Novo Pedido — Central de Produção Sun7" },
      { property: "og:description", content: "Cadastro de pedido personalizado no Grupo Sun7." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NovoPedido,
});

function NovoPedido() {
  const user = useRequireAuth(["proprietario", "vendedor"]);
  const navigate = useNavigate();
  const { duplicar } = Route.useSearch();
  const [salvando, setSalvando] = useState(false);
  const [base, setBase] = useState<Pedido | undefined>();
  const [pronto, setPronto] = useState(!duplicar);

  useEffect(() => {
    if (!duplicar) return;
    let ativo = true;
    getClientes()
      .catch(() => [])
      .then(() => getPedidoById(duplicar))
      .then((p) => {
        if (!ativo) return;
        if (p)
          setBase({
            ...p,
            id: "",
            codigo: "",
            status: "orcamento",
            kanban: "criado",
            prazoEntrega: "",
            pedrariasEnvio: undefined,
            pedrariasRetorno: undefined,
            dataPagamento: undefined,
            dataEnvio: undefined,
            dataEntrega: undefined,
            concluidoEm: undefined,
            orcamentoEnviadoEm: undefined,
            followUpEnviadoEm: undefined,
            historico: [],
          });
        setPronto(true);
      })
      .catch(() => {
        if (ativo) setPronto(true);
      });
    return () => {
      ativo = false;
    };
  }, [duplicar]);

  if (!user) return null;
  if (!pronto) return null;

  const salvar = async (id: string, dados: Partial<Pedido>, cliente?: Cliente) => {
    const status: Pedido["status"] =
      id === "finalizar" ? "em_producao" : id === "whatsapp" ? "orcamento_enviado" : "orcamento";
    setSalvando(true);
    try {
      const salvo = await savePedido({
        ...dados,
        status,
        kanban: status === "em_producao" ? "aprovacao_arte" : "criado",
        ...(id === "whatsapp" ? { orcamentoEnviadoEm: new Date().toISOString() } : {}),
      });
      if (dados.descontoAprovacao === "pendente") {
        await notificar({
          perfilDestino: "proprietario",
          pedidoId: salvo.id,
          kind: "desconto_aprovacao",
          titulo: `Desconto acima de 10% no pedido ${salvo.codigo}`,
          corpo: `Solicitado por ${dados.vendedorNome ?? user.nome}. Aguardando aprovação.`,
        }).catch(() => undefined);
        toast.info("Desconto acima de 10%: aguardando aprovação do proprietário");
      }
      if (status === "em_producao") {
        toast.success("Pedido enviado para produção!");
        navigate({ to: "/kanban" });
      } else if (id === "whatsapp") {
        const texto = gerarTextoOrcamento(salvo, cliente);
        window.open(linkWhatsApp(cliente?.telefone, texto), "_blank", "noopener");
        toast.success(`Orçamento ${salvo.codigo} salvo e enviado por WhatsApp`);
        navigate({ to: "/pedidos/$id", params: { id: salvo.id } });
      } else if (id === "pdf") {
        exportarOrcamentoPDF(salvo, cliente);
        toast.success(`Orçamento ${salvo.codigo} salvo e PDF gerado`);
        navigate({ to: "/pedidos/$id", params: { id: salvo.id } });
      } else {
        toast.success("Orçamento salvo");
        navigate({ to: "/pedidos" });
      }
    } catch {
      toast.error("Não foi possível salvar o pedido");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <AppShell>
      <div className="p-4 sm:p-8 max-w-4xl">
        <h1 className="text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
          {duplicar ? "Duplicar Pedido" : "Novo Pedido"}
        </h1>
        <p className="text-muted-foreground mb-6">
          {duplicar
            ? "Cópia do pedido — revise os dados e a data de entrega antes de salvar"
            : "Cadastro de pedido personalizado"}
        </p>
        <PedidoForm
          usuario={user}
          inicial={base}
          salvando={salvando}
          onAcao={salvar}
          acoes={[
            { id: "orcamento", label: "Salvar como orçamento", variant: "outline" },
            {
              id: "whatsapp",
              label: "Gerar Orçamento para WhatsApp",
              variant: "outline",
              validar: true,
            },
            {
              id: "pdf",
              label: "Exportar Orçamento (PDF)",
              variant: "outline",
              validar: true,
            },
            { id: "finalizar", label: "Finalizar pedido", validar: true, destaque: true },
          ]}
        />
      </div>
    </AppShell>
  );
}
