import { useRealtime } from "@/hooks/use-realtime";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth, useRequireAuth } from "@/lib/auth";
import {
  getPedidos,
  savePedido,
  getClienteById,
  getAtribuicoes,
  atualizarAtribuicao,
  contarNotas,
  concluirRetrabalho,
  registrarHistorico,
} from "@/lib/storage";
import type { Atribuicao, ItemGrade, KanbanStatus, Pedido, User } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, Gem, MessageCircle, MessageSquare, StickyNote } from "lucide-react";
import { ArquivosPedido, PastaCliente } from "@/components/ArquivosPedido";
import { GradeResumo, GradeTamanhos } from "@/components/GradeTamanhos";
import { RetrabalhoBadge, RetrabalhoDialog } from "@/components/RetrabalhoDialog";
import { ExpedicaoCard } from "@/components/ExpedicaoCard";
import { NotasInternas } from "@/components/NotasInternas";
import {
  PRIORIDADE_BADGE,
  PRIORIDADE_LABEL,
  MODELO_BADGE,
  modelosDoPedido,
  badgePersonalizacao,
  labelPersonalizacao,
  ordenarPorPrioridade,
  pedrariasPendentes,
  temPersonalizacao,
  totalGrade,
} from "@/lib/regras";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/tarefas")({
  head: () => ({ meta: [{ title: "Minhas Tarefas — Sun7" }] }),
  component: TarefasPage,
});

const ORDEM: KanbanStatus[] = [
  "criado",
  "aprovacao_arte",
  "compra_insumos",
  "corte",
  "faccao",
  "personalizacao",
  "prensa_termica",
  "acabamento",
  "pronto",
  "entregue",
];

function proximo(k: KanbanStatus, skipPrensa = false): KanbanStatus {
  let next = ORDEM[Math.min(ORDEM.indexOf(k) + 1, ORDEM.length - 1)];
  if (skipPrensa && next === "prensa_termica") next = "acabamento";
  return next;
}

function horasAte(dateStr: string) {
  return (new Date(dateStr + "T23:59:59").getTime() - Date.now()) / 36e5;
}

function isUrgente(p: Pedido) {
  return horasAte(p.prazoEntrega) < 48;
}

function ordenar(list: Pedido[]) {
  // Pedidos com prazo < 48h sobem para o topo; o resto segue a prioridade.
  const urgentes = ordenarPorPrioridade(list.filter((p) => isUrgente(p)));
  const demais = ordenarPorPrioridade(list.filter((p) => !isUrgente(p)));
  return [...urgentes, ...demais];
}

