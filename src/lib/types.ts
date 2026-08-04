export type Role =
  | "proprietario"
  | "gerente"
  | "vendedor"
  | "impressor"
  | "costureira"
  | "acabamento";

export interface User {
  id: string;
  nome: string;
  email: string;
  role: Role;
}

export type KanbanStatus =
  | "criado"
  | "aprovacao_arte"
  | "compra_insumos"
  | "corte"
  | "faccao"
  | "personalizacao"
  | "prensa_termica"
  | "acabamento"
  | "pronto"
  | "entregue";

export interface Cliente {
  id: string;
  tipo: "PF" | "PJ";
  nome: string;
  cpf?: string;
  cnpj?: string;
  telefone: string;
  email?: string;
  cep?: string;
  numero?: string;
  dataNascimento?: string;
  estado?: string;
  createdAt: string;
}

export type PedidoStatus =
  | "orcamento"
  | "orcamento_enviado"
  | "orcamento_reprovado"
  | "orcamento_expirado"
  | "em_producao"
  | "entregue"
  | "concluido"
  | "arquivado";

export type Prioridade = "normal" | "urgente" | "express";

export type StatusPagamento = "pendente" | "parcial" | "pago";

export type TipoDesconto = "valor" | "percentual";

export type AprovacaoDesconto = "nao_requer" | "pendente" | "aprovado";

export type ModeloCamiseta = "Camiseta" | "Baby Look";

export type TipoPersonalizacao = "DTF" | "Silk" | "Pedrarias" | "Prensa";

export interface ItemGrade {
  tamanho: string;
  qtd: number;
  modelo?: ModeloCamiseta;
}

export type MotivoRetrabalho =
  | "Defeito de costura"
  | "Defeito de personalização"
  | "Quantidade incorreta"
  | "Problema de tecido"
  | "Outros";

export type DestinoRetrabalho = "Costureira" | "Alexandre" | "Manuel" | "Corte externo";

export type TipoNota = "geral" | "problema" | "atualizacao" | "resolvido";

export interface Pagamento {
  id: string;
  pedidoId: string;
  valor: number;
  data?: string;
  observacoes?: string;
  autorNome?: string;
  createdAt: string;
}

export interface NotaInterna {
  id: string;
  pedidoId: string;
  tipo: TipoNota;
  texto: string;
  autorId?: string;
  autorNome?: string;
  createdAt: string;
}

export interface Atribuicao {
  id: string;
  pedidoId: string;
  costureiraId: string;
  costureiraNome: string;
  quantidade: number;
  grade: ItemGrade[];
  produzido: number;
  produzidoGrade: ItemGrade[];
  concluida: boolean;
}

export interface Notificacao {
  id: string;
  perfilDestino?: Role;
  usuarioDestino?: string;
  pedidoId?: string;
  kind: string;
  titulo: string;
  corpo?: string;
  lidaEm?: string;
  createdAt: string;
}

export type CategoriaArquivo = "cliente" | "producao";

export type TipoArquivo = "Arte Final" | "Fotolito" | "Arquivo DTF" | "Referência";

export interface ArquivoPedido {
  id: string;
  pedidoId: string;
  categoria: CategoriaArquivo;
  tipo: TipoArquivo;
  nome: string;
  url: string;
  enviadoPor?: string;
  enviadoPorNome?: string;
  createdAt: string;
}

export interface HistoricoItem {
  data: string;
  evento: string;
  usuario?: string;
}

/* --------- Compra de insumos --------- */

export type StatusCompra = "solicitado" | "aprovado" | "recebido";

export interface SolicitacaoCompra {
  id: string;
  pedidoId?: string;
  item: string;
  fornecedor?: string;
  valorEstimado: number;
  valorReal?: number;
  status: StatusCompra;
  observacoes?: string;
  solicitanteNome?: string;
  aprovadorNome?: string;
  aprovadoEm?: string;
  recebidoEm?: string;
  createdAt: string;
}

/* --------- Corte externo --------- */

export type CondicaoCorte = "conforme" | "defeito";

export interface CorteExterno {
  id: string;
  pedidoId: string;
  cortador: string;
  descricaoTecido?: string;
  quantidadeEnviada: number;
  dataEnvio: string;
  prazoRetorno: string;
  quantidadeRecebida?: number;
  condicao?: CondicaoCorte;
  dataRetorno?: string;
  liberado: boolean;
  observacoes?: string;
  criadoPorNome?: string;
  createdAt: string;
}

export interface Pedido {
  id: string;
  codigo: string;
  createdAt: string;
  status: PedidoStatus;
  kanban: KanbanStatus;
  historico?: HistoricoItem[];
  clienteId: string;
  nome?: string;
  telefone?: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  descontoTipo: TipoDesconto;
  desconto: number;
  valorFinal: number;
  descontoAprovacao: AprovacaoDesconto;
  tipoMalha: string;
  cor: string;
  desenho: string;
  imagem?: string;
  tamanhos: string;
  personalizacao: "DTF" | "Silk";
  pedrarias: "Sim" | "Nao";
  prazoEntrega: string;
  formaEnvio: string;
  observacoesEnvio?: string;
  pastaClienteUrl?: string;
  formaPagamento: string;
  vendedorId: string;
  vendedorNome: string;
  costureiraId?: string;
  costureiraNome?: string;
  producaoParcial?: number;
  imagemAprovada?: string;
  pedrariasAplicadas?: boolean;
  orcamentoEnviadoEm?: string;
  /* --- pagamento --- */
  condicaoPagamento?: string;
  statusPagamento: StatusPagamento;
  valorRecebido: number;
  dataPagamento?: string;
  observacoesPagamento?: string;
  /* --- prioridade / grade / personalizações --- */
  prioridade: Prioridade;
  grade: ItemGrade[];
  personalizacoes: TipoPersonalizacao[];
  ordemAplicacao?: string;
  /* --- retrabalho --- */
  retrabalhoAtivo: boolean;
  retrabalhoCount: number;
  retrabalhoMotivo?: string;
  retrabalhoDescricao?: string;
  retrabalhoQuantidade?: number;
  retrabalhoDestino?: string;
  /* --- pedrarias externas --- */
  pedrariasFornecedor?: string;
  pedrariasEnvio?: string;
  pedrariasRetorno?: string;
  /* --- expedição --- */
  transportadora?: string;
  rastreamento?: string;
  dataEnvio?: string;
  embalagem?: string;
  observacoesExpedicao?: string;
  dataEntrega?: string;
  concluidoEm?: string;
  arquivado: boolean;
  followUpEnviadoEm?: string;
}
