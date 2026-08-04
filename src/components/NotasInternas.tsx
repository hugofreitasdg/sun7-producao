import { useEffect, useState } from "react";
import type { NotaInterna, Pedido, TipoNota, User } from "@/lib/types";
import { adicionarNota, getNotas } from "@/lib/storage";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const TIPOS: { key: TipoNota; label: string; classe: string }[] = [
  { key: "geral", label: "Geral", classe: "border-l-slate-400 bg-muted/50" },
  { key: "problema", label: "Problema", classe: "border-l-red-500 bg-red-50" },
  { key: "atualizacao", label: "Atualização", classe: "border-l-blue-500 bg-blue-50" },
  { key: "resolvido", label: "Resolvido", classe: "border-l-emerald-500 bg-emerald-50" },
];

const classeTipo = (t: TipoNota) => TIPOS.find((x) => x.key === t)?.classe ?? TIPOS[0].classe;
const labelTipo = (t: TipoNota) => TIPOS.find((x) => x.key === t)?.label ?? "Geral";

export function NotasInternas({ pedido, usuario }: { pedido: Pedido; usuario: User }) {
  const [notas, setNotas] = useState<NotaInterna[]>([]);
  const [texto, setTexto] = useState("");
  const [tipo, setTipo] = useState<TipoNota>("geral");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    getNotas(pedido.id)
      .then(setNotas)
      .catch(() => setNotas([]));
  }, [pedido.id]);

  const salvar = async () => {
    const t = texto.trim();
    if (!t) {
      toast.error("Escreva a nota antes de salvar");
      return;
    }
    setSalvando(true);
    try {
      await adicionarNota(pedido, tipo, t, usuario);
      setNotas(await getNotas(pedido.id));
      setTexto("");
      setTipo("geral");
      toast.success(
        tipo === "problema" ? "Nota criada — Jennifer foi notificada" : "Nota adicionada",
      );
    } catch {
      toast.error("Não foi possível salvar a nota");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-3">
        <div>
          <Label>Tipo da nota</Label>
          <Select value={tipo} onValueChange={(v) => setTipo(v as TipoNota)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIPOS.map((t) => (
                <SelectItem key={t.key} value={t.key}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Nota</Label>
          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={3}
            placeholder="Escreva a observação interna…"
          />
        </div>
      </div>
      <Button
        disabled={salvando}
        onClick={salvar}
        className="w-full sm:w-auto min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
      >
        Adicionar nota
      </Button>

      {notas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma nota interna neste pedido.</p>
      ) : (
        <ul className="space-y-2">
          {notas.map((n) => (
            <li
              key={n.id}
              className={cn("rounded-md border border-l-4 p-3 text-sm", classeTipo(n.tipo))}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold uppercase">{labelTipo(n.tipo)}</span>
                <span className="text-xs text-muted-foreground">
                  {n.autorNome ?? "—"} · {new Date(n.createdAt).toLocaleString("pt-BR")}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{n.texto}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
