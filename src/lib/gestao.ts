import { supabase } from "@/integrations/supabase/client";
import type { Pedido, User } from "./types";
import { valorFinalPedido } from "./regras";

/* ============ Tipos ============ */

export interface ConfigComissao {
  id?: string;
  vendedorId: string;
  vendedorNome: string;
  percentual: number;
}

export interface ComissaoCalculada {
  pedidoId: string;
  codigo: string;
  vendedorId: string;
  vendedorNome: string;
  valorFinal: number;
  valorRecebido: number;
  percentual: number;
  comissao: number;
  status: "pago" | "pendente";
  data: string;
}

export type AcaoAuditoria =
  | "criar_pedido"
  | "editar_pedido"
  | "mover_kanban"
  | "aprovar_compra"
  | "rejeitar_qualidade"
  | "registrar_pagamento"
  | "duplicar_pedido"
  | "estoque"
  | "comissao";

export const ACOES_AUDITORIA: { key: AcaoAuditoria; label: string }[] = [
  { key: "criar_pedido", label: "Criar pedido" },
  { key: "editar_pedido", label: "Editar pedido" },
  { key: "mover_kanban", label: "Mover no Kanban" },
  { key: "aprovar_compra", label: "Aprovar compra" },
  { key: "rejeitar_qualidade", label: "Rejeitar qualidade" },
  { key: "registrar_pagamento", label: "Registrar pagamento" },
  { key: "duplicar_pedido", label: "Duplicar pedido" },
  { key: "estoque", label: "Estoque" },
  { key: "comissao", label: "Comissão" },
];

export interface RegistroAuditoria {
  id: string;
  usuarioId?: string;
  usuarioNome: string;
  acao: string;
  pedidoId?: string;
  pedidoCodigo?: string;
  detalhes?: string;
  createdAt: string;
}

export type UnidadeInsumo = "metro" | "unidade" | "kg";

export interface Insumo {
  id: string;
  tipo: string;
  nome: string;
  descricao?: string;
  unidade: UnidadeInsumo;
  quantidade: number;
  minimo: number;
}

export interface MovimentoInsumo {
  id: string;
  insumoId: string;
  pedidoId?: string;
  tipo: "entrada" | "reserva" | "ajuste";
  quantidade: number;
  observacoes?: string;
  autorNome?: string;
  createdAt: string;
}

export const UNIDADES: UnidadeInsumo[] = ["metro", "unidade", "kg"];

export const TIPOS_INSUMO = ["Malha", "Aviamento", "Tinta", "Filme DTF", "Pedraria", "Outros"];

/* ============ Auditoria ============ */

let usuarioAtual: User | null = null;

/** Guarda o usuário logado para preencher automaticamente o log de auditoria. */
export function setUsuarioAuditoria(u: User | null) {
  usuarioAtual = u;
}

export async function registrarAuditoria(entrada: {
  acao: AcaoAuditoria;
  pedidoId?: string;
  pedidoCodigo?: string;
  detalhes?: string;
  etapa?: string;
}): Promise<void> {
  const detalhes = [entrada.detalhes, entrada.etapa ? `[etapa:${entrada.etapa}]` : null]
    .filter(Boolean)
    .join(" ");
  await supabase
    .from("audit_log")
    .insert({
      user_name: usuarioAtual?.nome ?? "",
      action: entrada.acao,
      order_id: entrada.pedidoId ?? null,
      order_code: entrada.pedidoCodigo ?? null,
      details: detalhes || null,
    })
    .then(() => undefined, () => undefined);
}

export async function getAuditoria(limite = 200): Promise<RegistroAuditoria[]> {
  const { data, error } = await supabase
    .from("audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    usuarioId: (r.user_id as string) ?? undefined,
    usuarioNome: (r.user_name as string) ?? "",
    acao: r.action as string,
    pedidoId: (r.order_id as string) ?? undefined,
    pedidoCodigo: (r.order_code as string) ?? undefined,
    detalhes: (r.details as string) ?? undefined,
    createdAt: r.created_at as string,
  }));
}

export function rotuloAcao(acao: string): string {
  return ACOES_AUDITORIA.find((a) => a.key === acao)?.label ?? acao;
}

