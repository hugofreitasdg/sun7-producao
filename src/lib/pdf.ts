import { jsPDF } from "jspdf";
import type { Cliente, Pedido } from "./types";
import { formatMoeda } from "./masks";
import { VALIDADE_DIAS } from "./orcamento";
import { valorFinalPedido } from "./regras";

const NAVY = [26, 54, 93] as const;
const ORANGE = [232, 93, 47] as const;

const dataBR = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "-");

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "") || "Cliente";

export function exportarOrcamentoPDF(p: Pedido, cliente?: Cliente) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;
  let y = 56;

  // Cabeçalho
  doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.rect(0, 0, W, 84, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text("GRUPO SUN7", W / 2, 42, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("Central de Produção", W / 2, 62, { align: "center" });

  y = 120;
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(`Orçamento #${p.codigo}`, M, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  doc.text(`Emitido em ${dataBR(p.createdAt)}`, W - M, y, { align: "right" });
  y += 24;

  const secao = (titulo: string) => {
    if (y > 720) {
      doc.addPage();
      y = 60;
    }
    doc.setDrawColor(220, 220, 220);
    doc.line(M, y, W - M, y);
    y += 18;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(titulo, M, y);
    y += 16;
  };

  const linha = (label: string, valor: string) => {
    if (y > 780) {
      doc.addPage();
      y = 60;
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(110, 110, 110);
    doc.text(label, M, y);
    doc.setTextColor(30, 30, 30);
    const texto = doc.splitTextToSize(valor || "-", W - M - 200);
    doc.text(texto, M + 150, y);
    y += 14 * texto.length;
  };

  secao("DADOS DO CLIENTE");
  linha("Nome / Razão social", cliente?.nome ?? "-");
  linha(
    cliente?.tipo === "PJ" ? "CNPJ" : "CPF",
    (cliente?.tipo === "PJ" ? cliente?.cnpj : cliente?.cpf) ?? "-",
  );
  linha("Telefone", cliente?.telefone ?? "-");
  y += 8;

  secao("DETALHES DO PEDIDO");
  linha("Modelo / Malha", p.tipoMalha);
  linha("Cor", p.cor);
  linha("Quantidade", `${p.quantidade} peças`);
  linha("Tamanhos", p.tamanhos);
  linha("Personalização", p.personalizacao === "Silk" ? "Silk Screen" : "DTF");
  linha("Pedrarias", p.pedrarias === "Sim" ? "Sim" : "Não");
  linha("Desenho", p.desenho);
  y += 8;

  // Valores em destaque
  if (y > 690) {
    doc.addPage();
    y = 60;
  }
  doc.setFillColor(248, 240, 235);
  doc.rect(M, y, W - M * 2, 62, "F");
  doc.setTextColor(110, 110, 110);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Valor unitário", M + 16, y + 24);
  doc.text(
    valorFinalPedido(p) < (p.valorTotal ?? 0) ? "Valor final (com desconto)" : "Valor total",
    W - M - 16,
    y + 24,
    { align: "right" },
  );
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(formatMoeda(p.valorUnitario ?? 0), M + 16, y + 46);
  doc.setTextColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.setFontSize(18);
  doc.text(formatMoeda(valorFinalPedido(p)), W - M - 16, y + 46, { align: "right" });
  y += 86;

  secao("ENTREGA E PAGAMENTO");
  linha("Data de entrega", dataBR(p.prazoEntrega));
  linha("Forma de envio", p.formaEnvio);
  linha("Forma de pagamento", p.formaPagamento);
  if (p.observacoesEnvio?.trim()) linha("Observações", p.observacoesEnvio.trim());

  y += 24;
  if (y > 760) {
    doc.addPage();
    y = 60;
  }
  doc.setDrawColor(220, 220, 220);
  doc.line(M, y, W - M, y);
  y += 18;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(10);
  doc.setTextColor(110, 110, 110);
  doc.text(
    `Orçamento válido por ${VALIDADE_DIAS} dias. Para aprovar, entre em contato.`,
    W / 2,
    y,
    { align: "center" },
  );

  doc.save(`Orcamento_${slug(p.codigo)}_${slug(cliente?.nome ?? "Cliente")}.pdf`);
}