function TarefasPage() {
  const user = useRequireAuth(["proprietario", "impressor", "costureira", "acabamento"]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [atribuicoes, setAtribuicoes] = useState<Atribuicao[]>([]);
  const [notas, setNotas] = useState<Map<string, number>>(new Map());

  const refresh = () => {
    getPedidos()
      .then((lista) =>
        setPedidos(lista.filter((p) => p.status === "em_producao" || p.status === "concluido")),
      )
      .catch(() => setPedidos([]));
    getAtribuicoes()
      .then(setAtribuicoes)
      .catch(() => setAtribuicoes([]));
    contarNotas()
      .then(setNotas)
      .catch(() => setNotas(new Map()));
  };

  useEffect(() => {
    refresh();
  }, []);

  useRealtime(["orders", "order_assignments", "order_notes"], refresh);

  const mover = async (p: Pedido, kanban: KanbanStatus, extra: Partial<Pedido> = {}) => {
    const status = kanban === "entregue" ? "entregue" : "em_producao";
    const updated: Pedido = { ...p, ...extra, kanban, status };
    try {
      await savePedido(updated);
      refresh();
      toast.success(`Pedido ${p.codigo} movido para ${kanban.replace("_", " ")}`);
    } catch {
      toast.error("Não foi possível atualizar o pedido");
    }
  };

  if (!user) return null;

  const nome = user.nome;
  const emProducao = pedidos.filter((p) => p.status === "em_producao");

  return (
    <AppShell>
      <div className="p-4 sm:p-6">
        <h1 className="text-2xl sm:text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
          Minhas Tarefas
        </h1>
        <p className="text-muted-foreground mb-6">
          {user.nome} — {user.role}
        </p>

        {user.role === "costureira" && (
          <CostureiraView
            usuario={user}
            pedidos={ordenar(
              emProducao.filter(
                (p) =>
                  p.kanban === "faccao" &&
                  (p.costureiraId === user.id ||
                    atribuicoes.some((a) => a.pedidoId === p.id && a.costureiraId === user.id)),
              ),
            )}
            atribuicoes={atribuicoes.filter((a) => a.costureiraId === user.id)}
            todasAtribuicoes={atribuicoes}
            notas={notas}
            onMover={mover}
            onAtualizado={refresh}
          />
        )}

        {user.role === "acabamento" && (
          <AcabamentoView
            usuario={user}
            acabamento={ordenar(emProducao.filter((p) => p.kanban === "acabamento"))}
            expedicao={ordenar(
              pedidos.filter(
                (p) => p.kanban === "pronto" || (p.status === "concluido" && !p.dataEntrega),
              ),
            )}
            notas={notas}
            onMover={mover}
            onAtualizado={refresh}
          />
        )}

        {user.role === "impressor" && nome === "Alexandre" && (
          <AlexandreView pedidos={emProducao} notas={notas} onMover={mover} />
        )}

        {user.role === "impressor" && nome === "Manuel" && (
          <ManuelView pedidos={emProducao} notas={notas} onMover={mover} />
        )}

        {user.role === "proprietario" && (
          <ProprietarioSilkView pedidos={emProducao} onMover={mover} />
        )}
      </div>
    </AppShell>
  );
}

function Urgente({ p }: { p: Pedido }) {
  if (!isUrgente(p)) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[10px] bg-red-600 text-white px-2 py-0.5 rounded-full font-bold animate-pulse">
      <AlertTriangle className="w-3 h-3" /> URGENTE
    </span>
  );
}

function ObsEnvio({ p }: { p: Pedido }) {
  if (!p.observacoesEnvio) return null;
  return (
    <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
      <div className="flex items-center gap-1 font-semibold mb-1">
        <StickyNote className="w-3 h-3" /> Observações de envio
      </div>
      <p className="whitespace-pre-wrap">{p.observacoesEnvio}</p>
    </div>
  );
}

function NotasIcone({ qtd }: { qtd?: number }) {
  if (!qtd) return null;
  return (
    <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-700">
      <MessageSquare className="w-3 h-3" /> {qtd}
    </span>
  );
}

function PedidoInfo({
  p,
  showImage = false,
  notas,
}: {
  p: Pedido;
  showImage?: boolean;
  notas?: number;
}) {
  const cliente = getClienteById(p.clienteId)?.nome ?? p.nome ?? "Cliente";
  return (
    <div className="space-y-1 text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-mono text-xs text-muted-foreground">{p.codigo}</span>
        <Urgente p={p} />
        {(p.prioridade ?? "normal") !== "normal" && (
          <span
            className={cn(
              "text-[10px] font-bold px-2 py-0.5 rounded-full",
              PRIORIDADE_BADGE[p.prioridade],
            )}
          >
            {PRIORIDADE_LABEL[p.prioridade]}
          </span>
        )}
        <RetrabalhoBadge p={p} />
        <NotasIcone qtd={notas} />
      </div>
      <div className="flex flex-wrap gap-1">
        {modelosDoPedido(p.grade).map((m) => (
          <span
            key={m}
            className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", MODELO_BADGE[m])}
          >
            {m.toUpperCase()}
          </span>
        ))}
      </div>
      <p className="font-semibold">{cliente}</p>
      <p className="text-xs text-muted-foreground">
        {p.tipoMalha} · {p.cor} ·{" "}
        <span className="font-medium text-foreground">{p.quantidade}un</span>
      </p>
      <GradeResumo grade={p.grade} className="pt-1" />
      <div className="flex flex-wrap gap-1 pt-1">
        {(p.personalizacoes ?? []).map((t) => (
          <span
            key={t}
            className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", badgePersonalizacao(t))}
          >
            {labelPersonalizacao(t)}
          </span>
        ))}
      </div>
      <p className="text-xs">Prazo: {new Date(p.prazoEntrega).toLocaleDateString("pt-BR")}</p>
      {showImage && p.imagem && (
        <img src={p.imagem} alt="arte" className="mt-2 max-h-40 rounded border" />
      )}
    </div>
  );
}

