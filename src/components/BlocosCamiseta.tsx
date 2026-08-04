import type { ItemGrade, ModeloCamiseta } from "@/lib/types";
import { MODELOS_CAMISETA, totalGrade } from "@/lib/regras";
import { GradeTamanhos } from "@/components/GradeTamanhos";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface BlocoCamiseta {
  modelo?: ModeloCamiseta;
  grade: ItemGrade[];
}

/** Converte a grade salva do pedido em blocos por modelo de camiseta. */
export function blocosDaGrade(grade?: ItemGrade[]): BlocoCamiseta[] {
  const itens = (grade ?? []).filter((g) => (Number(g.qtd) || 0) > 0);
  if (!itens.length) return [{ modelo: undefined, grade: [] }];
  const mapa = new Map<ModeloCamiseta, ItemGrade[]>();
  itens.forEach((g) => {
    const m = (g.modelo ?? "Camiseta") as ModeloCamiseta;
    mapa.set(m, [...(mapa.get(m) ?? []), { ...g, modelo: m }]);
  });
  return [...mapa.entries()].map(([modelo, g]) => ({ modelo, grade: g }));
}

/** Junta os blocos em uma única grade (cada item carrega seu modelo). */
export function gradeDosBlocos(blocos: BlocoCamiseta[]): ItemGrade[] {
  return blocos.flatMap((b) =>
    b.modelo
      ? b.grade.filter((g) => (Number(g.qtd) || 0) > 0).map((g) => ({ ...g, modelo: b.modelo }))
      : [],
  );
}

/**
 * Seletor de tipo de camiseta + grade de tamanhos, com suporte a
 * múltiplos tipos no mesmo pedido.
 */
export function BlocosCamiseta({
  blocos,
  onChange,
  erro,
}: {
  blocos: BlocoCamiseta[];
  onChange: (b: BlocoCamiseta[]) => void;
  erro?: string;
}) {
  const atualizar = (i: number, dados: Partial<BlocoCamiseta>) =>
    onChange(blocos.map((b, idx) => (idx === i ? { ...b, ...dados } : b)));

  const trocarModelo = (i: number, modelo: ModeloCamiseta) => {
    const bloco = blocos[i];
    // Baby Look não tem G1-G4: limpa os tamanhos indisponíveis
    const permitidos = modelo === "Baby Look" ? ["PP", "P", "M", "G", "GG"] : null;
    const grade = permitidos
      ? bloco.grade.filter((g) => permitidos.includes(g.tamanho))
      : bloco.grade;
    atualizar(i, { modelo, grade: grade.map((g) => ({ ...g, modelo })) });
  };

  const usados = blocos.map((b) => b.modelo).filter(Boolean) as ModeloCamiseta[];
  const podeAdicionar = usados.length === blocos.length && usados.length < MODELOS_CAMISETA.length;
  const total = blocos.reduce((s, b) => s + totalGrade(b.grade), 0);

  return (
    <div className="space-y-4">
      {blocos.map((b, i) => (
        <div key={i} className="rounded-lg border p-4 space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div className="flex-1 max-w-xs">
              <Label>Tipo de Camiseta *</Label>
              <Select
                value={b.modelo ?? ""}
                onValueChange={(v) => trocarModelo(i, v as ModeloCamiseta)}
              >
                <SelectTrigger className={cn(!b.modelo && erro && "border-destructive")}>
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {MODELOS_CAMISETA.filter(
                    (m) => m.key === b.modelo || !usados.includes(m.key),
                  ).map((m) => (
                    <SelectItem key={m.key} value={m.key}>
                      {m.label} — {m.descricao}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {blocos.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => onChange(blocos.filter((_, idx) => idx !== i))}
              >
                <Trash2 className="w-4 h-4 mr-1" /> Remover
              </Button>
            )}
          </div>

          {b.modelo ? (
            <GradeTamanhos
              modelo={b.modelo}
              grade={b.grade}
              onChange={(g) => atualizar(i, { grade: g })}
              titulo={`Grade de tamanhos — ${b.modelo} *`}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Selecione o tipo de camiseta para liberar a grade de tamanhos.
            </p>
          )}
        </div>
      ))}

      {podeAdicionar && (
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange([...blocos, { modelo: undefined, grade: [] }])}
        >
          <Plus className="w-4 h-4 mr-1" /> Adicionar tipo de camiseta
        </Button>
      )}

      <p className="text-sm">
        Quantidade Total do Pedido: <span className="font-bold">{total}</span> peça(s)
      </p>
      {erro && <p className="text-xs text-destructive">{erro}</p>}
    </div>
  );
}