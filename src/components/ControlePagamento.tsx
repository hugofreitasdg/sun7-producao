import { useEffect, useState } from "react";
import type { Pagamento, Pedido, User } from "@/lib/types";
import { getPagamentos, registrarPagamento } from "@/lib/storage";
import { PAGAMENTO_BADGE, PAGAMENTO_LABEL } from "@/lib/regras";
import { formatMoeda, maskMoeda, parseMoeda } from "@/lib/masks";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Wallet } from "lucide-react";

export function PagamentoBadge({ p, className }: { p: Pedido; className?: string }) {
  const status = p.statusPagamento ?? "pendente";
  return (
    <span
      className={cn(
        "text-[10px] font-semibold px-2 py-0.5 rounded-full",
        PAGAMENTO_BADGE[status],
        className,
      )}
    >
      {PAGAMENTO_LABEL[status]}
    </span>
  );
}

export function ControlePagamento({
  pedido,
  usuario,
  onAtualizado,
}: {
  pedido: Pedido;
  usuario: User;
  onAtualizado: (p: Pedido) => void;
}) {
  const [lista, setLista] = useState<Pagamento[]>([]);
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    getPagamentos(pedido.id)
      .then(setLista)
      .catch(() => setLista([]));
  }, [pedido.id]);

  const salvar = async () => {
    const v = parseMoeda(valor);
    if (v <= 0) {
      toast.error("Informe o valor recebido");
      return;
    }
    setSalvando(true);
    try {
      const atualizado = await registrarPagamento(
        pedido,
        { valor: v, data, observacoes: obs.trim() || undefined },
        usuario.nome,
      );
      onAtualizado(atualizado);
      setLista(await getPagamentos(pedido.id));
      setValor("");
      setObs("");
      setAberto(false);
      toast.success("Pagamento registrado");
    } catch {
      toast.error("Não foi possível registrar o pagamento");
    } finally {
      setSalvando(false);
    }
  };

  const saldo = (pedido.valorTotal ?? 0) - (pedido.valorRecebido ?? 0);

  return (
    <Card className="p-6 mb-6">
      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
        <h2 className="font-semibold text-lg flex items-center gap-2" style={{ color: "#1a365d" }}>
          <Wallet className="w-5 h-5" /> Controle de Pagamento
        </h2>
        <PagamentoBadge p={pedido} className="text-xs px-3 py-1" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
        <Info label="Condição" valor={pedido.condicaoPagamento || "-"} />
        <Info label="Valor total" valor={formatMoeda(pedido.valorTotal ?? 0)} />
        <Info label="Valor recebido" valor={formatMoeda(pedido.valorRecebido ?? 0)} />
        <Info label="Saldo em aberto" valor={formatMoeda(saldo > 0 ? saldo : 0)} />
        <Info
          label="Data do último pagamento"
          valor={
            pedido.dataPagamento
              ? new Date(`${pedido.dataPagamento}T12:00:00`).toLocaleDateString("pt-BR")
              : "-"
          }
        />
      </div>

      {lista.length > 0 && (
        <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
          {lista.map((pg) => (
            <li key={pg.id}>
              {pg.data
                ? new Date(`${pg.data}T12:00:00`).toLocaleDateString("pt-BR")
                : new Date(pg.createdAt).toLocaleDateString("pt-BR")}
              {" — "}
              <span className="font-semibold text-foreground">{formatMoeda(pg.valor)}</span>
              {pg.autorNome ? ` · ${pg.autorNome}` : ""}
              {pg.observacoes ? ` · ${pg.observacoes}` : ""}
            </li>
          ))}
        </ul>
      )}

      {!aberto ? (
        <Button
          className="mt-4 w-full sm:w-auto min-h-12 sm:min-h-10"
          style={{ backgroundColor: "#e85d2f" }}
          onClick={() => setAberto(true)}
        >
          Registrar Pagamento
        </Button>
      ) : (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t pt-4">
          <div>
            <Label>Valor recebido *</Label>
            <Input
              inputMode="numeric"
              value={valor}
              onChange={(e) => setValor(maskMoeda(e.target.value))}
              placeholder="R$ 0,00"
            />
          </div>
          <div>
            <Label>Data do pagamento</Label>
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Observações</Label>
            <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} />
          </div>
          <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
            <Button
              disabled={salvando}
              onClick={salvar}
              className="min-h-12 sm:min-h-10"
              style={{ backgroundColor: "#1a365d" }}
            >
              Salvar pagamento
            </Button>
            <Button
              variant="outline"
              className="min-h-12 sm:min-h-10"
              onClick={() => setAberto(false)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Info({ label, valor }: { label: string; valor: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold">{valor}</p>
    </div>
  );
}
