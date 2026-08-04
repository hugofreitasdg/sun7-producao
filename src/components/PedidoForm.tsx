import { useEffect, useState } from "react";
import { z } from "zod";
import { getVendedores, getClienteById } from "@/lib/storage";
import type { Cliente, ItemGrade, Pedido, Prioridade, TipoPersonalizacao, User } from "@/lib/types";
import type { TipoDesconto } from "@/lib/types";
import { maskMoeda, parseMoeda, formatMoeda } from "@/lib/masks";
import { ClienteSelector, faltantesCliente } from "@/components/ClienteSelector";
import { cn } from "@/lib/utils";
import {
  BlocosCamiseta,
  blocosDaGrade,
  gradeDosBlocos,
  type BlocoCamiseta,
} from "@/components/BlocosCamiseta";
import {
  CONDICOES_PAGAMENTO,
  PERSONALIZACOES,
  PRIORIDADES,
  TIPOS_DESCONTO,
  LIMITE_DESCONTO_VENDEDOR,
  calcularValorFinal,
  descontoEmReais,
  percentualDesconto,
  precisaAprovacaoDesconto,
  gradeTexto,
  totalGrade,
} from "@/lib/regras";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";

const MALHAS = ["Algodão", "Poliester", "Misto", "PV", "Outros"];
const ENVIOS = ["Retirada", "Correios", "Transportadora", "Motoboy"];
const PAGAMENTOS = ["PIX", "Dinheiro", "Cartão", "Boleto", "Transferência"];

const hoje = () => new Date().toISOString().slice(0, 10);
const centavos = (n: number) => (n ? maskMoeda(String(Math.round(n * 100))) : "");

export interface AcaoForm {
  id: string;
  label: string;
  variant?: "outline" | "default";
  validar?: boolean;
  destaque?: boolean;
}

