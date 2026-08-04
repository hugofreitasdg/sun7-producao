import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import {
  estoqueBaixo,
  getInsumos,
  getMovimentos,
  movimentarInsumo,
  removerInsumo,
  salvarInsumo,
  TIPOS_INSUMO,
  UNIDADES,
  type Insumo,
  type MovimentoInsumo,
  type UnidadeInsumo,
} from "@/lib/gestao";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";

export const Route = createFileRoute("/estoque")({
  head: () => ({
    meta: [
      { title: "Estoque de Insumos — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Controle o estoque de malhas, aviamentos e insumos do Grupo Sun7 com alertas de estoque mínimo e reservas por pedido.",
      },
      { property: "og:title", content: "Estoque de Insumos — Central de Produção Sun7" },
      {
        property: "og:description",
        content: "Entradas, reservas e alertas de estoque baixo no Grupo Sun7.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Estoque,
});

const VAZIO = {
  tipo: TIPOS_INSUMO[0],
  nome: "",
  descricao: "",
  unidade: "unidade" as UnidadeInsumo,
  quantidade: 0,
  minimo: 0,
};

function Estoque() {
  const user = useRequireAuth(["proprietario", "gerente"]);
  const [itens, setItens] = useState<Insumo[]>([]);
  const [movs, setMovs] = useState<MovimentoInsumo[]>([]);
  const [novo, setNovo] = useState({ ...VAZIO });
  const [qtd, setQtd] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    Promise.all([getInsumos(), getMovimentos()])
      .then(([i, m]) => {
        setItens(i);
        setMovs(m);
      })
      .catch(() => toast.error("Não foi possível carregar o estoque"));
  };

  useEffect(carregar, []);

  const cadastrar = async () => {
    if (!novo.nome.trim()) {
      toast.error("Informe a descrição do insumo");
      return;
    }
    setSalvando(true);
    try {
      await salvarInsumo({
        tipo: novo.tipo,
        nome: novo.nome.trim(),
        descricao: novo.descricao.trim() || undefined,
        unidade: novo.unidade,
        quantidade: Number(novo.quantidade) || 0,
        minimo: Number(novo.minimo) || 0,
      });
      setNovo({ ...VAZIO });
      carregar();
      toast.success("Insumo cadastrado");
    } catch {
      toast.error("Não foi possível cadastrar o insumo");
    } finally {
      setSalvando(false);
    }
  };

  const movimentar = async (i: Insumo, tipo: MovimentoInsumo["tipo"]) => {
    const q = Number((qtd[i.id] ?? "").replace(",", "."));
    if (!Number.isFinite(q) || q <= 0) {
      toast.error("Informe a quantidade");
      return;
    }
    try {
      await movimentarInsumo({ insumo: i, tipo, quantidade: q });
      setQtd({ ...qtd, [i.id]: "" });
      carregar();
      toast.success(tipo === "entrada" ? "Entrada registrada" : "Reserva registrada");
    } catch {
      toast.error("Não foi possível movimentar o estoque");
    }
  };

  const excluir = async (i: Insumo) => {
    try {
      await removerInsumo(i.id);
      carregar();
    } catch {
      toast.error("Não foi possível remover o insumo");
    }
  };

  if (!user) return null;

  const baixos = itens.filter(estoqueBaixo);

  return (
    <AppShell>
      <div className="p-4 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: "#1a365d" }}>
            Estoque de Insumos
          </h1>
          <p className="text-muted-foreground">
            Registre entradas ao receber insumos e reserve materiais quando o pedido entra em
            produção.
          </p>
        </div>

        {baixos.length > 0 && (
          <Card className="p-4 border-red-300 bg-red-50">
            <p className="font-semibold text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> {baixos.length} insumo(s) com estoque baixo
            </p>
            <p className="text-sm text-red-700">{baixos.map((i) => i.nome).join(", ")}</p>
          </Card>
        )}

        <Card className="p-4 space-y-3">
          <h2 className="font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4" /> Novo insumo
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label className="text-xs">Tipo</Label>
              <Select value={novo.tipo} onValueChange={(v) => setNovo({ ...novo, tipo: v })}>
                <SelectTrigger className="min-h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_INSUMO.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Descrição</Label>
              <Input
                className="min-h-12"
                value={novo.nome}
                onChange={(e) => setNovo({ ...novo, nome: e.target.value })}
                placeholder="Ex.: Malha PV azul"
              />
            </div>
            <div>
              <Label className="text-xs">Unidade</Label>
              <Select
                value={novo.unidade}
                onValueChange={(v) => setNovo({ ...novo, unidade: v as UnidadeInsumo })}
              >
                <SelectTrigger className="min-h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {UNIDADES.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Quantidade inicial</Label>
              <Input
                className="min-h-12"
                inputMode="decimal"
                value={String(novo.quantidade)}
                onChange={(e) => setNovo({ ...novo, quantidade: Number(e.target.value) || 0 })}
              />
            </div>
            <div>
              <Label className="text-xs">Estoque mínimo</Label>
              <Input
                className="min-h-12"
                inputMode="decimal"
                value={String(novo.minimo)}
                onChange={(e) => setNovo({ ...novo, minimo: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="flex items-end">
              <Button
                className="min-h-12 w-full"
                style={{ backgroundColor: "#e85d2f" }}
                disabled={salvando}
                onClick={cadastrar}
              >
                Cadastrar
              </Button>
            </div>
          </div>
        </Card>

        <Card className="p-4 overflow-x-auto">
          <h2 className="font-semibold mb-3">Insumos em estoque</h2>
          {itens.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum insumo cadastrado.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Insumo</th>
                  <th>Tipo</th>
                  <th>Saldo</th>
                  <th>Mínimo</th>
                  <th>Movimentar</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {itens.map((i) => (
                  <tr key={i.id} className="border-t">
                    <td className="py-2 font-medium">
                      {i.nome}
                      {estoqueBaixo(i) && (
                        <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-600 text-white">
                          ESTOQUE BAIXO
                        </span>
                      )}
                    </td>
                    <td>{i.tipo}</td>
                    <td>
                      {i.quantidade} {i.unidade}
                    </td>
                    <td>{i.minimo}</td>
                    <td>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          className="w-20 min-h-12"
                          inputMode="decimal"
                          value={qtd[i.id] ?? ""}
                          onChange={(e) => setQtd({ ...qtd, [i.id]: e.target.value })}
                        />
                        <Button
                          variant="outline"
                          className="min-h-12"
                          onClick={() => movimentar(i, "entrada")}
                        >
                          Recebido
                        </Button>
                        <Button
                          variant="outline"
                          className="min-h-12"
                          onClick={() => movimentar(i, "reserva")}
                        >
                          Reservar
                        </Button>
                      </div>
                    </td>
                    <td>
                      <Button
                        variant="ghost"
                        className="min-h-12"
                        aria-label={`Remover ${i.nome}`}
                        onClick={() => excluir(i)}
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="p-4 overflow-x-auto">
          <h2 className="font-semibold mb-3">Últimas movimentações</h2>
          {movs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma movimentação registrada.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-2">Data</th>
                  <th>Insumo</th>
                  <th>Tipo</th>
                  <th>Quantidade</th>
                  <th>Responsável</th>
                </tr>
              </thead>
              <tbody>
                {movs.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="py-2 whitespace-nowrap">
                      {new Date(m.createdAt).toLocaleString("pt-BR")}
                    </td>
                    <td>{itens.find((i) => i.id === m.insumoId)?.nome ?? "—"}</td>
                    <td className="capitalize">{m.tipo}</td>
                    <td className={m.quantidade < 0 ? "text-red-600" : "text-emerald-700"}>
                      {m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}
                    </td>
                    <td>{m.autorNome ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </AppShell>
  );
}