/** Tempo médio (em horas) que os pedidos ficam em cada etapa, a partir do log. */
export function tempoMedioPorEtapa(logs: RegistroAuditoria[]): Map<string, number[]> {
  const porPedido = new Map<string, RegistroAuditoria[]>();
  logs
    .filter((l) => l.pedidoId && /\[etapa:/.test(l.detalhes ?? ""))
    .forEach((l) => {
      const arr = porPedido.get(l.pedidoId!) ?? [];
      arr.push(l);
      porPedido.set(l.pedidoId!, arr);
    });
  const duracoes = new Map<string, number[]>();
  porPedido.forEach((lista) => {
    const ordenada = [...lista].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (let i = 0; i < ordenada.length - 1; i++) {
      const etapa = /\[etapa:([^\]]+)\]/.exec(ordenada[i].detalhes ?? "")?.[1];
      const proxima = /\[etapa:([^\]]+)\]/.exec(ordenada[i + 1].detalhes ?? "")?.[1];
      if (!etapa || etapa === proxima) continue;
      const horas =
        (new Date(ordenada[i + 1].createdAt).getTime() -
          new Date(ordenada[i].createdAt).getTime()) /
        36e5;
      if (horas <= 0) continue;
      duracoes.set(etapa, [...(duracoes.get(etapa) ?? []), horas]);
    }
  });
  return duracoes;
}

/* ============ Comissões ============ */

export const PERCENTUAL_PADRAO = 5;

export async function getConfigComissoes(): Promise<ConfigComissao[]> {
  const { data, error } = await supabase.from("commission_settings").select("*");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    vendedorId: r.user_id as string,
    vendedorNome: (r.salesperson_name as string) ?? "",
    percentual: Number(r.percent ?? PERCENTUAL_PADRAO),
  }));
}

