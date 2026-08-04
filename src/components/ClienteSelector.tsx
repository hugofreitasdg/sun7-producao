import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buscarClientes, saveCliente } from "@/lib/storage";
import { maskCEP, maskCNPJ, maskCPF, maskTelefone } from "@/lib/masks";
import type { Cliente } from "@/lib/types";
import { Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/** Campos obrigatórios do cliente que valem para orçamento e pedido. */
export function faltantesCliente(c: Cliente | null): string[] {
  if (!c) return ["Cliente"];
  const faltando: string[] = [];
  if (!c.nome || c.nome.trim().length < 2) faltando.push("Nome");
  if ((c.telefone ?? "").replace(/\D/g, "").length < 10) faltando.push("Telefone");
  if (!c.email || !EMAIL_RE.test(c.email)) faltando.push("E-mail");
  const doc = ((c.tipo === "PJ" ? c.cnpj : c.cpf) ?? "").replace(/\D/g, "");
  if (c.tipo === "PJ" ? doc.length !== 14 : doc.length !== 11)
    faltando.push(c.tipo === "PJ" ? "CNPJ" : "CPF");
  return faltando;
}

export const Obrigatorio = () => <span className="text-destructive">*</span>;

export const ESTADOS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];

export function ClienteResumo({ c }: { c: Cliente }) {
  return (
    <div className="text-sm space-y-0.5">
      <p className="font-semibold">{c.nome}</p>
      <p className="text-muted-foreground text-xs">
        {c.tipo === "PF" ? `CPF ${c.cpf}` : `CNPJ ${c.cnpj}`} · {c.telefone}
      </p>
      <p className="text-muted-foreground text-xs">{c.email ?? "sem e-mail"}</p>
      <p className="text-muted-foreground text-xs">
        {c.tipo === "PF"
          ? `CEP ${c.cep ?? "-"} , nº ${c.numero ?? "-"}`
          : `Estado: ${c.estado ?? "-"}`}
      </p>
    </div>
  );
}