export function PedidoForm({
  usuario,
  inicial,
  acoes,
  onAcao,
  salvando,
}: {
  usuario: User;
  inicial?: Pedido;
  acoes: AcaoForm[];
  onAcao: (id: string, dados: Partial<Pedido>, cliente: Cliente) => void;
  salvando?: boolean;
}) {
  const [vendedores, setVendedores] = useState<User[]>([]);
  const [cliente, setCliente] = useState<Cliente | null>(
    inicial ? (getClienteById(inicial.clienteId) ?? null) : null,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [resumoErro, setResumoErro] = useState("");

  const [f, setF] = useState({
    valorUnitario: inicial ? centavos(inicial.valorUnitario) : "",
    descontoTipo: (inicial?.descontoTipo ?? "valor") as TipoDesconto,
    desconto:
      inicial && inicial.desconto
        ? inicial.descontoTipo === "percentual"
          ? String(inicial.desconto)
          : centavos(inicial.desconto)
        : "",
    tipoMalha: inicial?.tipoMalha ?? "",
    cor: inicial?.cor ?? "",
    desenho: inicial?.desenho ?? "",
    imagem: inicial?.imagem ?? "",
    prazoEntrega: inicial?.prazoEntrega ?? "",
    formaEnvio: inicial?.formaEnvio ?? "",
    observacoesEnvio: inicial?.observacoesEnvio ?? "",
    pastaClienteUrl: inicial?.pastaClienteUrl ?? "",
    formaPagamento: inicial?.formaPagamento ?? "",
    condicaoPagamento: inicial?.condicaoPagamento ?? "",
    prioridade: (inicial?.prioridade ?? "normal") as Prioridade,
    pedrariasFornecedor: inicial?.pedrariasFornecedor ?? "",
    pedrariasEnvio: inicial?.pedrariasEnvio ?? "",
    pedrariasRetorno: inicial?.pedrariasRetorno ?? "",
    vendedorId: inicial?.vendedorId || (usuario.role === "vendedor" ? usuario.id : ""),
  });

  const [blocos, setBlocos] = useState<BlocoCamiseta[]>(blocosDaGrade(inicial?.grade));
  const grade: ItemGrade[] = gradeDosBlocos(blocos);
  const qtdTotal = totalGrade(grade);
  const [personalizacoes, setPersonalizacoes] = useState<TipoPersonalizacao[]>(
    inicial?.personalizacoes?.length ? inicial.personalizacoes : ["DTF"],
  );

  const temPedrarias = personalizacoes.includes("Pedrarias");

  const togglePersonalizacao = (t: TipoPersonalizacao) =>
    setPersonalizacoes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  useEffect(() => {
    getVendedores()
      .then(setVendedores)
      .catch(() => setVendedores([]));
  }, []);

  useEffect(() => {
    if (inicial) setCliente((c) => c ?? getClienteById(inicial.clienteId) ?? null);
  }, [inicial]);

  const upd = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));

  const totalAtual = parseMoeda(f.valorUnitario) * qtdTotal;
  const descontoBruto =
    f.descontoTipo === "percentual" ? Number(f.desconto.replace(",", ".")) || 0 : parseMoeda(f.desconto);
  const descontoReais = descontoEmReais(totalAtual, descontoBruto, f.descontoTipo);
  const valorFinalAtual = calcularValorFinal(totalAtual, descontoBruto, f.descontoTipo);
  const percentualAtual = percentualDesconto(totalAtual, descontoBruto, f.descontoTipo);
  const precisaAprovacao = precisaAprovacaoDesconto(totalAtual, descontoBruto, f.descontoTipo);

  const schema = z.object({
    valorUnitario: z.string().refine((v) => parseMoeda(v) > 0, "Informe o valor unitário"),
    tipoMalha: z.string().min(1, "Selecione"),
    cor: z.string().min(1, "Obrigatório"),
    desenho: z.string().min(1, "Obrigatório"),
    prazoEntrega: z.string().min(1, "Informe o prazo"),
    formaEnvio: z.string().min(1, "Selecione"),
    pastaClienteUrl: z
      .string()
      .refine((v) => !v || /^https?:\/\//i.test(v), "Informe uma URL válida (http/https)"),
    formaPagamento: z.string().min(1, "Selecione"),
    condicaoPagamento: z.string().min(1, "Selecione"),
    vendedorId: z.string().min(1, "Selecione"),
  });

  const build = (): Partial<Pedido> => {
    const vendedor = vendedores.find((v) => v.id === f.vendedorId) ?? usuario;
    const qtd = qtdTotal;
    const vUnit = parseMoeda(f.valorUnitario);
    const total = vUnit * qtd;
    const desc = descontoBruto;
    const precisa = precisaAprovacaoDesconto(total, desc, f.descontoTipo);
    return {
      clienteId: cliente?.id ?? "",
      quantidade: qtd,
      valorUnitario: vUnit,
      valorTotal: total,
      descontoTipo: f.descontoTipo,
      desconto: desc,
      valorFinal: calcularValorFinal(total, desc, f.descontoTipo),
      descontoAprovacao: precisa
        ? inicial?.descontoAprovacao === "aprovado"
          ? "aprovado"
          : "pendente"
        : "nao_requer",
      tipoMalha: f.tipoMalha,
      cor: f.cor,
      desenho: f.desenho,
      imagem: f.imagem || undefined,
      tamanhos: gradeTexto(grade),
      grade,
      personalizacoes,
      personalizacao:
        personalizacoes.includes("Silk") && !personalizacoes.includes("DTF") ? "Silk" : "DTF",
      pedrarias: temPedrarias ? "Sim" : "Nao",
      prioridade: f.prioridade,
      condicaoPagamento: f.condicaoPagamento,
      pedrariasFornecedor: temPedrarias ? f.pedrariasFornecedor || undefined : undefined,
      pedrariasEnvio: temPedrarias ? f.pedrariasEnvio || undefined : undefined,
      pedrariasRetorno: temPedrarias ? f.pedrariasRetorno || undefined : undefined,
      prazoEntrega: f.prazoEntrega,
      formaEnvio: f.formaEnvio,
      observacoesEnvio: f.observacoesEnvio.trim() || undefined,
      pastaClienteUrl: f.pastaClienteUrl.trim() || undefined,
      formaPagamento: f.formaPagamento,
      vendedorId: f.vendedorId || usuario.id,
      vendedorNome: vendedor?.nome ?? "",
    };
  };

  const disparar = (acao: AcaoForm) => {
    const faltandoCliente = faltantesCliente(cliente);
    if (faltandoCliente.length) {
      const msg = cliente
        ? `Preencha os campos obrigatórios: ${faltandoCliente.join(", ")} (dados do cliente)`
        : "Selecione ou cadastre um cliente";
      setResumoErro(msg);
      toast.error(msg);
      return;
    }
    setResumoErro("");
    if (!cliente) return;
    if (acao.validar) {
      const r = schema.safeParse(f);
      const semModelo = blocos.some((b) => !b.modelo);
      if (!r.success || !personalizacoes.length || qtdTotal < 1 || semModelo) {
        const errs: Record<string, string> = {};
        if (!r.success)
          r.error.issues.forEach((i) => {
            errs[i.path[0] as string] = i.message;
          });
        if (!personalizacoes.length)
          errs["personalizacoes"] = "Selecione ao menos uma personalização";
        if (semModelo) errs["modelo"] = "Selecione o tipo de camiseta";
        if (qtdTotal < 1) errs["grade"] = "Informe a grade de tamanhos";
        setErrors(errs);
        const rotulos: Record<string, string> = {
          valorUnitario: "Valor unitário",
          tipoMalha: "Tipo de malha",
          cor: "Cor",
          desenho: "Desenho",
          prazoEntrega: "Prazo de entrega",
          formaEnvio: "Forma de envio",
          pastaClienteUrl: "Link da pasta do cliente",
          formaPagamento: "Forma de pagamento",
          condicaoPagamento: "Condição de pagamento",
          vendedorId: "Vendedor responsável",
          personalizacoes: "Personalização",
          modelo: "Tipo de camiseta",
          grade: "Grade de tamanhos",
        };
        const msg = `Preencha os campos obrigatórios: ${Object.keys(errs)
          .map((k) => rotulos[k] ?? k)
          .join(", ")}`;
        setResumoErro(msg);
        toast.error(msg);
        return;
      }
      setErrors({});
      setResumoErro("");
    }
    onAcao(acao.id, build(), cliente);
  };

  const onFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => upd("imagem", reader.result as string);
    reader.readAsDataURL(file);
  };

  const err = (k: string) =>
    errors[k] && <p className="text-xs text-destructive mt-1">{errors[k]}</p>;
  const cls = (k: string, ok: boolean) =>
    cn(
      errors[k] && "border-destructive focus-visible:ring-destructive",
      !errors[k] && ok && "border-emerald-500/60",
    );

  return (
    <>
      <Card className="p-6 mb-6">
        <h2 className="font-semibold text-lg mb-4" style={{ color: "#1a365d" }}>
          1. Dados do Cliente
        </h2>
        <ClienteSelector cliente={cliente} onSelect={setCliente} />
      </Card>

      <Card className="p-6 mb-6">
        <h2 className="font-semibold text-lg mb-4" style={{ color: "#1a365d" }}>
          2. Dados do Pedido
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <BlocosCamiseta
              blocos={blocos}
              onChange={setBlocos}
              erro={errors["modelo"] || errors["grade"]}
            />
          </div>
          <div>
            <Label>Quantidade total *</Label>
            <Input
              readOnly
              tabIndex={-1}
              value={qtdTotal}
              className="bg-muted font-semibold"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Soma automática das grades de tamanhos
            </p>
          </div>
          <div>
            <Label>Valor unitário *</Label>
            <Input
              inputMode="numeric"
              value={f.valorUnitario}
              onChange={(e) => upd("valorUnitario", maskMoeda(e.target.value))}
              placeholder="R$ 0,00"
              className={cls("valorUnitario", parseMoeda(f.valorUnitario) > 0)}
            />
            {err("valorUnitario")}
          </div>
          <div>
            <Label>Valor total</Label>
            <Input
              readOnly
              value={formatMoeda(totalAtual)}
              className="bg-muted font-semibold"
              tabIndex={-1}
            />
          </div>
          <div>
            <Label>Desconto</Label>
            <div className="flex gap-2">
              <Select
                value={f.descontoTipo}
                onValueChange={(v) => setF((s) => ({ ...s, descontoTipo: v as TipoDesconto }))}
              >
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_DESCONTO.map((t) => (
                    <SelectItem key={t.key} value={t.key}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                inputMode="numeric"
                value={f.desconto}
                onChange={(e) =>
                  upd(
                    "desconto",
                    f.descontoTipo === "percentual"
                      ? e.target.value.replace(/[^\d.,]/g, "")
                      : maskMoeda(e.target.value),
                  )
                }
                placeholder={f.descontoTipo === "percentual" ? "0" : "R$ 0,00"}
              />
            </div>
          </div>
          <div>
            <Label>Valor final</Label>
            <Input
              readOnly
              value={formatMoeda(valorFinalAtual)}
              className="bg-muted font-semibold"
              tabIndex={-1}
            />
            {descontoReais > 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                Desconto de {formatMoeda(descontoReais)} ({percentualAtual.toFixed(1)}%)
              </p>
            )}
            {precisaAprovacao && (
              <p className="text-xs font-semibold text-amber-700 mt-1">
                Aguardando aprovação do proprietário (desconto acima de{" "}
                {LIMITE_DESCONTO_VENDEDOR}%)
              </p>
            )}
          </div>
          <div>
            <Label>Tipo de Malha *</Label>
            <Select value={f.tipoMalha} onValueChange={(v) => upd("tipoMalha", v)}>
              <SelectTrigger className={cls("tipoMalha", !!f.tipoMalha)}>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {MALHAS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("tipoMalha")}
          </div>
          <div>
            <Label>Cor *</Label>
            <Input value={f.cor} onChange={(e) => upd("cor", e.target.value)} />
            {err("cor")}
          </div>
          <div>
            <Label>Prioridade *</Label>
            <Select value={f.prioridade} onValueChange={(v) => upd("prioridade", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORIDADES.map((p) => (
                  <SelectItem key={p.key} value={p.key}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>Desenho *</Label>
            <Textarea
              value={f.desenho}
              onChange={(e) => upd("desenho", e.target.value)}
              placeholder="Descreva o desenho"
            />
            {err("desenho")}
          </div>
          <div className="md:col-span-2">
            <Label>Imagem de referência (opcional)</Label>
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
            {f.imagem && (
              <img src={f.imagem} alt="preview" className="mt-2 max-h-32 rounded border" />
            )}
          </div>
          {["proprietario", "impressor"].includes(usuario.role) && (
            <div className="md:col-span-2">
              <Label>Link da pasta do cliente (Google Drive, Dropbox, OneDrive…)</Label>
              <Input
                type="url"
                value={f.pastaClienteUrl}
                onChange={(e) => upd("pastaClienteUrl", e.target.value)}
                placeholder="https://drive.google.com/..."
              />
              {err("pastaClienteUrl")}
            </div>
          )}
          <div className="md:col-span-2">
            <Label>Personalização * (pode marcar mais de uma)</Label>
            <div className="flex flex-wrap gap-4 mt-2">
              {PERSONALIZACOES.map((p) => (
                <label key={p.key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={personalizacoes.includes(p.key)}
                    onCheckedChange={() => togglePersonalizacao(p.key)}
                  />
                  {p.label}
                </label>
              ))}
            </div>
            {err("personalizacoes")}
          </div>
          {temPedrarias && (
            <>
              <div className="md:col-span-2 rounded-md border border-amber-300 bg-amber-50 p-3">
                <p className="text-sm font-semibold text-amber-900 mb-3">
                  Pedrarias (fornecedor externo)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <Label>Fornecedor de pedrarias</Label>
                    <Input
                      value={f.pedrariasFornecedor}
                      onChange={(e) => upd("pedrariasFornecedor", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Data de envio</Label>
                    <Input
                      type="date"
                      value={f.pedrariasEnvio}
                      onChange={(e) => upd("pedrariasEnvio", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Data de retorno</Label>
                    <Input
                      type="date"
                      value={f.pedrariasRetorno}
                      onChange={(e) => upd("pedrariasRetorno", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
          <div>
            <Label>
              Data de entrega <span className="text-destructive">*</span>
            </Label>
            <Input
              type="date"
              min={inicial ? undefined : hoje()}
              value={f.prazoEntrega}
              onChange={(e) => upd("prazoEntrega", e.target.value)}
            />
            {err("prazoEntrega")}
          </div>
          <div>
            <Label>Forma de Envio *</Label>
            <Select value={f.formaEnvio} onValueChange={(v) => upd("formaEnvio", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {ENVIOS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("formaEnvio")}
          </div>
          <div className="md:col-span-2">
            <Label>Observações de envio</Label>
            <Textarea
              value={f.observacoesEnvio}
              onChange={(e) => upd("observacoesEnvio", e.target.value)}
              placeholder="Ex: entregar na portaria, ligar antes de entregar, horário comercial apenas, etc."
              rows={3}
            />
          </div>
          <div>
            <Label>Forma de Pagamento *</Label>
            <Select value={f.formaPagamento} onValueChange={(v) => upd("formaPagamento", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {PAGAMENTOS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("formaPagamento")}
          </div>
          <div>
            <Label>Condição de pagamento *</Label>
            <Select value={f.condicaoPagamento} onValueChange={(v) => upd("condicaoPagamento", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {CONDICOES_PAGAMENTO.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("condicaoPagamento")}
          </div>
          <div className="md:col-span-2">
            <Label>Vendedor Responsável *</Label>
            <Select value={f.vendedorId} onValueChange={(v) => upd("vendedorId", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {vendedores.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.nome} ({v.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("vendedorId")}
          </div>
        </div>
      </Card>

      {resumoErro && <p className="text-sm text-destructive mb-3 sm:text-right">{resumoErro}</p>}

      <div className="sticky bottom-0 z-20 -mx-4 mt-2 flex flex-col flex-wrap gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:static sm:mx-0 sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:px-0 sm:pb-4 sm:backdrop-blur-none">
        {acoes.map((a) => (
          <Button
            key={a.id}
            variant={a.variant ?? "default"}
            disabled={salvando}
            onClick={() => disparar(a)}
            className="w-full sm:w-auto min-h-12 sm:min-h-10"
            style={a.destaque ? { backgroundColor: "#e85d2f" } : undefined}
          >
            {a.label}
          </Button>
        ))}
      </div>
    </>
  );
}
