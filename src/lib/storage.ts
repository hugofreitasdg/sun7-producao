import { supabase } from "@/integrations/supabase/client";
import type {
  ArquivoPedido,
  Atribuicao,
  CategoriaArquivo,
  Cliente,
  CondicaoCorte,
  CorteExterno,
  HistoricoItem,
  ItemGrade,
  NotaInterna,
  Notificacao,
  Pagamento,
  Pedido,
  PedidoStatus,
  Prioridade,
  Role,
  SolicitacaoCompra,
  StatusCompra,
  StatusPagamento,
  TipoNota,
  TipoPersonalizacao,
  TipoArquivo,
  User,
} from "./types";
import { estaExpirado } from "./orcamento";
import { calcularStatusPagamento, gradeDeTexto, gradeTexto, totalGrade } from "./regras";
import { registrarAuditoria, type AcaoAuditoria } from "./gestao";

/* ---------------- Cache local (para lookups síncronos na renderização) ---------------- */

let clientesCache: Cliente[] = [];
let usersCache: User[] = [];

/* ---------------- Fallback offline (localStorage) ----------------
   O Supabase é a fonte da verdade. O localStorage guarda apenas uma
   cópia da última leitura bem-sucedida, usada quando a internet cai. */

const OFFLINE_PREFIX = "sun7_offline_";

function salvarOffline(chave: string, valor: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(OFFLINE_PREFIX + chave, JSON.stringify(valor));
  } catch {
    /* cota cheia: ignora */
  }
}

