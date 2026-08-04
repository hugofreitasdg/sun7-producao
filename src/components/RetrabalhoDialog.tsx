import { useState } from "react";
import type { Pedido, User } from "@/lib/types";
import { registrarRetrabalho } from "@/lib/storage";
import { DESTINOS_RETRABALHO, MOTIVOS_RETRABALHO, etapaRetrabalho } from "@/lib/regras";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { RotateCcw } from "lucide-react";

export function RetrabalhoBadge({ p }: { p: Pedido }) {
  if (!p.retrabalhoAtivo) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
      <RotateCcw className="w-3 h-3" /> RETRABALHO
    </span>
  );
}

export function RetrabalhoDialog({
  pedido,
  usuario,
  onConcluido,
}: {
  pedido: Pedido;
  usuario: User;
  onConcluido: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [destino, setDestino] = useState("");
  const [salvando, setSalvando] = useState(false);

  const confirmar = async () => {
    if (!motivo || !destino || !descricao.trim()) {
      toast.error("Preencha motivo, descrição e destino");
      return;
    }
    setSalvando(true);
    try {
      await registrarRetrabalho(
        pedido,
        {
          motivo,
          descricao: descricao.trim(),
          quantidade: Number(quantidade) || 0,
          destino,
        },
        etapaRetrabalho(destino),
        usuario,
      );
      toast.success(`Pedido ${pedido.codigo} devolvido para ${destino}`);
      setAberto(false);
      setMotivo("");
      setDescricao("");
      setQuantidade("");
      setDestino("");
      onConcluido();
    } catch {
      toast.error("Não foi possível registrar o retrabalho");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      <Button
        variant="outline"
        className="w-full mt-2 min-h-12 sm:min-h-10 border-red-300 text-red-700"
        onClick={() => setAberto(true)}
      >
        <RotateCcw className="w-4 h-4 mr-1" /> Rejeitar com Retrabalho
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Rejeitar {pedido.codigo} com retrabalho</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Motivo *</Label>
              <Select value={motivo} onValueChange={setMotivo}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o motivo" />
                </SelectTrigger>
                <SelectContent>
                  {MOTIVOS_RETRABALHO.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Descrição do problema *</Label>
              <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} />
            </div>
            <div>
              <Label>Quantidade rejeitada</Label>
              <Input
                type="number"
                min={0}
                max={pedido.quantidade}
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
              />
            </div>
            <div>
              <Label>Devolver para *</Label>
              <Select value={destino} onValueChange={setDestino}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o destino" />
                </SelectTrigger>
                <SelectContent>
                  {DESTINOS_RETRABALHO.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              disabled={salvando}
              onClick={confirmar}
              className="w-full min-h-12 sm:min-h-10 bg-red-600 hover:bg-red-700 text-white"
            >
              Confirmar retrabalho
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
