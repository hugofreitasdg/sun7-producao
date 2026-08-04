import { useEffect, useState } from "react";
import type { Atribuicao, Pedido, User } from "@/lib/types";
import { atribuirCostureiras, getAtribuicoes, getCostureiras } from "@/lib/storage";
import { totalGrade } from "@/lib/regras";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

/** Jennifer divide a facção entre uma ou mais costureiras. */
export function AtribuirCostureiras({
  pedido,
  usuario,
  onAtribuido,
}: {
  pedido: Pedido;
  usuario: User;
  onAtribuido: () => void;
}) {
  const [costureiras, setCostureiras] = useState<User[]>([]);
  const [atuais, setAtuais] = useState<Atribuicao[]>([]);
  const [sel, setSel] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const total = totalGrade(pedido.grade) || pedido.quantidade;

  useEffect(() => {
    getCostureiras()
      .then(setCostureiras)
      .catch(() => setCostureiras([]));
    getAtribuicoes(pedido.id)
      .then((lista) => {
        setAtuais(lista);
        setSel(Object.fromEntries(lista.map((a) => [a.costureiraId, String(a.quantidade)])));
      })
      .catch(() => setAtuais([]));
  }, [pedido.id]);

  const toggle = (id: string) =>
    setSel((s) => {
      const novo = { ...s };
      if (id in novo) delete novo[id];
      else novo[id] = String(total);
      return novo;
    });

  const salvar = async () => {
    const itens = Object.entries(sel).map(([id, qtd]) => ({
      costureiraId: id,
      costureiraNome: costureiras.find((c) => c.id === id)?.nome ?? "",
      quantidade: Number(qtd) || 0,
    }));
    if (!itens.length) {
      toast.error("Selecione ao menos uma costureira");
      return;
    }
    const soma = itens.reduce((s, i) => s + i.quantidade, 0);
    if (soma !== total) {
      toast.error(`A divisão soma ${soma} peça(s), mas o pedido tem ${total}`);
      return;
    }
    setSalvando(true);
    try {
      await atribuirCostureiras(pedido, itens, usuario.nome);
      toast.success("Facção atribuída");
      onAtribuido();
    } catch {
      toast.error("Não foi possível atribuir a facção");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="bg-card rounded-md p-3 border border-dashed space-y-2">
      <p className="text-xs font-medium">
        Atribuir {pedido.codigo} ({total} pçs) — pode dividir entre costureiras
      </p>
      {atuais.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          Atual: {atuais.map((a) => `${a.costureiraNome} (${a.quantidade})`).join(", ")}
        </p>
      )}
      <div className="space-y-1">
        {costureiras.map((c) => (
          <div key={c.id} className="flex items-center gap-2">
            <Checkbox checked={c.id in sel} onCheckedChange={() => toggle(c.id)} />
            <span className="text-xs flex-1 truncate">{c.nome}</span>
            <Input
              type="number"
              min={0}
              className="h-8 w-20 text-xs"
              disabled={!(c.id in sel)}
              value={sel[c.id] ?? ""}
              onChange={(e) => setSel((s) => ({ ...s, [c.id]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <Button
        size="sm"
        disabled={salvando}
        onClick={salvar}
        className="w-full"
        style={{ backgroundColor: "#1a365d" }}
      >
        Salvar atribuição
      </Button>
    </div>
  );
}