function lerOffline<T>(chave: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(OFFLINE_PREFIX + chave);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/* ---------------- Mapeadores ---------------- */

type Row = Record<string, unknown>;

function toGrade(v: unknown): ItemGrade[] {
  if (!Array.isArray(v)) return [];
  return (v as Row[])
    .map((i) => ({ tamanho: String(i.tamanho ?? i.size ?? ""), qtd: Number(i.qtd ?? i.qty ?? 0) }))
    .filter((i) => i.tamanho);
}

function toCliente(r: Row): Cliente {
  const tipo = (r.document_type as string) === "PJ" ? "PJ" : "PF";
  return {
    id: r.id as string,
    tipo,
    nome: (r.name as string) ?? "",
    cpf: tipo === "PF" ? ((r.document_number as string) ?? undefined) : undefined,
    cnpj: tipo === "PJ" ? ((r.document_number as string) ?? undefined) : undefined,
    telefone: (r.phone as string) ?? "",
    email: (r.email as string) ?? undefined,
    cep: (r.cep as string) ?? undefined,
    numero: (r.address_number as string) ?? undefined,
    dataNascimento: (r.birth_date as string) ?? undefined,
    estado: (r.state as string) ?? undefined,
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
  };
}

function fromCliente(c: Omit<Cliente, "id" | "createdAt"> & { id?: string }) {
  return {
    name: c.nome,
    document_type: c.tipo,
    document_number: c.tipo === "PF" ? (c.cpf ?? null) : (c.cnpj ?? null),
    phone: c.telefone,
    email: c.email || null,
    cep: c.cep ?? null,
    address_number: c.numero ?? null,
    birth_date: c.dataNascimento || null,
    state: c.estado ?? null,
  };
}

function toPedido(r: Row): Pedido {
  const grade = toGrade(r.size_grid);
  return {
    id: r.id as string,
    codigo: (r.code as string) ?? "",
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
    status: (r.status as PedidoStatus) ?? "orcamento",
    kanban: (r.kanban as Pedido["kanban"]) ?? "criado",
    clienteId: (r.client_id as string) ?? "",
    quantidade: Number(r.quantity ?? 0),
    valorUnitario: Number(r.unit_price ?? 0),
    valorTotal: Number(r.total_price ?? 0),
    descontoTipo: (r.discount_type as Pedido["descontoTipo"]) ?? "valor",
    desconto: Number(r.discount_value ?? 0),
    valorFinal: Number(r.final_price ?? r.total_price ?? 0),
    descontoAprovacao: (r.discount_approval as Pedido["descontoAprovacao"]) ?? "nao_requer",
    tipoMalha: (r.fabric_type as string) ?? "",
    cor: (r.color as string) ?? "",
    desenho: (r.design as string) ?? "",
    imagem: (r.reference_image as string) ?? undefined,
    tamanhos: (r.sizes as string) ?? "",
    personalizacao: (r.customization_type as string) === "Silk" ? "Silk" : "DTF",
    pedrarias: r.has_rhinestones ? "Sim" : "Nao",
    prazoEntrega: (r.deadline as string) ?? "",
    formaEnvio: (r.shipping_method as string) ?? "",
    observacoesEnvio: (r.shipping_notes as string) ?? undefined,
    pastaClienteUrl: (r.client_folder_url as string) ?? undefined,
    formaPagamento: (r.payment_method as string) ?? "",
    vendedorId: (r.salesperson_id as string) ?? "",
    vendedorNome: (r.salesperson_name as string) ?? "",
    costureiraId: (r.seamstress_id as string) ?? undefined,
    costureiraNome: (r.seamstress_name as string) ?? undefined,
    producaoParcial: r.partial_production == null ? undefined : Number(r.partial_production),
    imagemAprovada: (r.approved_art as string) ?? undefined,
    pedrariasAplicadas: Boolean(r.rhinestones_applied),
    orcamentoEnviadoEm: (r.quote_sent_at as string) ?? undefined,
    condicaoPagamento: (r.payment_condition as string) ?? undefined,
    statusPagamento: (r.payment_status as StatusPagamento) ?? "pendente",
    valorRecebido: Number(r.amount_received ?? 0),
    dataPagamento: (r.payment_date as string) ?? undefined,
    observacoesPagamento: (r.payment_notes as string) ?? undefined,
    prioridade: (r.priority as Prioridade) ?? "normal",
    grade: grade.length ? grade : gradeDeTexto((r.sizes as string) ?? ""),
    personalizacoes:
      Array.isArray(r.customizations) && (r.customizations as unknown[]).length
        ? ((r.customizations as string[]).filter(Boolean) as TipoPersonalizacao[])
        : ([
            ...(((r.customization_type as string) === "Silk"
              ? ["Silk"]
              : ["DTF"]) as TipoPersonalizacao[]),
            ...(r.has_rhinestones ? (["Pedrarias"] as TipoPersonalizacao[]) : []),
          ] as TipoPersonalizacao[]),
    ordemAplicacao: (r.application_order as string) ?? undefined,
    retrabalhoAtivo: Boolean(r.rework_active),
    retrabalhoCount: Number(r.rework_count ?? 0),
    retrabalhoMotivo: (r.rework_reason as string) ?? undefined,
    retrabalhoDescricao: (r.rework_description as string) ?? undefined,
    retrabalhoQuantidade: r.rework_quantity == null ? undefined : Number(r.rework_quantity),
    retrabalhoDestino: (r.rework_target as string) ?? undefined,
    pedrariasFornecedor: (r.rhinestone_supplier as string) ?? undefined,
    pedrariasEnvio: (r.rhinestone_sent_at as string) ?? undefined,
    pedrariasRetorno: (r.rhinestone_returned_at as string) ?? undefined,
    transportadora: (r.carrier as string) ?? undefined,
    rastreamento: (r.tracking_code as string) ?? undefined,
    dataEnvio: (r.shipped_at as string) ?? undefined,
    embalagem: (r.packaging as string) ?? undefined,
    observacoesExpedicao: (r.shipping_obs as string) ?? undefined,
    dataEntrega: (r.delivered_at as string) ?? undefined,
    concluidoEm: (r.concluded_at as string) ?? undefined,
    arquivado: Boolean(r.archived),
    followUpEnviadoEm: (r.follow_up_sent_at as string) ?? undefined,
    historico: [],
  };
}

function fromPedido(p: Partial<Pedido>) {
  const row: Row = {};
  const set = (k: string, v: unknown) => {
    if (v !== undefined) row[k] = v;
  };
  set("client_id", p.clienteId || null);
  set("status", p.status);
  set("kanban", p.kanban);
  set("quantity", p.quantidade);
  set("unit_price", p.valorUnitario);
  set("total_price", p.valorTotal);
  set("discount_type", p.descontoTipo);
  set("discount_value", p.desconto);
  set("final_price", p.valorFinal);
  set("discount_approval", p.descontoAprovacao);
  set("fabric_type", p.tipoMalha);
  set("color", p.cor);
  set("design", p.desenho);
  set("reference_image", p.imagem ?? null);
  set("sizes", p.tamanhos);
  set("customization_type", p.personalizacao);
  set("has_rhinestones", p.pedrarias === undefined ? undefined : p.pedrarias === "Sim");
  set("deadline", p.prazoEntrega || null);
  set("shipping_method", p.formaEnvio);
  set("shipping_notes", p.observacoesEnvio ?? null);
  set("client_folder_url", p.pastaClienteUrl ?? null);
  set("payment_method", p.formaPagamento);
  set("salesperson_id", p.vendedorId || null);
  set("salesperson_name", p.vendedorNome);
  set("seamstress_id", p.costureiraId ?? null);
  set("seamstress_name", p.costureiraNome ?? null);
  set("partial_production", p.producaoParcial ?? null);
  set("approved_art", p.imagemAprovada ?? null);
  set("rhinestones_applied", p.pedrariasAplicadas ?? false);
  set("quote_sent_at", p.orcamentoEnviadoEm ?? null);
  set("payment_condition", p.condicaoPagamento ?? null);
  set("payment_status", p.statusPagamento);
  set("amount_received", p.valorRecebido);
  set("payment_date", p.dataPagamento || null);
  set("payment_notes", p.observacoesPagamento ?? null);
  set("priority", p.prioridade);
  set("size_grid", p.grade);
  set("customizations", p.personalizacoes);
  set("application_order", p.ordemAplicacao ?? null);
  set("rework_active", p.retrabalhoAtivo);
  set("rework_count", p.retrabalhoCount);
  set("rework_reason", p.retrabalhoMotivo ?? null);
  set("rework_description", p.retrabalhoDescricao ?? null);
  set("rework_quantity", p.retrabalhoQuantidade ?? null);
  set("rework_target", p.retrabalhoDestino ?? null);
  set("rhinestone_supplier", p.pedrariasFornecedor ?? null);
  set("rhinestone_sent_at", p.pedrariasEnvio || null);
  set("rhinestone_returned_at", p.pedrariasRetorno || null);
  set("carrier", p.transportadora ?? null);
  set("tracking_code", p.rastreamento ?? null);
  set("shipped_at", p.dataEnvio || null);
  set("packaging", p.embalagem ?? null);
  set("shipping_obs", p.observacoesExpedicao ?? null);
  set("delivered_at", p.dataEntrega || null);
  set("concluded_at", p.concluidoEm ?? null);
  set("archived", p.arquivado);
  set("follow_up_sent_at", p.followUpEnviadoEm ?? null);
  return row;
}

/* ---------------- Usuários ---------------- */

export async function fetchUsers(): Promise<User[]> {
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("id, name, email"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  const mapa = new Map<string, Role>();
  (roles ?? []).forEach((r) => mapa.set(r.user_id as string, r.role as Role));
  usersCache = (profiles ?? []).map((p) => ({
    id: p.id as string,
    nome: (p.name as string) ?? "",
    email: (p.email as string) ?? "",
    role: mapa.get(p.id as string) ?? "vendedor",
  }));
  return usersCache;
}

export function getUsersCache(): User[] {
  return usersCache;
}

export async function getVendedores(): Promise<User[]> {
  const all = usersCache.length ? usersCache : await fetchUsers();
  return all.filter((u) => u.role === "vendedor" || u.role === "proprietario");
}

export async function getCostureiras(): Promise<User[]> {
  const all = usersCache.length ? usersCache : await fetchUsers();
  return all.filter((u) => u.role === "costureira");
}

/* ---------------- Clientes ---------------- */

export async function getClientes(): Promise<Cliente[]> {
  try {
    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    clientesCache = (data ?? []).map(toCliente);
    salvarOffline("clientes", clientesCache);
    return clientesCache;
  } catch (e) {
    const offline = lerOffline<Cliente[]>("clientes");
    if (offline) {
      clientesCache = offline;
      return offline;
    }
    throw e;
  }
}

/** Lookup síncrono no cache — chame getClientes()/getPedidos() antes. */
export function getClienteById(id?: string): Cliente | undefined {
  if (!id) return undefined;
  return clientesCache.find((c) => c.id === id);
}

export function getClientesCache(): Cliente[] {
  return clientesCache;
}

export async function saveCliente(
  c: Omit<Cliente, "id" | "createdAt"> & { id?: string },
): Promise<Cliente> {
  const payload = fromCliente(c);
  const q = c.id
    ? supabase.from("clients").update(payload).eq("id", c.id).select("*").single()
    : supabase.from("clients").insert(payload).select("*").single();
  const { data, error } = await q;
  if (error) throw error;
  const cliente = toCliente(data as Row);
  clientesCache = [cliente, ...clientesCache.filter((x) => x.id !== cliente.id)];
  return cliente;
}

export async function buscarClientes(termo: string): Promise<Cliente[]> {
  const t = termo.trim();
  if (!t) return [];
  const d = t.replace(/\D/g, "");
  const filtros = [`name.ilike.%${t}%`];
  if (d.length > 0) filtros.push(`document_number.ilike.%${d}%`);
  const { data, error } = await supabase.from("clients").select("*").or(filtros.join(","));
  if (error) throw error;
  const lista = (data ?? []).map(toCliente);
  const ids = new Set(lista.map((c) => c.id));
  clientesCache = [...lista, ...clientesCache.filter((c) => !ids.has(c.id))];
  return lista;
}

/* ---------------- Pedidos ---------------- */

export async function getPedidos(): Promise<Pedido[]> {
  let orders: Row[] | null = null;
  let hist: Row[] | null = null;
  try {
    const [ro, rh] = await Promise.all([
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("order_history").select("*").order("changed_at", { ascending: true }),
    ]);
    if (ro.error) throw ro.error;
    orders = (ro.data ?? []) as Row[];
    hist = (rh.data ?? []) as Row[];
  } catch (e) {
    const offline = lerOffline<Pedido[]>("pedidos");
    if (offline) return offline;
    throw e;
  }
  if (!clientesCache.length) await getClientes().catch(() => []);

  const porPedido = new Map<string, HistoricoItem[]>();
  (hist ?? []).forEach((h) => {
    const arr = porPedido.get(h.order_id as string) ?? [];
    arr.push({
      data: h.changed_at as string,
      evento: (h.notes as string) ?? "",
      usuario: (h.changed_by_name as string) ?? undefined,
    });
    porPedido.set(h.order_id as string, arr);
  });

  const lista = (orders ?? []).map((o) => {
    const p = toPedido(o as Row);
    p.historico = porPedido.get(p.id) ?? [];
    return p;
  });
  salvarOffline("pedidos", lista);
  return lista;
}

export async function getPedidoById(id: string): Promise<Pedido | undefined> {
  const { data, error } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  const p = toPedido(data as Row);
  const { data: hist } = await supabase
    .from("order_history")
    .select("*")
    .eq("order_id", id)
    .order("changed_at", { ascending: true });
  p.historico = (hist ?? []).map((h) => ({
    data: h.changed_at as string,
    evento: (h.notes as string) ?? "",
    usuario: (h.changed_by_name as string) ?? undefined,
  }));
  if (!clientesCache.length) await getClientes().catch(() => []);
  return p;
}

/** Cria (sem id) ou atualiza (com id) um pedido. */
export async function savePedido(p: Partial<Pedido> & { id?: string }): Promise<Pedido> {
  const payload = fromPedido(p);
  const q = p.id
    ? supabase
        .from("orders")
        .update(payload as never)
        .eq("id", p.id)
        .select("*")
        .single()
    : supabase
        .from("orders")
        .insert(payload as never)
        .select("*")
        .single();
  const { data, error } = await q;
  if (error) throw error;
  const salvo = toPedido(data as Row);
  salvo.historico = p.historico ?? [];
  if (!p.id) {
    await registrarAuditoria({
      acao: "criar_pedido",
      pedidoId: salvo.id,
      pedidoCodigo: salvo.codigo,
      detalhes: `Pedido criado (${salvo.status})`,
      etapa: salvo.kanban,
    });
  }
  return salvo;
}

/** Classifica o evento do histórico para o log de auditoria. */
function acaoDoEvento(evento: string): AcaoAuditoria {
  const e = evento.toLowerCase();
  if (e.includes("pagamento")) return "registrar_pagamento";
  if (e.includes("retrabalho")) return "rejeitar_qualidade";
  if (e.includes("insumo") || e.includes("compra")) return "aprovar_compra";
  if (e.includes("duplicad")) return "duplicar_pedido";
  if (e.includes("editad") || e.includes("valor")) return "editar_pedido";
  return "mover_kanban";
}

/** Persiste alterações e registra um evento no histórico do pedido. */
export async function registrarHistorico(
  p: Pedido,
  evento: string,
  usuario?: string,
): Promise<Pedido> {
  const anterior = p.status;
  const salvo = await savePedido(p);
  const { error } = await supabase.from("order_history").insert({
    order_id: salvo.id,
    status_from: anterior,
    status_to: salvo.status,
    changed_by_name: usuario ?? null,
    notes: evento,
  });
  if (error) throw error;
  await registrarAuditoria({
    acao: acaoDoEvento(evento),
    pedidoId: salvo.id,
    pedidoCodigo: salvo.codigo,
    detalhes: evento,
    etapa: salvo.kanban,
  });
  return {
    ...salvo,
    historico: [...(p.historico ?? []), { data: new Date().toISOString(), evento, usuario }],
  };
}

/* ---------------- Navegação ---------------- */

/* ---------------- Arquivos do pedido ---------------- */

const BUCKET = "order-files";

function toArquivo(r: Row): ArquivoPedido {
  return {
    id: r.id as string,
    pedidoId: r.order_id as string,
    categoria: ((r.category as string) === "producao" ? "producao" : "cliente") as CategoriaArquivo,
    tipo: ((r.file_type as string) || "Referência") as TipoArquivo,
    nome: (r.file_name as string) ?? "",
    url: (r.file_url as string) ?? "",
    enviadoPor: (r.uploaded_by as string) ?? undefined,
    enviadoPorNome: (r.uploaded_by_name as string) ?? undefined,
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
  };
}

export async function getArquivos(pedidoId: string): Promise<ArquivoPedido[]> {
  const { data, error } = await supabase
    .from("order_files")
    .select("*")
    .eq("order_id", pedidoId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => toArquivo(r as Row));
}

export interface ArquivoGaleria extends ArquivoPedido {
  pedidoCodigo: string;
  clienteNome: string;
}

/** Todos os arquivos de produção, com pedido e cliente vinculados. */
export async function getArquivosProducao(): Promise<ArquivoGaleria[]> {
  const { data, error } = await supabase
    .from("order_files")
    .select("*, orders(code, clients(name))")
    .eq("category", "producao")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => {
    const row = r as Row & {
      orders?: { code?: string; clients?: { name?: string } | null } | null;
    };
    return {
      ...toArquivo(row as Row),
      pedidoCodigo: row.orders?.code ?? "—",
      clienteNome: row.orders?.clients?.name ?? "—",
    };
  });
}

/** Faz upload no storage e registra o arquivo no pedido. */
export async function uploadArquivo(opts: {
  pedidoId: string;
  file: File;
  categoria: CategoriaArquivo;
  tipo: TipoArquivo;
  usuarioNome?: string;
}): Promise<ArquivoPedido> {
  const ext = opts.file.name.split(".").pop() ?? "bin";
  const caminho = `${opts.pedidoId}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(caminho, opts.file, { upsert: false });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from("order_files")
    .insert({
      order_id: opts.pedidoId,
      category: opts.categoria,
      file_type: opts.tipo,
      file_name: opts.file.name,
      file_url: caminho,
      uploaded_by_name: opts.usuarioNome ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return toArquivo(data as Row);
}

/** Gera uma URL temporária para abrir/baixar o arquivo. */
export async function urlArquivo(caminho: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(caminho, 60 * 60);
  return data?.signedUrl ?? null;
}

export async function removerArquivo(a: ArquivoPedido): Promise<void> {
  await supabase.storage.from(BUCKET).remove([a.url]);
  const { error } = await supabase.from("order_files").delete().eq("id", a.id);
  if (error) throw error;
}

/* ---------------- Expiração de orçamentos ---------------- */

/** Marca como expirados os orçamentos enviados há mais de 7 dias. */
export async function expirarOrcamentos(lista: Pedido[]): Promise<Pedido[]> {
  const vencidos = lista.filter(
    (p) => (p.status === "orcamento_enviado" || p.status === "orcamento") && estaExpirado(p),
  );
  if (!vencidos.length) return lista;
  await Promise.all(
    vencidos.map(async (p) => {
      await supabase.from("orders").update({ status: "orcamento_expirado" }).eq("id", p.id);
      await supabase.from("order_history").insert({
        order_id: p.id,
        status_from: p.status,
        status_to: "orcamento_expirado",
        notes: "Orçamento expirado automaticamente (7 dias sem resposta)",
      });
    }),
  );
  const ids = new Set(vencidos.map((p) => p.id));
  return lista.map((p) =>
    ids.has(p.id) ? { ...p, status: "orcamento_expirado" as PedidoStatus } : p,
  );
}

/* ---------------- Navegação ---------------- */

export function rotaInicial(role: Role): string {
  switch (role) {
    case "gerente":
      return "/kanban";
    case "vendedor":
      return "/pedidos";
    case "impressor":
    case "costureira":
    case "acabamento":
      return "/tarefas";
    default:
      return "/dashboard";
  }
}

/* ---------------- Pagamentos ---------------- */

function toPagamento(r: Row): Pagamento {
  return {
    id: r.id as string,
    pedidoId: r.order_id as string,
    valor: Number(r.amount ?? 0),
    data: (r.paid_at as string) ?? undefined,
    observacoes: (r.notes as string) ?? undefined,
    autorNome: (r.created_by_name as string) ?? undefined,
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
  };
}

export async function getPagamentos(pedidoId: string): Promise<Pagamento[]> {
  const { data, error } = await supabase
    .from("order_payments")
    .select("*")
    .eq("order_id", pedidoId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => toPagamento(r as Row));
}

/** Registra um pagamento e recalcula o status financeiro do pedido. */
export async function registrarPagamento(
  pedido: Pedido,
  entrada: { valor: number; data?: string; observacoes?: string },
  usuarioNome?: string,
): Promise<Pedido> {
  const { error } = await supabase.from("order_payments").insert({
    order_id: pedido.id,
    amount: entrada.valor,
    paid_at: entrada.data || null,
    notes: entrada.observacoes ?? null,
    created_by_name: usuarioNome ?? null,
  });
  if (error) throw error;

  const recebido = Number(((pedido.valorRecebido ?? 0) + entrada.valor).toFixed(2));
  const status = calcularStatusPagamento(recebido, pedido.valorTotal ?? 0);
  const atualizado: Pedido = {
    ...pedido,
    valorRecebido: recebido,
    statusPagamento: status,
    dataPagamento: entrada.data || pedido.dataPagamento,
    observacoesPagamento: entrada.observacoes ?? pedido.observacoesPagamento,
  };
  return registrarHistorico(
    atualizado,
    `Pagamento de ${entrada.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} registrado (${status})`,
    usuarioNome,
  );
}

/* ---------------- Notas internas ---------------- */

function toNota(r: Row): NotaInterna {
  return {
    id: r.id as string,
    pedidoId: r.order_id as string,
    tipo: (r.note_type as TipoNota) ?? "geral",
    texto: (r.content as string) ?? "",
    autorId: (r.author_id as string) ?? undefined,
    autorNome: (r.author_name as string) ?? undefined,
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
  };
}

export async function getNotas(pedidoId: string): Promise<NotaInterna[]> {
  const { data, error } = await supabase
    .from("order_notes")
    .select("*")
    .eq("order_id", pedidoId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => toNota(r as Row));
}

export async function contarNotas(): Promise<Map<string, number>> {
  const { data } = await supabase.from("order_notes").select("order_id");
  const mapa = new Map<string, number>();
  (data ?? []).forEach((r) => {
    const id = r.order_id as string;
    mapa.set(id, (mapa.get(id) ?? 0) + 1);
  });
  return mapa;
}

export async function adicionarNota(
  pedido: Pedido,
  tipo: TipoNota,
  texto: string,
  autor?: User,
): Promise<NotaInterna> {
  const { data, error } = await supabase
    .from("order_notes")
    .insert({
      order_id: pedido.id,
      note_type: tipo,
      content: texto,
      author_name: autor?.nome ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;

  if (tipo === "problema") {
    await notificar({
      perfilDestino: "gerente",
      pedidoId: pedido.id,
      kind: "nota_problema",
      titulo: `Problema no pedido ${pedido.codigo}`,
      corpo: texto,
    });
  }
  if (tipo === "resolvido") {
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("order_id", pedido.id)
      .eq("kind", "nota_problema")
      .is("read_at", null);
  }
  return toNota(data as Row);
}

/* ---------------- Notificações ---------------- */

export async function notificar(n: {
  perfilDestino?: Role;
  usuarioDestino?: string;
  pedidoId?: string;
  kind: string;
  titulo: string;
  corpo?: string;
}): Promise<void> {
  await supabase.from("notifications").insert({
    target_role: n.perfilDestino ?? null,
    target_user_id: n.usuarioDestino ?? null,
    order_id: n.pedidoId ?? null,
    kind: n.kind,
    title: n.titulo,
    body: n.corpo ?? null,
  });
}

export async function getNotificacoes(): Promise<Notificacao[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    perfilDestino: (r.target_role as Role) ?? undefined,
    usuarioDestino: (r.target_user_id as string) ?? undefined,
    pedidoId: (r.order_id as string) ?? undefined,
    kind: r.kind as string,
    titulo: r.title as string,
    corpo: (r.body as string) ?? undefined,
    lidaEm: (r.read_at as string) ?? undefined,
    createdAt: r.created_at as string,
  }));
}

/* ---------------- Atribuições de costureiras ---------------- */

function toAtribuicao(r: Row): Atribuicao {
  return {
    id: r.id as string,
    pedidoId: r.order_id as string,
    costureiraId: r.seamstress_id as string,
    costureiraNome: (r.seamstress_name as string) ?? "",
    quantidade: Number(r.quantity ?? 0),
    grade: toGrade(r.size_grid),
    produzido: Number(r.produced ?? 0),
    produzidoGrade: toGrade(r.produced_grid),
    concluida: Boolean(r.completed),
  };
}

export async function getAtribuicoes(pedidoId?: string): Promise<Atribuicao[]> {
  let q = supabase.from("order_assignments").select("*");
  if (pedidoId) q = q.eq("order_id", pedidoId);
  const { data, error } = await q.order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => toAtribuicao(r as Row));
}

export async function atribuirCostureiras(
  pedido: Pedido,
  itens: {
    costureiraId: string;
    costureiraNome: string;
    quantidade: number;
    grade?: ItemGrade[];
  }[],
  usuarioNome?: string,
): Promise<Pedido> {
  await supabase.from("order_assignments").delete().eq("order_id", pedido.id);
  if (itens.length) {
    const { error } = await supabase.from("order_assignments").insert(
      itens.map((i) => ({
        order_id: pedido.id,
        seamstress_id: i.costureiraId,
        seamstress_name: i.costureiraNome,
        quantity: i.quantidade,
        size_grid: (i.grade ?? []) as unknown as never,
      })),
    );
    if (error) throw error;
  }
  const principal = itens[0];
  return registrarHistorico(
    {
      ...pedido,
      costureiraId: principal?.costureiraId,
      costureiraNome: itens.map((i) => i.costureiraNome).join(", "),
    },
    `Facção atribuída a ${itens.map((i) => `${i.costureiraNome} (${i.quantidade} pçs)`).join(", ")}`,
    usuarioNome,
  );
}

export async function atualizarAtribuicao(
  a: Atribuicao,
  dados: { produzido: number; produzidoGrade?: ItemGrade[]; concluida?: boolean },
): Promise<void> {
  const { error } = await supabase
    .from("order_assignments")
    .update({
      produced: dados.produzido,
      produced_grid: (dados.produzidoGrade ?? a.produzidoGrade) as unknown as never,
      completed: dados.concluida ?? a.concluida,
    })
    .eq("id", a.id);
  if (error) throw error;
}

/* ---------------- Retrabalho ---------------- */

export async function registrarRetrabalho(
  pedido: Pedido,
  dados: { motivo: string; descricao: string; quantidade: number; destino: string },
  etapa: Pedido["kanban"],
  usuario?: User,
): Promise<Pedido> {
  const contagem = (pedido.retrabalhoCount ?? 0) + 1;
  const atualizado: Pedido = {
    ...pedido,
    kanban: etapa,
    retrabalhoAtivo: true,
    retrabalhoCount: contagem,
    retrabalhoMotivo: dados.motivo,
    retrabalhoDescricao: dados.descricao,
    retrabalhoQuantidade: dados.quantidade,
    retrabalhoDestino: dados.destino,
  };
  const salvo = await registrarHistorico(
    atualizado,
    `RETRABALHO #${contagem} — ${dados.motivo} (${dados.quantidade} pçs) devolvido para ${dados.destino}: ${dados.descricao}`,
    usuario?.nome,
  );
  if (contagem >= 3) {
    await notificar({
      perfilDestino: "gerente",
      pedidoId: pedido.id,
      kind: "retrabalho_critico",
      titulo: `ALERTA CRÍTICO: ${pedido.codigo} com ${contagem} retrabalhos`,
      corpo: dados.descricao,
    });
    await notificar({
      perfilDestino: "proprietario",
      pedidoId: pedido.id,
      kind: "retrabalho_critico",
      titulo: `ALERTA CRÍTICO: ${pedido.codigo} com ${contagem} retrabalhos`,
      corpo: dados.descricao,
    });
  }
  return salvo;
}

