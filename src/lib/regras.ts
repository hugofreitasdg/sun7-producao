import type {
  ItemGrade,
  ModeloCamiseta,
  Pedido,
  Prioridade,
  StatusPagamento,
  TipoDesconto,
  TipoPersonalizacao,
} from "./types";

/* ---------------- Prioridade ---------------- */

export const PRIORIDADES: { key: Prioridade; label: string }[] = [
  { key: "normal", label: "Normal" },
  { key: "urgente", label: "Urgente" },
  { key: "express", label: "Express" },
];

export const PRIORIDADE_LABEL: Record<Prioridade, string> = {
  normal: "Normal",
  urgente: "URGENTE",
  express: "EXPRESS",
};

export const PRIORIDADE_BADGE: Record<Prioridade, string> = {
  normal: "bg-slate-100 text-slate-700",
  urgente: "bg-red-600 text-white",
  express: "bg-orange-500 text-white",
};

export const PRIORIDADE_BORDA: Record<Prioridade, string> = {
  normal: "",
  urgente: "border-red-500 border-2",
  express: "border-orange-500 border-2",
};

const PESO: Record<Prioridade, number> = { express: 0, urgente: 1, normal: 2 };

/** Express no topo, depois Urgente, depois Normal (empate: prazo mais próximo). */
export function ordenarPorPrioridade(lista: Pedido[]): Pedido[] {
  return [...lista].sort((a, b) => {
    const d = PESO[a.prioridade ?? "normal"] - PESO[b.prioridade ?? "normal"];
    if (d !== 0) return d;
    return (a.prazoEntrega || "9999").localeCompare(b.prazoEntrega || "9999");
  });
}

/* ---------------- Pagamento ---------------- */

export const CONDICOES_PAGAMENTO = ["À vista", "50% entrada + 50% na entrega", "30 dias", "Outros"];

export const PAGAMENTO_LABEL: Record<StatusPagamento, string> = {
  pendente: "Pendente",
  parcial: "Parcial",
  pago: "Pago",
};

export const PAGAMENTO_BADGE: Record<StatusPagamento, string> = {
  pendente: "bg-red-100 text-red-700",
  parcial: "bg-yellow-100 text-yellow-800",
  pago: "bg-emerald-100 text-emerald-800",
};

export function calcularStatusPagamento(recebido: number, total: number): StatusPagamento {
  if (recebido <= 0) return "pendente";
  if (total > 0 && recebido >= total) return "pago";
  return "parcial";
}

/* ---------------- Desconto ---------------- */

export const LIMITE_DESCONTO_VENDEDOR = 10;

export const TIPOS_DESCONTO: { key: TipoDesconto; label: string }[] = [
  { key: "valor", label: "R$" },
  { key: "percentual", label: "%" },
];

/** Desconto em reais, independente do tipo escolhido. */
export function descontoEmReais(total: number, desconto: number, tipo: TipoDesconto): number {
  const d = Number(desconto) || 0;
  if (d <= 0) return 0;
  const bruto = tipo === "percentual" ? (total * d) / 100 : d;
  return Math.min(Math.max(bruto, 0), Math.max(total, 0));
}

export function calcularValorFinal(total: number, desconto: number, tipo: TipoDesconto): number {
  return Math.max(total - descontoEmReais(total, desconto, tipo), 0);
}

export function percentualDesconto(total: number, desconto: number, tipo: TipoDesconto): number {
  if (total <= 0) return 0;
  return (descontoEmReais(total, desconto, tipo) / total) * 100;
}

/** Desconto acima de 10% exige aprovação do proprietário. */
export function precisaAprovacaoDesconto(
  total: number,
  desconto: number,
  tipo: TipoDesconto,
): boolean {
  return percentualDesconto(total, desconto, tipo) > LIMITE_DESCONTO_VENDEDOR + 0.0001;
}

export function temDesconto(p: Pedido): boolean {
  return descontoEmReais(p.valorTotal ?? 0, p.desconto ?? 0, p.descontoTipo ?? "valor") > 0;
}