/** Bloco de notas internas disponível para os colaboradores. */
function NotasBloco({ p, usuario }: { p: Pedido; usuario: User }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="mt-3 border-t pt-3">
      <Button variant="outline" size="sm" className="w-full" onClick={() => setAberto((v) => !v)}>
        <MessageSquare className="w-4 h-4 mr-1" />{" "}
        {aberto ? "Fechar notas internas" : "Notas internas"}
      </Button>
      {aberto && (
        <div className="mt-3">
          <NotasInternas pedido={p} usuario={usuario} />
        </div>
      )}
    </div>
  );
}

function CostureiraView({
  usuario,
  pedidos,
  atribuicoes,
  todasAtribuicoes,
  notas,
  onMover,
  onAtualizado,
}: {
  usuario: User;
  pedidos: Pedido[];
  atribuicoes: Atribuicao[];
  todasAtribuicoes: Atribuicao[];
  notas: Map<string, number>;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
  onAtualizado: () => void;
}) {
  if (pedidos.length === 0)
    return <EmptyState msg="Nenhuma tarefa de facção atribuída no momento." />;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {pedidos.map((p) => (
        <CostureiraCard
          key={p.id}
          p={p}
          usuario={usuario}
          minha={atribuicoes.find((a) => a.pedidoId === p.id)}
          divisao={todasAtribuicoes.filter((a) => a.pedidoId === p.id)}
          notas={notas.get(p.id)}
          onMover={onMover}
          onAtualizado={onAtualizado}
        />
      ))}
    </div>
  );
}

function CostureiraCard({
  p,
  usuario,
  minha,
  divisao,
  notas,
  onMover,
  onAtualizado,
}: {
  p: Pedido;
  usuario: User;
  minha?: Atribuicao;
  divisao: Atribuicao[];
  notas?: number;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
  onAtualizado: () => void;
}) {
  const totalPedido = totalGrade(p.grade) || p.quantidade;
  const minhaQtd = minha?.quantidade ?? totalPedido;
  const [parcial, setParcial] = useState(String(minha?.produzido ?? p.producaoParcial ?? ""));
  const [gradeFeita, setGradeFeita] = useState<ItemGrade[]>(minha?.produzidoGrade ?? []);
  const [porTamanho, setPorTamanho] = useState(false);

  const registrar = async () => {
    const v = porTamanho ? totalGrade(gradeFeita) : Number(parcial);
    if (!Number.isFinite(v) || v < 0) {
      toast.error("Quantidade inválida");
      return;
    }
    try {
      if (minha) {
        await atualizarAtribuicao(minha, { produzido: v, produzidoGrade: gradeFeita });
      }
      onMover(p, p.kanban, { producaoParcial: v });
      toast.success(`Produção parcial registrada: ${v} peça(s)`);
      onAtualizado();
    } catch {
      toast.error("Não foi possível registrar a produção");
    }
  };

  const concluir = async () => {
    try {
      if (minha) await atualizarAtribuicao(minha, { produzido: minhaQtd, concluida: true });
      if (p.retrabalhoAtivo) {
        await concluirRetrabalho(p, usuario);
        toast.success("Retrabalho corrigido — pedido devolvido ao acabamento");
        onAtualizado();
        return;
      }
      onMover(p, "personalizacao");
      onAtualizado();
    } catch {
      toast.error("Não foi possível concluir a etapa");
    }
  };

  return (
    <Card className={cn("p-4", p.retrabalhoAtivo && "ring-2 ring-red-500")}>
      <PedidoInfo p={p} notas={notas} />
      <p className="text-sm mt-3 font-medium">Você é responsável por {minhaQtd} peça(s)</p>
      {divisao.length > 1 && (
        <p className="text-xs text-muted-foreground">
          Total: {totalPedido} — Sua parte: {minhaQtd} (
          {divisao.map((a) => `${a.costureiraNome}: ${a.quantidade}`).join(" · ")})
        </p>
      )}
      {p.retrabalhoAtivo && (
        <div className="mt-3 rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-800">
          <p className="font-semibold">Retrabalho: {p.retrabalhoMotivo}</p>
          <p className="whitespace-pre-wrap">{p.retrabalhoDescricao}</p>
        </div>
      )}
      {(minha?.produzido ?? p.producaoParcial) !== undefined && (
        <p className="text-xs mt-2 text-emerald-700">
          Produção registrada: {minha?.produzido ?? p.producaoParcial}/{minhaQtd}
        </p>
      )}

      <label className="flex items-center gap-2 mt-3 text-xs">
        <Checkbox checked={porTamanho} onCheckedChange={(v) => setPorTamanho(!!v)} />
        Informar produção por tamanho
      </label>

      {porTamanho ? (
        <div className="mt-2">
          <GradeTamanhos
            grade={gradeFeita}
            onChange={setGradeFeita}
            titulo="Peças prontas por tamanho"
          />
        </div>
      ) : (
        <div className="flex gap-2 mt-3 items-end">
          <div className="flex-1">
            <Label className="text-xs">Produção parcial</Label>
            <Input
              type="number"
              min={0}
              max={minhaQtd}
              value={parcial}
              onChange={(e) => setParcial(e.target.value)}
              placeholder="Qtd feita"
            />
          </div>
        </div>
      )}
      <Button variant="outline" className="w-full mt-2" onClick={registrar}>
        Registrar produção
      </Button>
      <Button
        className="w-full mt-2 min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
        onClick={concluir}
      >
        {p.retrabalhoAtivo ? "Retrabalho Concluído" : "Concluir Etapa"}
      </Button>
      <NotasBloco p={p} usuario={usuario} />
    </Card>
  );
}

