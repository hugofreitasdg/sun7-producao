import type { Cliente, Pedido, PedidoStatus } from "./types";
import { formatMoeda } from "./masks";
import { descontoEmReais, valorFinalPedido } from "./regras";

export const STATUS_LABEL: Record<PedidoStatus, string> = {
  orcamento: "Orçamento",
  orcamento_enviado: "Enviado",
  orcamento_reprovado: "Reprovado",
  orcamento_expirado: "Expirado",
  em_producao: "Em Produção",
  entregue: "Aprovado",
  concluido: "Concluído",
  arquivado: "Arquivado",
};

export const STATUS_CLASS: Record<PedidoStatus, string> = {
  orcamento: "bg-slate-200 text-slate-800",
  orcamento_enviado: "bg-blue-100 text-blue-800",
  orcamento_reprovado: "bg-red-100 text-red-700",
  orcamento_expirado: "bg-slate-300 text-slate-600",
  em_producao: "bg-amber-100 text-amber-800",
  entregue: "bg-emerald-100 text-emerald-800",
  concluido: "bg-emerald-600 text-white",
  arquivado: "bg-slate-400 text-white",
};

/** Dias de validade de um orçamento enviado. */
export const VALIDADE_DIAS = 7;

export const ehOrcamento = (s: PedidoStatus) =>
  s === "orcamento" ||
  s === "orcamento_enviado" ||
  s === "orcamento_reprovado" ||
  s === "orcamento_expirado";

export const ehEditavel = (s: PedidoStatus) =>
  s === "orcamento" ||
  s === "orcamento_enviado" ||
  s === "orcamento_reprovado" ||
  s === "orcamento_expirado";

/** Data de expiração (envio ou criação + 7 dias). */
export function dataExpiracao(p: Pedido): Date | undefined {
  const base = p.orcamentoEnviadoEm ?? p.createdAt;
  if (!base) return undefined;
  const d = new Date(base);
  d.setDate(d.getDate() + VALIDADE_DIAS);
  return d;
}

/** Dias restantes até expirar (negativo = já expirou). */
export function diasParaExpirar(p: Pedido): number | undefined {
  const exp = dataExpiracao(p);
  if (!exp) return undefined;
  return Math.ceil((exp.getTime() - Date.now()) / 86400000);
}

export function estaExpirado(p: Pedido): boolean {
  if (p.status === "orcamento_expirado") return true;
  if (p.status !== "orcamento_enviado" && p.status !== "orcamento") return false;
  const dias = diasParaExpirar(p);
  return dias !== undefined && dias <= 0;
}

export function expiraEmBreve(p: Pedido): boolean {
  if (p.status !== "orcamento_enviado" && p.status !== "orcamento") return false;
  const dias = diasParaExpirar(p);
  return dias !== undefined && dias > 0 && dias <= 2;
}

const dataBR = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "-");

export function gerarTextoOrcamento(p: Pedido, cliente?: Cliente): string {
  const linhas = [
    "*GRUPO SUN7*",
    "",
    `Orçamento #${p.codigo}`,
    `*Cliente:* ${cliente?.nome ?? p.nome ?? "-"}`,
    `*Data:* ${dataBR(p.createdAt)}`,
    "",
    "*DETALHES DO PEDIDO:*",
    `- Modelo/Malha: ${p.tipoMalha || "-"}`,
    `- Cor: ${p.cor || "-"}`,
    `- Quantidade: ${p.quantidade} peças`,
    `- Tamanhos: ${p.tamanhos || "-"}`,
    `- Personalização: ${p.personalizacao === "Silk" ? "Silk Screen" : "DTF"}`,
    `- Pedrarias: ${p.pedrarias === "Sim" ? "Sim" : "Não"}`,
    `- Desenho: ${p.desenho || "-"}`,
    "",
    "*VALORES:*",
    `- Valor unitário: ${formatMoeda(p.valorUnitario ?? 0)}`,
    `- Valor total: ${formatMoeda(p.valorTotal ?? 0)}`,
  ];

  const desc = descontoEmReais(p.valorTotal ?? 0, p.desconto ?? 0, p.descontoTipo ?? "valor");
  if (desc > 0) linhas.push(`- Desconto: -${formatMoeda(desc)}`);
  linhas.push(`- *Valor final: ${formatMoeda(valorFinalPedido(p))}*`);

  linhas.push(
    "",
    `*PRAZO DE ENTREGA:* ${p.prazoEntrega ? dataBR(p.prazoEntrega) : "-"}`,
    `*FORMA DE ENVIO:* ${p.formaEnvio || "-"}`,
    `*FORMA DE PAGAMENTO:* ${p.formaPagamento || "-"}`,
  );

  if (p.observacoesEnvio?.trim()) {
    linhas.push(`*Observações:* ${p.observacoesEnvio.trim()}`);
  }

  linhas.push(
    "",
    `Orçamento válido por ${VALIDADE_DIAS} dias.`,
    "Para aprovar, responda esta mensagem confirmando.",
  );

  return linhas.join("\n");
}

export function linkWhatsApp(telefone: string | undefined, texto: string): string {
  const num = (telefone ?? "").replace(/\D/g, "");
  const dest = num ? (num.length > 11 ? num : `55${num}`) : "";
  return `https://wa.me/${dest}?text=${encodeURIComponent(texto)}`;
}