export async function salvarConfigComissao(c: ConfigComissao): Promise<void> {
  const { error } = await supabase.from("commission_settings").upsert(
    {
      user_id: c.vendedorId,
      salesperson_name: c.vendedorNome,
      percent: c.percentual,
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
  await registrarAuditoria({
    acao: "comissao",
    detalhes: `Percentual de ${c.vendedorNome} definido em ${c.percentual}%`,
  });
}

/**
 * Comissão só é gerada com pagamento recebido:
 * pago = valor final × %, parcial = valor recebido × % (proporcional).
 */
export function calcularComissoes(
  pedidos: Pedido[],
  configs: ConfigComissao[],
): ComissaoCalculada[] {
  const porId = new Map(configs.map((c) => [c.vendedorId, c]));
  const porNome = new Map(configs.map((c) => [c.vendedorNome.toLowerCase(), c]));
  return pedidos
    .filter((p) => p.statusPagamento === "pago" || p.statusPagamento === "parcial")
    .map((p) => {
      const cfg =
        porId.get(p.vendedorId) ?? porNome.get((p.vendedorNome ?? "").toLowerCase()) ?? undefined;
      const percentual = cfg?.percentual ?? PERCENTUAL_PADRAO;
      const final = valorFinalPedido(p);
      const pago = p.statusPagamento === "pago";
      const base = pago ? final : Math.min(p.valorRecebido ?? 0, final);
      return {
        pedidoId: p.id,
        codigo: p.codigo,
        vendedorId: p.vendedorId,
        vendedorNome: p.vendedorNome || cfg?.vendedorNome || "—",
        valorFinal: final,
        valorRecebido: p.valorRecebido ?? 0,
        percentual,
        comissao: Number(((base * percentual) / 100).toFixed(2)),
        status: (pago ? "pago" : "pendente") as "pago" | "pendente",
        data: p.dataPagamento || p.createdAt,
      };
    })
    .filter((c) => c.comissao > 0);
}

/* ============ Estoque ============ */

function toInsumo(r: Record<string, unknown>): Insumo {
  return {
    id: r.id as string,
    tipo: (r.kind as string) ?? "Outros",
    nome: (r.name as string) ?? "",
    descricao: (r.description as string) ?? undefined,
    unidade: ((r.unit as UnidadeInsumo) ?? "unidade") as UnidadeInsumo,
    quantidade: Number(r.quantity ?? 0),
    minimo: Number(r.min_quantity ?? 0),
  };
}

export async function getInsumos(): Promise<Insumo[]> {
  const { data, error } = await supabase
    .from("stock_items")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => toInsumo(r as Record<string, unknown>));
}

export function estoqueBaixo(i: Insumo): boolean {
  return i.quantidade <= i.minimo;
}

export async function salvarInsumo(
  i: Omit<Insumo, "id"> & { id?: string },
): Promise<Insumo> {
  const payload = {
    kind: i.tipo,
    name: i.nome,
    description: i.descricao ?? null,
    unit: i.unidade,
    quantity: i.quantidade,
    min_quantity: i.minimo,
  };
  const q = i.id
    ? supabase.from("stock_items").update(payload).eq("id", i.id).select("*").single()
    : supabase.from("stock_items").insert(payload).select("*").single();
  const { data, error } = await q;
  if (error) throw error;
  await registrarAuditoria({
    acao: "estoque",
    detalhes: `${i.id ? "Insumo atualizado" : "Insumo cadastrado"}: ${i.nome}`,
  });
  return toInsumo(data as Record<string, unknown>);
}

export async function removerInsumo(id: string): Promise<void> {
  const { error } = await supabase.from("stock_items").delete().eq("id", id);
  if (error) throw error;
}

/** Entrada (recebido), reserva (consumo do pedido) ou ajuste manual. */
export async function movimentarInsumo(opts: {
  insumo: Insumo;
  tipo: MovimentoInsumo["tipo"];
  quantidade: number;
  pedidoId?: string;
  pedidoCodigo?: string;
  observacoes?: string;
}): Promise<Insumo> {
  const delta = opts.tipo === "reserva" ? -Math.abs(opts.quantidade) : Math.abs(opts.quantidade);
  const nova = Number(Math.max(opts.insumo.quantidade + delta, 0).toFixed(3));
  const { error: movErr } = await supabase.from("stock_movements").insert({
    item_id: opts.insumo.id,
    order_id: opts.pedidoId ?? null,
    movement_type: opts.tipo,
    quantity: delta,
    notes: opts.observacoes ?? null,
    created_by_name: usuarioAtual?.nome ?? null,
  });
  if (movErr) throw movErr;
  const { data, error } = await supabase
    .from("stock_items")
    .update({ quantity: nova })
    .eq("id", opts.insumo.id)
    .select("*")
    .single();
  if (error) throw error;
  const atualizado = toInsumo(data as Record<string, unknown>);
  await registrarAuditoria({
    acao: "estoque",
    pedidoId: opts.pedidoId,
    pedidoCodigo: opts.pedidoCodigo,
    detalhes: `${opts.tipo === "reserva" ? "Reserva" : opts.tipo === "entrada" ? "Entrada" : "Ajuste"} de ${Math.abs(opts.quantidade)} ${atualizado.unidade} em ${atualizado.nome} (saldo ${atualizado.quantidade})`,
  });
  return atualizado;
}

export async function getMovimentos(insumoId?: string): Promise<MovimentoInsumo[]> {
  let q = supabase.from("stock_movements").select("*");
  if (insumoId) q = q.eq("item_id", insumoId);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    insumoId: r.item_id as string,
    pedidoId: (r.order_id as string) ?? undefined,
    tipo: (r.movement_type as MovimentoInsumo["tipo"]) ?? "entrada",
    quantidade: Number(r.quantity ?? 0),
    observacoes: (r.notes as string) ?? undefined,
    autorNome: (r.created_by_name as string) ?? undefined,
    createdAt: r.created_at as string,
  }));
}

/* ============ Períodos e CSV ============ */

export type PeriodoRelatorio = "semana" | "mes" | "ano";

export const PERIODOS: { key: PeriodoRelatorio; label: string }[] = [
  { key: "semana", label: "Última semana" },
  { key: "mes", label: "Último mês" },
  { key: "ano", label: "Último ano" },
];

export function inicioPeriodo(p: PeriodoRelatorio): number {
  const dias = p === "semana" ? 7 : p === "mes" ? 30 : 365;
  return Date.now() - dias * 86400000;
}

export function dentroDoPeriodo(data: string | undefined, p: PeriodoRelatorio): boolean {
  if (!data) return false;
  const t = new Date(data.length === 10 ? `${data}T12:00:00` : data).getTime();
  return Number.isFinite(t) && t >= inicioPeriodo(p);
}

export function baixarCSV(nome: string, linhas: (string | number)[][]): void {
  const conteudo = linhas
    .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
    .join("\n");
  const blob = new Blob([`\uFEFF${conteudo}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}