export function ClienteSelector({
  cliente,
  onSelect,
}: {
  cliente: Cliente | null;
  onSelect: (c: Cliente | null) => void;
}) {
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<Cliente[] | null>(null);
  const [cadastrando, setCadastrando] = useState(false);

  const buscar = async (valor = termo) => {
    if (!valor.trim()) {
      setResultados(null);
      return;
    }
    try {
      setResultados(await buscarClientes(valor));
    } catch {
      toast.error("Não foi possível buscar clientes");
    }
  };

  const buscarRef = useRef(buscar);
  buscarRef.current = buscar;

  // Busca automática enquanto digita (a partir de 2 caracteres), com debounce.
  useEffect(() => {
    if (cliente || cadastrando) return;
    const t = termo.trim();
    if (t.length < 2) {
      setResultados(null);
      return;
    }
    const timer = setTimeout(() => void buscarRef.current(t), 350);
    return () => clearTimeout(timer);
  }, [termo, cliente, cadastrando]);

  if (cliente) {
    const faltando = faltantesCliente(cliente);
    if (cadastrando)
      return (
        <NovoClienteForm
          inicial={cliente}
          onCancel={() => setCadastrando(false)}
          onSaved={(c) => {
            setCadastrando(false);
            onSelect(c);
          }}
        />
      );
    return (
      <>
        <div
          className={
            "flex items-start justify-between gap-4 rounded-md border p-4 bg-muted/40 " +
            (faltando.length ? "border-destructive" : "")
          }
        >
          <ClienteResumo c={cliente} />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onSelect(null);
              setResultados(null);
              setTermo("");
            }}
          >
            <X className="w-4 h-4 mr-1" /> Trocar
          </Button>
        </div>
        {faltando.length > 0 && (
          <div className="mt-2">
            <p className="text-sm text-destructive">
              Preencha os campos obrigatórios: {faltando.join(", ")}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => setCadastrando(true)}
            >
              Completar cadastro do cliente
            </Button>
          </div>
        )}
      </>
    );
  }

  if (cadastrando) {
    return (
      <NovoClienteForm
        termoInicial={termo}
        onCancel={() => setCadastrando(false)}
        onSaved={(c) => {
          setCadastrando(false);
          onSelect(c);
        }}
      />
    );
  }

  return (
    <div>
      <Label>Buscar cliente (nome, CPF ou CNPJ)</Label>
      <div className="flex gap-2 mt-1">
        <Input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void buscar())}
          placeholder="Digite o nome, CPF ou CNPJ"
        />
        <Button type="button" variant="outline" onClick={() => void buscar()}>
          <Search className="w-4 h-4 mr-1" /> Buscar
        </Button>
      </div>

      {resultados !== null && (
        <div className="mt-4 space-y-2">
          {resultados.length === 0 ? (
            <div className="rounded-md border border-dashed p-4 text-center">
              <p className="text-sm text-muted-foreground mb-3">
                Nenhum cliente encontrado para "{termo}".
              </p>
              <Button
                type="button"
                onClick={() => setCadastrando(true)}
                style={{ backgroundColor: "#e85d2f" }}
              >
                <UserPlus className="w-4 h-4 mr-1" /> Cadastrar novo cliente
              </Button>
            </div>
          ) : (
            <>
              {resultados.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelect(c)}
                  className="w-full text-left rounded-md border p-3 hover:bg-muted transition-colors"
                >
                  <ClienteResumo c={c} />
                </button>
              ))}
              <Button type="button" variant="outline" onClick={() => setCadastrando(true)}>
                <UserPlus className="w-4 h-4 mr-1" /> Cadastrar novo cliente
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function NovoClienteForm({
  termoInicial = "",
  inicial,
  onCancel,
  onSaved,
}: {
  termoInicial?: string;
  inicial?: Cliente;
  onCancel: () => void;
  onSaved: (c: Cliente) => void;
}) {
  const [f, setF] = useState({
    tipo: inicial?.tipo ?? ("PF" as "PF" | "PJ"),
    nome: inicial?.nome ?? (/\d/.test(termoInicial) ? "" : termoInicial),
    cpf: inicial?.cpf ?? "",
    cnpj: inicial?.cnpj ?? "",
    telefone: inicial?.telefone ?? "",
    email: inicial?.email ?? "",
    cep: inicial?.cep ?? "",
    numero: inicial?.numero ?? "",
    dataNascimento: inicial?.dataNascimento ?? "",
    estado: inicial?.estado ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [resumoErro, setResumoErro] = useState("");
  const upd = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));
  const err = (k: string) =>
    errors[k] && <p className="text-xs text-destructive mt-1">{errors[k]}</p>;
  /** borda vermelha se inválido após tentar salvar, verde sutil se preenchido ok */
  const cls = (k: keyof typeof f, ok: boolean) =>
    cn(
      errors[k] && "border-destructive focus-visible:ring-destructive",
      !errors[k] && f[k] && ok && "border-emerald-500/60",
    );
  const okTel = f.telefone.replace(/\D/g, "").length >= 10;
  const okEmail = EMAIL_RE.test(f.email);
  const okCpf = f.cpf.replace(/\D/g, "").length === 11;
  const okCnpj = f.cnpj.replace(/\D/g, "").length === 14;

  const salvar = async () => {
    const schema = z.object({
      nome: z.string().trim().min(2, "Informe o nome"),
      telefone: z
        .string()
        .refine((v) => v.replace(/\D/g, "").length >= 10, "Telefone inválido (DDD + número)"),
      email: z.string().refine((v) => EMAIL_RE.test(v), "E-mail inválido (ex: nome@dominio.com)"),
      cpf:
        f.tipo === "PF"
          ? z.string().refine((v) => v.replace(/\D/g, "").length === 11, "CPF inválido")
          : z.string().optional(),
      dataNascimento: f.tipo === "PF" ? z.string().min(1, "Obrigatório") : z.string().optional(),
      cep: f.tipo === "PF" ? z.string().min(9, "CEP inválido") : z.string().optional(),
      numero: f.tipo === "PF" ? z.string().min(1, "Obrigatório") : z.string().optional(),
      cnpj:
        f.tipo === "PJ"
          ? z.string().refine((v) => v.replace(/\D/g, "").length === 14, "CNPJ inválido")
          : z.string().optional(),
      estado: f.tipo === "PJ" ? z.string().min(2, "Selecione") : z.string().optional(),
    });
    const rotulos: Record<string, string> = {
      nome: f.tipo === "PF" ? "Nome" : "Razão Social",
      telefone: "Telefone",
      email: "E-mail",
      cpf: "CPF",
      cnpj: "CNPJ",
      dataNascimento: "Data de Nascimento",
      cep: "CEP",
      numero: "Número",
      estado: "Estado",
    };
    const r = schema.safeParse(f);
    if (!r.success) {
      const e: Record<string, string> = {};
      r.error.issues.forEach((i) => {
        e[i.path[0] as string] = i.message;
      });
      setErrors(e);
      const lista = Object.keys(e).map((k) => rotulos[k] ?? k);
      const msg = `Preencha os campos obrigatórios: ${lista.join(", ")}`;
      setResumoErro(msg);
      toast.error(msg);
      return;
    }
    setErrors({});
    setResumoErro("");
    const dados = {
      id: inicial?.id,
      tipo: f.tipo,
      nome: f.nome.trim(),
      cpf: f.tipo === "PF" ? f.cpf : undefined,
      cnpj: f.tipo === "PJ" ? f.cnpj : undefined,
      telefone: f.telefone,
      email: f.email.trim(),
      cep: f.tipo === "PF" ? f.cep : undefined,
      numero: f.tipo === "PF" ? f.numero : undefined,
      dataNascimento: f.tipo === "PF" ? f.dataNascimento : undefined,
      estado: f.tipo === "PJ" ? f.estado : undefined,
    };
    try {
      const cliente = await saveCliente(dados);
      toast.success(inicial ? "Cliente atualizado" : "Cliente cadastrado");
      onSaved(cliente);
    } catch {
      toast.error("Não foi possível salvar o cliente");
    }
  };

  return (
    <div className="rounded-md border p-4">
      <h3 className="font-semibold mb-3" style={{ color: "#1a365d" }}>
        {inicial ? "Editar cliente" : "Cadastrar novo cliente"}
      </h3>
      <div className="mb-4">
        <Label>Tipo de Cliente *</Label>
        <RadioGroup
          value={f.tipo}
          onValueChange={(v) => upd("tipo", v)}
          className="flex gap-4 mt-2"
        >
          <label className="flex items-center gap-2">
            <RadioGroupItem value="PF" /> Pessoa Física
          </label>
          <label className="flex items-center gap-2">
            <RadioGroupItem value="PJ" /> Pessoa Jurídica
          </label>
        </RadioGroup>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label>
            {f.tipo === "PF" ? "Nome" : "Razão Social"} <Obrigatorio />
          </Label>
          <Input
            value={f.nome}
            onChange={(e) => upd("nome", e.target.value)}
            className={cls("nome", f.nome.trim().length >= 2)}
          />
          {err("nome")}
        </div>
        {f.tipo === "PF" ? (
          <>
            <div>
              <Label>
                CPF <Obrigatorio />
              </Label>
              <Input
                value={f.cpf}
                onChange={(e) => upd("cpf", maskCPF(e.target.value))}
                placeholder="000.000.000-00"
                inputMode="numeric"
                className={cls("cpf", okCpf)}
              />
              {err("cpf")}
            </div>
            <div>
              <Label>
                Data de Nascimento <Obrigatorio />
              </Label>
              <Input
                type="date"
                value={f.dataNascimento}
                onChange={(e) => upd("dataNascimento", e.target.value)}
                className={cls("dataNascimento", !!f.dataNascimento)}
              />
              {err("dataNascimento")}
            </div>
            <div>
              <Label>
                CEP <Obrigatorio />
              </Label>
              <Input
                value={f.cep}
                onChange={(e) => upd("cep", maskCEP(e.target.value))}
                placeholder="00000-000"
                inputMode="numeric"
                className={cls("cep", f.cep.length === 9)}
              />
              {err("cep")}
            </div>
            <div>
              <Label>
                Número <Obrigatorio />
              </Label>
              <Input
                value={f.numero}
                onChange={(e) => upd("numero", e.target.value)}
                className={cls("numero", !!f.numero)}
              />
              {err("numero")}
            </div>
          </>
        ) : (
          <>
            <div>
              <Label>
                CNPJ <Obrigatorio />
              </Label>
              <Input
                value={f.cnpj}
                onChange={(e) => upd("cnpj", maskCNPJ(e.target.value))}
                placeholder="00.000.000/0000-00"
                inputMode="numeric"
                className={cls("cnpj", okCnpj)}
              />
              {err("cnpj")}
            </div>
            <div>
              <Label>
                Estado <Obrigatorio />
              </Label>
              <Select value={f.estado} onValueChange={(v) => upd("estado", v)}>
                <SelectTrigger className={cls("estado", !!f.estado)}>
                  <SelectValue placeholder="UF" />
                </SelectTrigger>
                <SelectContent>
                  {ESTADOS.map((e) => (
                    <SelectItem key={e} value={e}>
                      {e}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {err("estado")}
            </div>
          </>
        )}
        <div>
          <Label>
            Telefone <Obrigatorio />
          </Label>
          <Input
            value={f.telefone}
            onChange={(e) => upd("telefone", maskTelefone(e.target.value))}
            placeholder="(00) 00000-0000"
            inputMode="numeric"
            className={cls("telefone", okTel)}
          />
          {err("telefone")}
        </div>
        <div>
          <Label>
            E-mail <Obrigatorio />
          </Label>
          <Input
            type="email"
            value={f.email}
            onChange={(e) => upd("email", e.target.value)}
            placeholder="nome@dominio.com"
            className={cls("email", okEmail)}
          />
          {err("email")}
        </div>
      </div>
      {resumoErro && <p className="text-sm text-destructive mt-4">{resumoErro}</p>}
      <div className="flex gap-2 justify-end mt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="button" onClick={salvar} style={{ backgroundColor: "#e85d2f" }}>
          Salvar cliente
        </Button>
      </div>
    </div>
  );
}