function AcabamentoView({
  usuario,
  acabamento,
  expedicao,
  notas,
  onMover,
  onAtualizado,
}: {
  usuario: User;
  acabamento: Pedido[];
  expedicao: Pedido[];
  notas: Map<string, number>;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
  onAtualizado: () => void;
}) {
  return (
    <Tabs defaultValue="acabamento">
      <TabsList className="w-full grid grid-cols-2 h-auto">
        <TabsTrigger value="acabamento" className="min-h-12 sm:min-h-9">
          Acabamento ({acabamento.length})
        </TabsTrigger>
        <TabsTrigger value="expedicao" className="min-h-12 sm:min-h-9">
          Expedição ({expedicao.length})
        </TabsTrigger>
      </TabsList>
      <TabsContent value="acabamento" className="mt-4">
        {acabamento.length === 0 ? (
          <EmptyState msg="Nenhum pedido em acabamento." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {acabamento.map((p) => (
              <Card key={p.id} className="p-4">
                <PedidoInfo p={p} showImage notas={notas.get(p.id)} />
                <ObsEnvio p={p} />
                <Button
                  className="w-full mt-4 min-h-12 sm:min-h-10"
                  style={{ backgroundColor: "#e85d2f" }}
                  onClick={() => onMover(p, "pronto")}
                >
                  Acabamento Concluído
                </Button>
                <RetrabalhoDialog pedido={p} usuario={usuario} onConcluido={onAtualizado} />
                <NotasBloco p={p} usuario={usuario} />
              </Card>
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="expedicao" className="mt-4">
        {expedicao.length === 0 ? (
          <EmptyState msg="Nenhum pedido aguardando expedição." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {expedicao.map((p) => {
              const c = getClienteById(p.clienteId);
              return (
                <div key={p.id} className="space-y-2">
                  <ExpedicaoCard
                    pedido={p}
                    usuario={usuario}
                    cliente={c?.nome ?? p.nome}
                    telefone={c?.telefone ?? p.telefone}
                    onAtualizado={onAtualizado}
                  />
                </div>
              );
            })}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}

function AlexandreView({
  pedidos,
  notas,
  onMover,
}: {
  pedidos: Pedido[];
  notas: Map<string, number>;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
}) {
  const aprovacao = useMemo(
    () =>
      ordenar(pedidos.filter((p) => p.kanban === "aprovacao_arte" && temPersonalizacao(p, "DTF"))),
    [pedidos],
  );
  const impressao = useMemo(
    () =>
      ordenar(pedidos.filter((p) => p.kanban === "personalizacao" && temPersonalizacao(p, "DTF"))),
    [pedidos],
  );

  return (
    <Tabs defaultValue="aprovacao">
      <TabsList className="w-full grid grid-cols-2 h-auto">
        <TabsTrigger value="aprovacao" className="min-h-12 sm:min-h-9">
          Aprovação ({aprovacao.length})
        </TabsTrigger>
        <TabsTrigger value="impressao" className="min-h-12 sm:min-h-9">
          Impressão ({impressao.length})
        </TabsTrigger>
      </TabsList>
      <TabsContent value="aprovacao" className="mt-4">
        {aprovacao.length === 0 ? (
          <EmptyState msg="Nenhum pedido aguardando aprovação." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {aprovacao.map((p) => (
              <AprovacaoCard key={p.id} p={p} notas={notas.get(p.id)} onMover={onMover} />
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="impressao" className="mt-4">
        {impressao.length === 0 ? (
          <EmptyState msg="Nenhum pedido em impressão." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {impressao.map((p) => (
              <Card key={p.id} className="p-4">
                <PedidoInfo p={p} showImage notas={notas.get(p.id)} />
                {p.imagemAprovada && (
                  <img
                    src={p.imagemAprovada}
                    alt="aprovada"
                    className="mt-2 max-h-40 rounded border"
                  />
                )}
                <BlocoArquivos p={p} podeAnexar />
                <Button
                  className="w-full mt-4 min-h-12 sm:min-h-10"
                  style={{ backgroundColor: "#e85d2f" }}
                  onClick={() => onMover(p, "prensa_termica")}
                >
                  Impressão Concluída
                </Button>
              </Card>
            ))}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}

function AprovacaoCard({
  p,
  notas,
  onMover,
}: {
  p: Pedido;
  notas?: number;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
}) {
  const [imagem, setImagem] = useState<string | undefined>();
  const onFile = (file: File | null) => {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => setImagem(r.result as string);
    r.readAsDataURL(file);
  };
  const c = getClienteById(p.clienteId);
  const cliente = c?.nome ?? p.nome ?? "Cliente";
  const telefone = c?.telefone ?? p.telefone ?? "";
  const whatsapp = telefone.replace(/\D/g, "");

  return (
    <Card className="p-4">
      <PedidoInfo p={p} showImage notas={notas} />
      <div className="mt-3 text-sm">
        <p>
          <strong>Contato:</strong> {cliente}
        </p>
        <a
          href={`https://wa.me/55${whatsapp}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-emerald-700 text-xs"
        >
          <MessageCircle className="w-3 h-3" /> {telefone}
        </a>
      </div>
      <ObsEnvio p={p} />
      <div className="mt-3">
        <Label className="text-xs">Arte final aprovada</Label>
      </div>
      <BlocoArquivos p={p} podeAnexar />
      <div className="mt-3">
        <Input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
        {imagem && <img src={imagem} alt="aprovada" className="mt-2 max-h-32 rounded border" />}
      </div>
      <Button
        className="w-full mt-4 min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
        disabled={!imagem}
        onClick={() => onMover(p, "compra_insumos", { imagemAprovada: imagem })}
      >
        Registrar Aprovação
      </Button>
    </Card>
  );
}

function ManuelView({
  pedidos,
  notas,
  onMover,
}: {
  pedidos: Pedido[];
  notas: Map<string, number>;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
}) {
  const prensa = ordenar(pedidos.filter((p) => p.kanban === "prensa_termica"));
  const silk = ordenar(
    pedidos.filter((p) => p.kanban === "personalizacao" && temPersonalizacao(p, "Silk")),
  );

  return (
    <Tabs defaultValue="prensa">
      <TabsList className="w-full grid grid-cols-2 h-auto">
        <TabsTrigger value="prensa" className="min-h-12 sm:min-h-9">
          Prensa ({prensa.length})
        </TabsTrigger>
        <TabsTrigger value="silk" className="min-h-12 sm:min-h-9">
          Serigrafia ({silk.length})
        </TabsTrigger>
      </TabsList>
      <TabsContent value="prensa" className="mt-4">
        {prensa.length === 0 ? (
          <EmptyState msg="Sem pedidos na prensa." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {prensa.map((p) => (
              <PrensaCard key={p.id} p={p} notas={notas.get(p.id)} onMover={onMover} />
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="silk" className="mt-4">
        {silk.length === 0 ? (
          <EmptyState msg="Sem pedidos de serigrafia." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {silk.map((p) => (
              <Card key={p.id} className="p-4">
                <PedidoInfo p={p} showImage notas={notas.get(p.id)} />
                <BlocoArquivos p={p} categorias={["producao"]} />
                <Button
                  className="w-full mt-4 min-h-12 sm:min-h-10"
                  style={{ backgroundColor: "#e85d2f" }}
                  onClick={() => onMover(p, "acabamento")}
                >
                  Silk Concluído
                </Button>
              </Card>
            ))}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}

function PrensaCard({
  p,
  notas,
  onMover,
}: {
  p: Pedido;
  notas?: number;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
}) {
  const [pedrariaOk, setPedrariaOk] = useState(false);
  const [ordem, setOrdem] = useState(p.ordemAplicacao ?? "");
  const temPedraria = temPersonalizacao(p, "Pedrarias");
  const aguardandoPedrarias = pedrariasPendentes(p);
  const multiplas = (p.personalizacoes ?? []).length > 1;
  return (
    <Card className={cn("p-4", temPedraria && "ring-2 ring-red-500")}>
      {temPedraria && (
        <div className="mb-3 rounded-md bg-red-600 text-white px-3 py-2 flex items-center gap-2 animate-pulse">
          <Gem className="w-5 h-5" />
          <span className="font-bold text-sm">ATENÇÃO: ESTE PEDIDO LEVA PEDRARIAS</span>
        </div>
      )}
      <PedidoInfo p={p} showImage notas={notas} />
      {aguardandoPedrarias && (
        <div className="mt-3 rounded-md border border-amber-400 bg-amber-50 p-2 text-xs text-amber-900">
          <p className="font-semibold">Aguardando retorno das pedrarias</p>
          <p>
            Fornecedor: {p.pedrariasFornecedor || "não informado"}
            {p.pedrariasEnvio
              ? ` · enviado em ${new Date(`${p.pedrariasEnvio}T12:00:00`).toLocaleDateString("pt-BR")}`
              : ""}
          </p>
        </div>
      )}
      {p.imagemAprovada && (
        <img src={p.imagemAprovada} alt="aprovada" className="mt-2 max-h-40 rounded border" />
      )}
      <BlocoArquivos p={p} categorias={["producao"]} />
      {multiplas && (
        <div className="mt-3">
          <Label className="text-xs">Ordem de aplicação</Label>
          <Input
            value={ordem}
            onChange={(e) => setOrdem(e.target.value)}
            placeholder="Ex: Silk → DTF → Pedrarias"
          />
        </div>
      )}
      {temPedraria && !aguardandoPedrarias && (
        <label className="flex items-center gap-2 mt-3 text-sm">
          <Checkbox checked={pedrariaOk} onCheckedChange={(v) => setPedrariaOk(!!v)} />
          Pedrarias Aplicadas
        </label>
      )}
      <Button
        className="w-full mt-4 min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
        disabled={aguardandoPedrarias || (temPedraria && !pedrariaOk)}
        onClick={() =>
          onMover(p, "acabamento", {
            ...(temPedraria ? { pedrariasAplicadas: true } : {}),
            ...(multiplas ? { ordemAplicacao: ordem || undefined } : {}),
          })
        }
      >
        {aguardandoPedrarias ? "Aguardando pedrarias" : "Prensa Concluída"}
      </Button>
    </Card>
  );
}

function ProprietarioSilkView({
  pedidos,
  onMover,
}: {
  pedidos: Pedido[];
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
}) {
  const silk = ordenar(
    pedidos.filter((p) => p.kanban === "aprovacao_arte" && temPersonalizacao(p, "Silk")),
  );
  if (silk.length === 0) return <EmptyState msg="Nenhum pedido Silk aguardando aprovação." />;
  return (
    <>
      <h2 className="font-semibold text-lg mb-3" style={{ color: "#1a365d" }}>
        Gestão de Arte — Silk Screen
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {silk.map((p) => (
          <GestaoArteCard key={p.id} p={p} onMover={onMover} />
        ))}
      </div>
    </>
  );
}

/** Gestão de arte (Hugo): contato com o cliente, upload de Arte Final/Fotolitos e liberação. */
function GestaoArteCard({
  p,
  onMover,
}: {
  p: Pedido;
  onMover: (p: Pedido, k: KanbanStatus, extra?: Partial<Pedido>) => void;
}) {
  const c = getClienteById(p.clienteId);
  const cliente = c?.nome ?? p.nome ?? "Cliente";
  const telefone = c?.telefone ?? p.telefone ?? "";
  const whatsapp = telefone.replace(/\D/g, "");
  const texto = encodeURIComponent(
    `Olá ${cliente}! Sobre o pedido ${p.codigo} (Silk Screen): segue a arte para sua aprovação.`,
  );

  return (
    <Card className="p-4">
      <PedidoInfo p={p} showImage />
      <div className="mt-3 text-sm space-y-1">
        <p>
          <strong>Cliente:</strong> {cliente}
        </p>
        <p className="text-xs text-muted-foreground whitespace-pre-wrap">
          <strong className="text-foreground">Descrição da arte:</strong> {p.desenho || "—"}
        </p>
        {whatsapp && (
          <a
            href={`https://wa.me/55${whatsapp}?text=${texto}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 text-white px-3 min-h-12 sm:min-h-9 text-xs font-medium"
          >
            <MessageCircle className="w-4 h-4" /> Falar com o cliente ({telefone})
          </a>
        )}
      </div>
      <ObsEnvio p={p} />
      <p className="mt-3 text-xs text-muted-foreground">
        Anexe a <strong>Arte Final</strong> e os <strong>Fotolitos</strong> em “Arquivos de
        Produção” — eles aparecem na aba Serigrafia do Manuel.
      </p>
      <BlocoArquivos p={p} podeAnexar />
      <Button
        className="w-full mt-4 min-h-12 sm:min-h-10"
        style={{ backgroundColor: "#e85d2f" }}
        onClick={() => onMover(p, "personalizacao")}
      >
        Arte Aprovada — Liberar para Serigrafia
      </Button>
    </Card>
  );
}

function EmptyState({ msg }: { msg: string }) {
  return <Card className="p-8 text-center text-muted-foreground text-sm">{msg}</Card>;
}

/** Bloco de arquivos reutilizado nas telas de produção. */
function BlocoArquivos({
  p,
  podeAnexar = false,
  categorias = ["cliente", "producao"] as const,
}: {
  p: Pedido;
  podeAnexar?: boolean;
  categorias?: readonly ("cliente" | "producao")[];
}) {
  const { user } = useAuth();
  return (
    <div className="mt-3 space-y-3 border-t pt-3">
      <PastaCliente url={p.pastaClienteUrl} />
      {categorias.includes("cliente") && (
        <ArquivosPedido
          pedidoId={p.id}
          categoria="cliente"
          titulo="Arquivos do Cliente"
          usuarioNome={user?.nome}
          usuarioId={user?.id}
          somenteLeitura={!podeAnexar}
        />
      )}
      {categorias.includes("producao") && (
        <ArquivosPedido
          pedidoId={p.id}
          categoria="producao"
          titulo="Arquivos de Produção"
          usuarioNome={user?.nome}
          usuarioId={user?.id}
          somenteLeitura={!podeAnexar}
          comTipo
        />
      )}
    </div>
  );
}
