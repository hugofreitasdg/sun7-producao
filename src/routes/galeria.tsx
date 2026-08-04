import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getArquivosProducao, urlArquivo, type ArquivoGaleria } from "@/lib/storage";
import type { TipoArquivo } from "@/lib/types";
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
import { ExternalLink, FileText, ImageIcon } from "lucide-react";

export const Route = createFileRoute("/galeria")({
  head: () => ({
    meta: [
      { title: "Galeria de Artes — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Visualize em um só lugar todas as artes finais, fotolitos e arquivos DTF dos pedidos do Grupo Sun7, com filtros por tipo, cliente e data.",
      },
      { property: "og:title", content: "Galeria de Artes — Central de Produção Sun7" },
      {
        property: "og:description",
        content: "Artes finais, fotolitos e arquivos DTF de todos os pedidos do Grupo Sun7.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Galeria,
});

const TIPOS: TipoArquivo[] = ["Arte Final", "Fotolito", "Arquivo DTF", "Referência"];
const IMG = /\.(jpe?g|png|webp|gif)$/i;

function Miniatura({ arquivo }: { arquivo: ArquivoGaleria }) {
  const [src, setSrc] = useState<string | null>(null);
  const ehImagem = IMG.test(arquivo.nome);

  useEffect(() => {
    if (!ehImagem) return;
    let ativo = true;
    urlArquivo(arquivo.url).then((u) => ativo && setSrc(u));
    return () => {
      ativo = false;
    };
  }, [arquivo.url, ehImagem]);

  if (ehImagem && src)
    return <img src={src} alt={arquivo.nome} className="h-40 w-full object-cover" />;

  return (
    <div className="h-40 w-full flex items-center justify-center bg-muted text-muted-foreground">
      {ehImagem ? <ImageIcon className="w-8 h-8" /> : <FileText className="w-8 h-8" />}
    </div>
  );
}

function Galeria() {
  const user = useRequireAuth(["proprietario", "gerente", "impressor"]);
  const [arquivos, setArquivos] = useState<ArquivoGaleria[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [tipo, setTipo] = useState("todos");
  const [cliente, setCliente] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  useEffect(() => {
    getArquivosProducao()
      .then(setArquivos)
      .catch(() => setArquivos([]))
      .finally(() => setCarregando(false));
  }, []);

  const lista = useMemo(
    () =>
      arquivos.filter((a) => {
        if (tipo !== "todos" && a.tipo !== tipo) return false;
        if (cliente.trim() && !a.clienteNome.toLowerCase().includes(cliente.trim().toLowerCase()))
          return false;
        const dia = a.createdAt.slice(0, 10);
        if (de && dia < de) return false;
        if (ate && dia > ate) return false;
        return true;
      }),
    [arquivos, tipo, cliente, de, ate],
  );

  const abrir = async (a: ArquivoGaleria) => {
    const url = await urlArquivo(a.url);
    if (url) window.open(url, "_blank", "noopener");
  };

  if (!user) return null;

  return (
    <AppShell>
      <div className="p-4 md:p-8">
        <h1 className="text-2xl font-bold mb-1" style={{ color: "#1a365d" }}>
          Galeria de Artes
        </h1>
        <p className="text-sm text-muted-foreground mb-6">
          Todos os arquivos de produção dos pedidos em um só lugar.
        </p>

        <Card className="p-4 mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label className="text-xs">Tipo</Label>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                {TIPOS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Cliente</Label>
            <Input
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              placeholder="Buscar por cliente"
            />
          </div>
          <div>
            <Label className="text-xs">De</Label>
            <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Até</Label>
            <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
          </div>
        </Card>

        {carregando ? (
          <p className="text-sm text-muted-foreground">Carregando arquivos…</p>
        ) : lista.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            Nenhum arquivo de produção encontrado com esses filtros.
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {lista.map((a) => (
              <Card key={a.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => abrir(a)}
                  className="block w-full"
                  aria-label={`Abrir ${a.nome}`}
                >
                  <Miniatura arquivo={a} />
                </button>
                <div className="p-3 space-y-1">
                  <p className="text-sm font-medium truncate" title={a.nome}>
                    {a.nome}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {a.tipo} · {new Date(a.createdAt).toLocaleDateString("pt-BR")}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{a.clienteNome}</p>
                  <div className="flex items-center justify-between pt-2">
                    <Link
                      to="/pedidos/$id"
                      params={{ id: a.pedidoId }}
                      className="text-xs font-medium inline-flex items-center gap-1"
                      style={{ color: "#e85d2f" }}
                    >
                      {a.pedidoCodigo} <ExternalLink className="w-3 h-3" />
                    </Link>
                    <Button variant="outline" size="sm" onClick={() => abrir(a)}>
                      Abrir
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