/** Valor cobrado do cliente (total menos desconto). */
export function valorFinalPedido(p: Pedido): number {
  const calc = calcularValorFinal(p.valorTotal ?? 0, p.desconto ?? 0, p.descontoTipo ?? "valor");
  return calc || (p.valorFinal ?? p.valorTotal ?? 0);
}

/** Somente gestão e vendas veem valores (R$), desconto e status de pagamento. */
export function podeVerFinanceiro(role?: string): boolean {
  return role === "proprietario" || role === "gerente" || role === "vendedor";
}

/* ---------------- Grade de tamanhos ---------------- */

export const TAMANHOS_PADRAO = ["PP", "P", "M", "G", "GG", "XGG"];

export const MODELOS_CAMISETA: { key: ModeloCamiseta; label: string; descricao: string }[] = [
  { key: "Camiseta", label: "Camiseta", descricao: "Modelo unissex / tradicional" },
  { key: "Baby Look", label: "Baby Look", descricao: "Modelo feminino ajustado" },
];

export const TAMANHOS_CAMISETA = ["PP", "P", "M", "G", "GG", "G1", "G2", "G3", "G4"];
export const TAMANHOS_BABY_LOOK = ["PP", "P", "M", "G", "GG"];

export const MODELO_BADGE: Record<ModeloCamiseta, string> = {
  Camiseta: "bg-blue-600 text-white",
  "Baby Look": "bg-pink-500 text-white",
};

/** Tamanhos disponíveis para o modelo escolhido. */
export function tamanhosDoModelo(modelo?: ModeloCamiseta): string[] {
  return modelo === "Baby Look" ? TAMANHOS_BABY_LOOK : TAMANHOS_CAMISETA;
}

/** Modelos presentes na grade do pedido (na ordem em que aparecem). */
export function modelosDoPedido(grade?: ItemGrade[]): ModeloCamiseta[] {
  const out: ModeloCamiseta[] = [];
  (grade ?? []).forEach((g) => {
    if ((Number(g.qtd) || 0) <= 0) return;
    const m = g.modelo ?? "Camiseta";
    if (!out.includes(m)) out.push(m);
  });
  return out;
}

/** Itens da grade de um modelo específico. */
export function gradeDoModelo(grade: ItemGrade[] | undefined, modelo: ModeloCamiseta): ItemGrade[] {
  return (grade ?? []).filter((g) => (g.modelo ?? "Camiseta") === modelo);
}

export function totalGrade(grade?: ItemGrade[]): number {
  return (grade ?? []).reduce((s, i) => s + (Number(i.qtd) || 0), 0);
}

export function gradeTexto(grade?: ItemGrade[]): string {
  const itens = (grade ?? []).filter((i) => (Number(i.qtd) || 0) > 0);
  if (!itens.length) return "";
  return itens.map((i) => `${i.qtd} ${i.tamanho}`).join(" · ");
}

/** Converte o texto livre antigo em grade quando possível (ex: "10 P, 5 M"). */
export function gradeDeTexto(texto?: string): ItemGrade[] {
  if (!texto) return [];
  const itens: ItemGrade[] = [];
  texto.split(/[,;]+/).forEach((parte) => {
    const m = parte.trim().match(/^(\d+)\s*x?\s*([A-Za-zÀ-ÿ0-9]+)$/);
    if (m) itens.push({ tamanho: m[2].toUpperCase(), qtd: Number(m[1]) });
  });
  return itens;
}

/* ---------------- Personalizações ---------------- */

export const PERSONALIZACOES: { key: TipoPersonalizacao; label: string; badge: string }[] = [
  { key: "DTF", label: "DTF", badge: "bg-blue-600 text-white" },
  { key: "Silk", label: "Silk Screen", badge: "bg-purple-600 text-white" },
  { key: "Pedrarias", label: "Pedrarias", badge: "bg-amber-500 text-white" },
  { key: "Prensa", label: "Prensa Térmica", badge: "bg-slate-700 text-white" },
];

export function badgePersonalizacao(t: TipoPersonalizacao): string {
  return PERSONALIZACOES.find((p) => p.key === t)?.badge ?? "bg-slate-500 text-white";
}