export async function concluirRetrabalho(pedido: Pedido, usuario?: User): Promise<Pedido> {
  return registrarHistorico(
    { ...pedido, retrabalhoAtivo: false, kanban: "acabamento" },
    "Retrabalho corrigido — pedido devolvido ao acabamento",
    usuario?.nome,
  );
}

/* ---------------- Arquivamento automático ---------------- */

/** Arquiva pedidos concluídos há mais de 90 dias. */
export async function arquivarAntigos(lista: Pedido[]): Promise<Pedido[]> {
  const limite = new Date(Date.now() - 90 * 86400000).toISOString();
  const antigos = lista.filter(
    (p) => p.status === "concluido" && !p.arquivado && (p.concluidoEm ?? "") < limite,
  );
  if (!antigos.length) return lista;
  await Promise.all(
    antigos.map((p) =>
      supabase.from("orders").update({ archived: true, status: "arquivado" }).eq("id", p.id),
    ),
  );
  const ids = new Set(antigos.map((p) => p.id));
  return lista.map((p) =>
    ids.has(p.id) ? { ...p, arquivado: true, status: "arquivado" as PedidoStatus } : p,
  );
}

export { gradeTexto, totalGrade };

/* ---------------- Compra de insumos ---------------- */

function toCompra(r: Row): SolicitacaoCompra {
  return {
    id: r.id as string,
    pedidoId: (r.order_id as string) ?? undefined,
    item: (r.item as string) ?? "",
    fornecedor: (r.supplier as string) ?? undefined,
    valorEstimado: Number(r.estimated_value ?? 0),
    valorReal: r.actual_value == null ? undefined : Number(r.actual_value),
    status: ((r.status as StatusCompra) ?? "solicitado") as StatusCompra,
    observacoes: (r.notes as string) ?? undefined,
    solicitanteNome: (r.requested_by_name as string) ?? undefined,
    aprovadorNome: (r.approved_by_name as string) ?? undefined,
    aprovadoEm: (r.approved_at as string) ?? undefined,
    recebidoEm: (r.received_at as string) ?? undefined,
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
  };
}

