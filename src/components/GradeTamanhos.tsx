import { useState } from "react";
import type { ItemGrade, ModeloCamiseta } from "@/lib/types";
import {
  MODELO_BADGE,
  gradeDoModelo,
  modelosDoPedido,
  tamanhosDoModelo,
  totalGrade,
} from "@/lib/regras";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/** Editor de grade de tamanhos com quantidade por tamanho. */
export function GradeTamanhos({
  grade,
  onChange,
  quantidadeReferencia,
  titulo = "Grade de tamanhos *",
  modelo,
}: {
  grade: ItemGrade[];
  onChange: (g: ItemGrade[]) => void;
  quantidadeReferencia?: number;
  titulo?: string;
  modelo?: ModeloCamiseta;
}) {
  const [novo, setNovo] = useState("");

  const base = tamanhosDoModelo(modelo);
  const tamanhos = [
    ...base,
    ...grade.map((g) => g.tamanho).filter((t) => !base.includes(t)),
  ];

  const valor = (t: string) => grade.find((g) => g.tamanho === t)?.qtd ?? 0;

  const setQtd = (t: string, qtd: number) => {
    const outros = grade.filter((g) => g.tamanho !== t);
    onChange(qtd > 0 ? [...outros, { tamanho: t, qtd, ...(modelo ? { modelo } : {}) }] : outros);
  };

  const adicionar = () => {
    const t = novo.trim().toUpperCase();
    if (!t || tamanhos.includes(t)) return;
    onChange([...grade, { tamanho: t, qtd: 0, ...(modelo ? { modelo } : {}) }]);
    setNovo("");
  };

  const total = totalGrade(grade);
  const divergente = quantidadeReferencia !== undefined && total !== quantidadeReferencia;

  return (
    <div>
      <Label>{titulo}</Label>
      <div className="mt-2 grid grid-cols-3 sm:grid-cols-6 gap-2">
        {tamanhos.map((t) => (
          <div key={t} className="rounded-md border p-2">
            <p className="text-xs font-semibold text-center mb-1">{t}</p>
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              className="h-9 text-center"
              value={valor(t) || ""}
              onChange={(e) => setQtd(t, Number(e.target.value) || 0)}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-2 mt-2">
        <Input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          placeholder="Tamanho personalizado (ex: XG3)"
          className="max-w-56"
        />
        <Button type="button" variant="outline" onClick={adicionar} className="shrink-0">
          <Plus className="w-4 h-4 mr-1" /> Adicionar
        </Button>
      </div>
      <p className="mt-2 text-sm">
        Quantidade total da grade: <span className="font-bold">{total}</span>
      </p>
      {divergente && (
        <p className="text-xs text-destructive mt-1">
          Atenção: a grade soma {total} peça(s), mas o campo “Quantidade” está com{" "}
          {quantidadeReferencia}.
        </p>
      )}
    </div>
  );
}

/** Exibição somente leitura da grade. */
export function GradeResumo({ grade, className }: { grade?: ItemGrade[]; className?: string }) {
  const itens = (grade ?? []).filter((g) => g.qtd > 0);
  if (!itens.length) return null;
  const modelos = modelosDoPedido(itens);
  if (modelos.length > 1 || itens.some((i) => i.modelo)) {
    return (
      <div className={cn("space-y-1.5", className)}>
        {modelos.map((m) => (
          <div key={m} className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", MODELO_BADGE[m])}
            >
              {m.toUpperCase()}
            </span>
            {gradeDoModelo(itens, m).map((g) => (
              <span
                key={`${m}-${g.tamanho}`}
                className="text-xs rounded-full border px-2 py-0.5 bg-muted"
              >
                {g.tamanho}: <span className="font-semibold">{g.qtd}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={className}>
      <div className="flex flex-wrap gap-1.5">
        {itens.map((g) => (
          <span key={g.tamanho} className="text-xs rounded-full border px-2 py-0.5 bg-muted">
            {g.tamanho}: <span className="font-semibold">{g.qtd}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
