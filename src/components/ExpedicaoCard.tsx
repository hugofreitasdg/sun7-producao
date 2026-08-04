import { useState } from "react";
import type { ItemGrade, Pedido, User } from "@/lib/types";
import { registrarHistorico, notificar } from "@/lib/storage";
import { GradeTamanhos, GradeResumo } from "@/components/GradeTamanhos";
import {
  TRANSPORTADORAS,
  embalagemSugerida,
  linkRastreio,
  textoFollowUp,
  totalGrade,
} from "@/lib/regras";
import { linkWhatsApp } from "@/lib/orcamento";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { MessageCircle, Truck, AlertTriangle, CheckCircle2 } from "lucide-react";

/** Tela de expedição da Erineide: conferência por tamanho, transporte e follow-up. */
export function ExpedicaoCard({
  pedido,
  usuario,
  cliente,
  telefone,
  onAtualizado,
}: {
  pedido: Pedido;
  usuario: User;
  cliente?: string;
  telefone?: string;
  onAtualizado: () => void;
}) {
  const [conferencia, setConferencia] = useState<ItemGrade[]>(pedido.grade ?? []);
  const [transportadora, setTransportadora] = useState(pedido.transportadora ?? "");
  const [rastreamento, setRastreamento] = useState(pedido.rastreamento ?? "");
  const [dataEnvio, setDataEnvio] = useState(
    pedido.dataEnvio ?? new Date().toISOString().slice(0, 10),
  );
  const [embalagem, setEmbalagem] = useState(pedido.embalagem ?? embalagemSugerida(pedido));
  const [obs, setObs] = useState(pedido.observacoesExpedicao ?? "");
  const [dataEntrega, setDataEntrega] = useState(pedido.dataEntrega ?? "");
  const [salvando, setSalvando] = useState(false);

  const totalPedido = totalGrade(pedido.grade) || pedido.quantidade;
  const totalConferido = totalGrade(conferencia);
  const divergencia = totalConferido !== totalPedido;

  const expedir = async () => {
    if (!transportadora) {
      toast.error("Selecione a empresa de transporte");
      return;
    }
    setSalvando(true);
    try {
      const atualizado: Pedido = {
        ...pedido,
        status: "concluido",
        kanban: "entregue",
        transportadora,
        rastreamento: rastreamento.trim() || undefined,
        dataEnvio,
        embalagem,
        observacoesExpedicao: obs.trim() || undefined,
        concluidoEm: new Date().toISOString(),
      };
      await registrarHistorico(
        atualizado,
        `Pedido expedido por ${transportadora}${rastreamento ? ` (rastreio ${rastreamento})` : ""} — conferido ${totalConferido}/${totalPedido} peças${divergencia ? " COM DIVERGÊNCIA" : ""}`,
        usuario.nome,
      );
      await notificar({
        usuarioDestino: pedido.vendedorId || undefined,
        perfilDestino: pedido.vendedorId ? undefined : "vendedor",
        pedidoId: pedido.id,
        kind: "pedido_expedido",
        titulo: `Pedido ${pedido.codigo} expedido`,
        corpo: `Enviado por ${transportadora}${rastreamento ? ` — rastreio ${rastreamento}` : ""}`,
      });
      if (divergencia) {
        await notificar({
          perfilDestino: "gerente",
          pedidoId: pedido.id,
          kind: "divergencia_expedicao",
          titulo: `Divergência na expedição de ${pedido.codigo}`,
          corpo: `Conferido ${totalConferido} de ${totalPedido} peças`,
        });
      }
      toast.success("Pedido marcado como expedido");
      onAtualizado();
    } catch {
      toast.error("Não foi possível registrar a expedição");
    } finally {
      setSalvando(false);
    }
  };

  const confirmarEntrega = async () => {
    if (!dataEntrega) {
      toast.error("Informe a data da entrega");
      return;
    }
    try {
      await registrarHistorico(
        { ...pedido, dataEntrega },
        `Entrega confirmada em ${new Date(`${dataEntrega}T12:00:00`).toLocaleDateString("pt-BR")}`,
        usuario.nome,
      );
      toast.success("Entrega confirmada");
      onAtualizado();
    } catch {
      toast.error("Não foi possível confirmar a entrega");
    }
  };

  const enviarFollowUp = async () => {
    window.open(linkWhatsApp(telefone, textoFollowUp(pedido, cliente)), "_blank", "noopener");
    try {
      await registrarHistorico(
        { ...pedido, followUpEnviadoEm: new Date().toISOString() },
        "Follow-up de envio enviado ao cliente",
        usuario.nome,
      );
      onAtualizado();
    } catch {
      /* follow-up é informativo */
    }
  };

  const rastreio = linkRastreio({ ...pedido, transportadora, rastreamento });
  const jaExpedido = pedido.status === "concluido" || pedido.status === "arquivado";

  return (
    <Card className="p-4 space-y-4">
      <div>
        <p className="font-semibold flex items-center gap-2">
          <Truck className="w-4 h-4" /> Expedição — {pedido.codigo}
        </p>
        <p className="text-xs text-muted-foreground">
          {cliente ?? "Cliente"} · {totalPedido} peça(s)
        </p>
      </div>

      {!jaExpedido ? (
        <>
          <div>
            <p className="text-xs text-muted-foreground mb-1">Grade do pedido</p>
            <GradeResumo grade={pedido.grade} />
          </div>
          <GradeTamanhos
            grade={conferencia}
            onChange={setConferencia}
            titulo="Conferência por tamanho"
            quantidadeReferencia={totalPedido}
          />
          {divergencia && (
            <div className="rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Divergência: conferido {totalConferido} de {totalPedido} peça(s). A gerência será
              alertada ao expedir.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Empresa de transporte *</Label>
              <Select value={transportadora} onValueChange={setTransportadora}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {TRANSPORTADORAS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Número de rastreamento</Label>
              <Input value={rastreamento} onChange={(e) => setRastreamento(e.target.value)} />
            </div>
            <div>
              <Label>Data de envio</Label>
              <Input type="date" value={dataEnvio} onChange={(e) => setDataEnvio(e.target.value)} />
            </div>
            <div>
              <Label>Condição de embalagem</Label>
              <Select value={embalagem} onValueChange={setEmbalagem}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Caixa Preta (normal)">Caixa Preta (normal)</SelectItem>
                  <SelectItem value="Caixa Vermelha (urgente)">Caixa Vermelha (urgente)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Sugerido pela prioridade: {embalagemSugerida(pedido)}
              </p>
            </div>
            <div className="sm:col-span-2">
              <Label>Observações de expedição</Label>
              <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} />
            </div>
          </div>

          {rastreio && (
            <a
              href={rastreio}
              target="_blank"
              rel="noreferrer"
              className="text-xs underline text-primary"
            >
              Rastrear nos Correios
            </a>
          )}

          <Button
            disabled={salvando}
            onClick={expedir}
            className="w-full min-h-12 sm:min-h-10"
            style={{ backgroundColor: "#e85d2f" }}
          >
            Marcar como Expedido
          </Button>
        </>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="flex items-center gap-2 text-emerald-700 font-medium">
            <CheckCircle2 className="w-4 h-4" /> Pedido expedido
            {pedido.transportadora ? ` por ${pedido.transportadora}` : ""}
          </p>
          {rastreio && (
            <a
              href={rastreio}
              target="_blank"
              rel="noreferrer"
              className="text-xs underline text-primary block"
            >
              Rastrear nos Correios ({pedido.rastreamento})
            </a>
          )}
          <Button
            className="w-full min-h-12 sm:min-h-10"
            style={{ backgroundColor: "#25D366", color: "#fff" }}
            onClick={enviarFollowUp}
          >
            <MessageCircle className="w-4 h-4 mr-1" /> Enviar follow-up ao cliente
          </Button>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-end">
            <div>
              <Label>Data da entrega</Label>
              <Input
                type="date"
                value={dataEntrega}
                onChange={(e) => setDataEntrega(e.target.value)}
              />
            </div>
            <Button variant="outline" className="min-h-12 sm:min-h-10" onClick={confirmarEntrega}>
              Confirmar Entrega
            </Button>
          </div>
          {pedido.dataEntrega && (
            <p className="text-xs text-muted-foreground">
              Entrega confirmada em{" "}
              {new Date(`${pedido.dataEntrega}T12:00:00`).toLocaleDateString("pt-BR")}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