export async function getSolicitacoesCompra(): Promise<SolicitacaoCompra[]> {
  const { data, error } = await supabase
    .from("purchase_requests")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => toCompra(r as Row));
}

/** Jennifer cria a solicitação de compra e avisa os proprietários. */
export async function criarSolicitacaoCompra(
  entrada: {
    item: string;
    fornecedor?: string;
    valorEstimado: number;
    observacoes?: string;
    pedidoId?: string;
  },
  usuario?: User,
): Promise<SolicitacaoCompra> {
  const { data, error } = await supabase
    .from("purchase_requests")
    .insert({
      item: entrada.item,
      supplier: entrada.fornecedor ?? null,
      estimated_value: entrada.valorEstimado,
      notes: entrada.observacoes ?? null,
      order_id: entrada.pedidoId ?? null,
      requested_by_name: usuario?.nome ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  const solicitacao = toCompra(data as Row);
  await notificar({
    perfilDestino: "proprietario",
    pedidoId: entrada.pedidoId,
    kind: "compra_insumos",
    titulo: `Solicitação de compra: ${entrada.item}`,
    corpo: `Estimado ${entrada.valorEstimado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} — solicitado por ${usuario?.nome ?? "gerência"}`,
  }).catch(() => undefined);
  if (entrada.pedidoId) {
    const pedido = await getPedidoById(entrada.pedidoId).catch(() => undefined);
    if (pedido)
      await registrarHistorico(
        pedido,
        `Solicitação de compra de insumo criada: ${entrada.item}${entrada.fornecedor ? ` (${entrada.fornecedor})` : ""}`,
        usuario?.nome,
      ).catch(() => undefined);
  }
  return solicitacao;
}

/** Paloma aprova a solicitação. */
export async function aprovarSolicitacaoCompra(
  s: SolicitacaoCompra,
  usuario?: User,
): Promise<void> {
  const { error } = await supabase
    .from("purchase_requests")
    .update({
      status: "aprovado",
      approved_by_name: usuario?.nome ?? null,
      approved_at: new Date().toISOString(),
    })
    .eq("id", s.id);
  if (error) throw error;
  if (s.pedidoId) {
    const pedido = await getPedidoById(s.pedidoId).catch(() => undefined);
    if (pedido)
      await registrarHistorico(
        pedido,
        `Compra de insumo aprovada: ${s.item}`,
        usuario?.nome,
      ).catch(() => undefined);
  }
}

/**
 * Paloma registra o valor real pago e marca como recebido.
 * O pedido vinculado avança automaticamente para a etapa de Corte.
 */
export async function receberSolicitacaoCompra(
  s: SolicitacaoCompra,
  valorReal: number,
  usuario?: User,
): Promise<void> {
  const { error } = await supabase
    .from("purchase_requests")
    .update({
      status: "recebido",
      actual_value: valorReal,
      approved_by_name: s.aprovadorNome ?? usuario?.nome ?? null,
      received_at: new Date().toISOString(),
    })
    .eq("id", s.id);
  if (error) throw error;

  if (!s.pedidoId) return;
  const pedido = await getPedidoById(s.pedidoId).catch(() => undefined);
  if (!pedido) return;
  await registrarHistorico(
    { ...pedido, kanban: "corte", status: "em_producao" },
    `Insumo recebido (${s.item}) — valor pago ${valorReal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}. Pedido liberado para Corte.`,
    usuario?.nome,
  );
}

/* ---------------- Corte externo ---------------- */

function toCorte(r: Row): CorteExterno {
  return {
    id: r.id as string,
    pedidoId: r.order_id as string,
    cortador: (r.cutter_name as string) ?? "",
    descricaoTecido: (r.fabric_description as string) ?? undefined,
    quantidadeEnviada: Number(r.quantity_sent ?? 0),
    dataEnvio: (r.sent_at as string) ?? "",
    prazoRetorno: (r.due_at as string) ?? "",
    quantidadeRecebida: r.quantity_received == null ? undefined : Number(r.quantity_received),
    condicao: (r.condition as CorteExterno["condicao"]) ?? undefined,
    dataRetorno: (r.returned_at as string) ?? undefined,
    liberado: Boolean(r.released),
    observacoes: (r.notes as string) ?? undefined,
    criadoPorNome: (r.created_by_name as string) ?? undefined,
    createdAt: (r.created_at as string) ?? new Date().toISOString(),
  };
}

/** Soma dias úteis (ignora sábados e domingos) a uma data ISO (yyyy-mm-dd). */
export function somarDiasUteis(dataIso: string, dias: number): string {
  const d = new Date(`${dataIso}T12:00:00`);
  let restantes = dias;
  while (restantes > 0) {
    d.setDate(d.getDate() + 1);
    const dia = d.getDay();
    if (dia !== 0 && dia !== 6) restantes--;
  }
  return d.toISOString().slice(0, 10);
}

export async function getCortesExternos(): Promise<CorteExterno[]> {
  const { data, error } = await supabase
    .from("external_cuts")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => toCorte(r as Row));
}

/** Jennifer registra o envio do tecido ao cortador externo (prazo: 3 dias úteis). */
export async function registrarEnvioCorte(
  entrada: {
    pedidoId: string;
    cortador: string;
    descricaoTecido?: string;
    quantidadeEnviada: number;
    dataEnvio: string;
    observacoes?: string;
  },
  usuario?: User,
): Promise<CorteExterno> {
  const prazo = somarDiasUteis(entrada.dataEnvio, 3);
  const { data, error } = await supabase
    .from("external_cuts")
    .insert({
      order_id: entrada.pedidoId,
      cutter_name: entrada.cortador,
      fabric_description: entrada.descricaoTecido ?? null,
      quantity_sent: entrada.quantidadeEnviada,
      sent_at: entrada.dataEnvio,
      due_at: prazo,
      notes: entrada.observacoes ?? null,
      created_by_name: usuario?.nome ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;

  const pedido = await getPedidoById(entrada.pedidoId).catch(() => undefined);
  if (pedido)
    await registrarHistorico(
      { ...pedido, kanban: "corte", status: "em_producao" },
      `Tecido enviado para corte externo (${entrada.cortador}) — ${entrada.quantidadeEnviada} pçs. Retorno previsto: ${new Date(`${prazo}T12:00:00`).toLocaleDateString("pt-BR")}`,
      usuario?.nome,
    ).catch(() => undefined);
  return toCorte(data as Row);
}

/**
 * Registra o retorno do cortador. Divergência de quantidade ou peças com defeito
 * bloqueiam a liberação para a Facção; se estiver conforme, o pedido avança.
 */
export async function registrarRetornoCorte(
  c: CorteExterno,
  dados: { quantidadeRecebida: number; condicao: CondicaoCorte; observacoes?: string },
  usuario?: User,
): Promise<{ divergencia: boolean }> {
  const divergencia =
    dados.quantidadeRecebida !== c.quantidadeEnviada || dados.condicao === "defeito";
  const { error } = await supabase
    .from("external_cuts")
    .update({
      quantity_received: dados.quantidadeRecebida,
      condition: dados.condicao,
      returned_at: new Date().toISOString().slice(0, 10),
      released: !divergencia,
      notes: dados.observacoes ?? c.observacoes ?? null,
    })
    .eq("id", c.id);
  if (error) throw error;

  const pedido = await getPedidoById(c.pedidoId).catch(() => undefined);
  if (pedido) {
    if (divergencia) {
      await registrarHistorico(
        pedido,
        `DIVERGÊNCIA no corte externo (${c.cortador}): enviadas ${c.quantidadeEnviada}, recebidas ${dados.quantidadeRecebida} — condição ${dados.condicao}. Liberação para Facção bloqueada.`,
        usuario?.nome,
      ).catch(() => undefined);
      await notificar({
        perfilDestino: "proprietario",
        pedidoId: pedido.id,
        kind: "corte_divergencia",
        titulo: `DIVERGÊNCIA no corte do pedido ${pedido.codigo}`,
        corpo: `Enviadas ${c.quantidadeEnviada} · recebidas ${dados.quantidadeRecebida} · ${dados.condicao}`,
      }).catch(() => undefined);
    } else {
      await registrarHistorico(
        { ...pedido, kanban: "faccao", status: "em_producao" },
        `Corte externo conforme (${c.cortador}) — ${dados.quantidadeRecebida} pçs recebidas. Pedido liberado para Facção.`,
        usuario?.nome,
      );
    }
  }
  return { divergencia };
}
