import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getClientes, getPedidoById, notificar, registrarHistorico } from "@/lib/storage";
import { PedidoForm } from "@/components/PedidoForm";
import { ehEditavel } from "@/lib/orcamento";
import { gerarTextoOrcamento, linkWhatsApp } from "@/lib/orcamento";
import { exportarOrcamentoPDF } from "@/lib/pdf";
import type { Cliente, Pedido } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";

export const Route = createFileRoute("/pedidos/$id/editar")({
  head: () => ({
    meta: [
      { title: "Editar Orçamento — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Edite valores, prazos e observações de um orçamento do Grupo Sun7 e reenvie ao cliente.",
      },
      { property: "og:title", content: "Editar Orçamento — Central de Produção Sun7" },
      { property: "og:description", content: "Edição de orçamento no Grupo Sun7." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EditarOrcamento,
});

function EditarOrcamento() {
  const { id } = Route.useParams();
  const user = useRequireAuth(["proprietario", "gerente", "vendedor"]);
  const navigate = useNavigate();
  const [pedido, setPedido] = useState<Pedido | undefined>();
  const [pronto, setPronto] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;
    getClientes()
      .catch(() => [])
      .then(() => getPedidoById(id))
      .then((p) => {
        if (!ativo) return;
        setPedido(p);
        setPronto(true);
      })
      .catch(() => {
        if (ativo) setPronto(true);
      });
    return () => {
      ativo = false;
    };
  }, [id]);

  if (!user) return null;

  const salvar = async (acao: string, dados: Partial<Pedido>, cliente?: Cliente) => {
    if (!pedido) return;
    const reenviar = acao === "reenviar" || acao === "whatsapp";
    setSalvando(true);
    try {
      const atualizado = await registrarHistorico(
        {
          ...pedido,
          ...dados,
          status: reenviar ? "orcamento_enviado" : pedido.status,
          orcamentoEnviadoEm: reenviar ? new Date().toISOString() : pedido.orcamentoEnviadoEm,
        } as Pedido,
        `Orçamento editado por ${user.nome} em ${new Date().toLocaleString("pt-BR")}`,
        user.nome,
      );
      toast.success(reenviar ? "Orçamento atualizado e pronto para reenvio" : "Alterações salvas");
      if (acao === "whatsapp") {
        window.open(
          linkWhatsApp(cliente?.telefone, gerarTextoOrcamento(atualizado, cliente)),
          "_blank",
          "noopener",
        );
      }
      if (acao === "pdf") exportarOrcamentoPDF(atualizado, cliente);
      if (dados.descontoAprovacao === "pendente" && pedido.descontoAprovacao !== "pendente") {
        await notificar({
          perfilDestino: "proprietario",
          pedidoId: pedido.id,
          kind: "desconto_aprovacao",
          titulo: `Desconto acima de 10% no pedido ${pedido.codigo}`,
          corpo: `Solicitado por ${user.nome}. Aguardando aprovação.`,
        }).catch(() => undefined);
        toast.info("Desconto acima de 10%: aguardando aprovação do proprietário");
      }
      navigate({ to: "/pedidos/$id", params: { id }, search: acao === "reenviar" ? { orcamento: "1" } : {} });
    } catch {
      toast.error("Não foi possível salvar as alterações");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <AppShell>
      <div className="p-4 sm:p-8 max-w-4xl">
        <h1 className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
          Editar Orçamento {pedido?.codigo ?? ""}
        </h1>
        <p className="text-muted-foreground mb-6">Altere os dados e salve ou reenvie ao cliente</p>

        {!pronto ? (
          <Card className="p-8 text-center text-muted-foreground">Carregando…</Card>
        ) : !pedido ? (
          <Card className="p-8 text-center text-muted-foreground">Pedido não encontrado.</Card>
        ) : !ehEditavel(pedido.status) ? (
          <Card className="p-8 text-center text-muted-foreground">
            Este pedido já saiu da fase de orçamento e não pode mais ser editado por aqui.
          </Card>
        ) : (
          <PedidoForm
            usuario={user}
            inicial={pedido}
            salvando={salvando}
            onAcao={salvar}
            acoes={[
              { id: "salvar", label: "Salvar Alterações", variant: "outline", validar: true },
              {
                id: "whatsapp",
                label: "Gerar Orçamento para WhatsApp",
                variant: "outline",
                validar: true,
              },
              { id: "pdf", label: "Exportar Orçamento (PDF)", variant: "outline", validar: true },
              { id: "reenviar", label: "Salvar e Reenviar", validar: true, destaque: true },
            ]}
          />
        )}
      </div>
    </AppShell>
  );
}