export function labelPersonalizacao(t: TipoPersonalizacao): string {
  return t === "Silk"
    ? "SILK"
    : t === "Pedrarias"
      ? "PEDRARIAS"
      : t === "Prensa"
        ? "PRENSA"
        : "DTF";
}

export function temPersonalizacao(p: Pedido, t: TipoPersonalizacao): boolean {
  return (p.personalizacoes ?? []).includes(t);
}

/* ---------------- Retrabalho ---------------- */

export const MOTIVOS_RETRABALHO = [
  "Defeito de costura",
  "Defeito de personalização",
  "Quantidade incorreta",
  "Problema de tecido",
  "Outros",
];

export const DESTINOS_RETRABALHO = ["Costureira", "Alexandre", "Manuel", "Corte externo"];

/** Etapa do Kanban de destino do retrabalho. */
export function etapaRetrabalho(destino: string): Pedido["kanban"] {
  switch (destino) {
    case "Costureira":
      return "faccao";
    case "Alexandre":
      return "personalizacao";
    case "Manuel":
      return "prensa_termica";
    default:
      return "corte";
  }
}

/* ---------------- Pedrarias externas ---------------- */

function somaDiasUteis(iso: string, dias: number): Date {
  const d = new Date(`${iso}T12:00:00`);
  let restantes = dias;
  while (restantes > 0) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) restantes -= 1;
  }
  return d;
}

/** true se as pedrarias foram enviadas há mais de 5 dias úteis e ainda não retornaram. */
export function pedrariasAtrasadas(p: Pedido): boolean {
  if (!p.pedrariasEnvio || p.pedrariasRetorno) return false;
  return somaDiasUteis(p.pedrariasEnvio, 5).getTime() < Date.now();
}

export function pedrariasPendentes(p: Pedido): boolean {
  return temPersonalizacao(p, "Pedrarias") && !p.pedrariasRetorno;
}

/* ---------------- Prazo ---------------- */

export function horasAteEntrega(prazo?: string): number {
  if (!prazo) return Infinity;
  return (new Date(`${prazo}T23:59:59`).getTime() - Date.now()) / 36e5;
}

export function atrasado(p: Pedido): boolean {
  return horasAteEntrega(p.prazoEntrega) < 0;
}

/** Entrega hoje ou vencida e pedido ainda não concluído. */
export function entregaAtrasada(p: Pedido): boolean {
  if (!p.prazoEntrega) return false;
  if (p.status === "concluido" || p.status === "arquivado") return false;
  return horasAteEntrega(p.prazoEntrega) <= 24;
}

/** Faltam 2 dias ou menos para a data de entrega (e não está atrasado). */
export function entregaProxima(p: Pedido): boolean {
  if (!p.prazoEntrega || entregaAtrasada(p)) return false;
  if (p.status === "concluido" || p.status === "arquivado") return false;
  return horasAteEntrega(p.prazoEntrega) <= 48;
}

/* ---------------- Expedição ---------------- */

export const TRANSPORTADORAS = ["Própria", "Correios", "JadLog", "Outros"];

export function embalagemSugerida(p: Pedido): string {
  return p.prioridade === "normal" ? "Caixa Preta (normal)" : "Caixa Vermelha (urgente)";
}

export function linkRastreio(p: Pedido): string | undefined {
  if (p.transportadora !== "Correios" || !p.rastreamento) return undefined;
  return `https://www.correios.com.br/rastreamento?objeto=${encodeURIComponent(p.rastreamento)}`;
}

export function textoFollowUp(p: Pedido, cliente?: string): string {
  return `Olá ${cliente ?? "cliente"}, seu pedido #${p.codigo} foi enviado! Obrigado pela confiança. — Grupo Sun7`;
}

/** Concluídos há mais de 90 dias devem ser arquivados. */
export function deveArquivar(p: Pedido): boolean {
  if (p.status !== "concluido" || !p.concluidoEm) return false;
  return Date.now() - new Date(p.concluidoEm).getTime() > 90 * 86400000;
}
