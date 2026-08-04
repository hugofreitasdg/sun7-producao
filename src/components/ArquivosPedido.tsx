import { useCallback, useEffect, useState } from "react";
import { getArquivos, removerArquivo, uploadArquivo, urlArquivo } from "@/lib/storage";
import type { ArquivoPedido, CategoriaArquivo, TipoArquivo } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Download, FolderOpen, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

const ACEITOS = ".jpg,.jpeg,.png,.pdf,.ai,.cdr,.eps,.zip";
const TIPOS: TipoArquivo[] = ["Arte Final", "Fotolito", "Arquivo DTF", "Referência"];

export function ArquivosPedido({
  pedidoId,
  categoria,
  titulo,
  usuarioNome,
  usuarioId,
  somenteLeitura = false,
  comTipo = false,
}: {
  pedidoId: string;
  categoria: CategoriaArquivo;
  titulo: string;
  usuarioNome?: string;
  usuarioId?: string;
  somenteLeitura?: boolean;
  comTipo?: boolean;
}) {
  const [arquivos, setArquivos] = useState<ArquivoPedido[]>([]);
  const [tipo, setTipo] = useState<TipoArquivo>(
    categoria === "producao" ? "Arte Final" : "Referência",
  );
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(() => {
    getArquivos(pedidoId)
      .then((lista) => setArquivos(lista.filter((a) => a.categoria === categoria)))
      .catch(() => setArquivos([]));
  }, [pedidoId, categoria]);

  useEffect(carregar, [carregar]);

  const enviar = async (file: File | null) => {
    if (!file) return;
    setEnviando(true);
    try {
      await uploadArquivo({ pedidoId, file, categoria, tipo, usuarioNome });
      toast.success("Arquivo anexado");
      carregar();
    } catch {
      toast.error("Não foi possível anexar o arquivo");
    } finally {
      setEnviando(false);
    }
  };

  const abrir = async (a: ArquivoPedido) => {
    const url = await urlArquivo(a.url);
    if (!url) return toast.error("Não foi possível abrir o arquivo");
    window.open(url, "_blank", "noopener");
  };

  const excluir = async (a: ArquivoPedido) => {
    try {
      await removerArquivo(a);
      carregar();
    } catch {
      toast.error("Não foi possível remover o arquivo");
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="font-semibold text-sm" style={{ color: "#1a365d" }}>
        {titulo}
      </h3>

      {arquivos.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum arquivo anexado.</p>
      ) : (
        <ul className="space-y-2">
          {arquivos.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-md border p-2 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-medium truncate">{a.nome}</p>
                <p className="text-muted-foreground">
                  {categoria === "producao" ? `${a.tipo} · ` : ""}
                  {a.enviadoPorNome ?? "—"} · {new Date(a.createdAt).toLocaleString("pt-BR")}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => abrir(a)}>
                <Download className="w-3 h-3" />
              </Button>
              {!somenteLeitura && a.enviadoPor === usuarioId && (
                <Button variant="ghost" size="sm" onClick={() => excluir(a)}>
                  <Trash2 className="w-3 h-3 text-destructive" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!somenteLeitura && (
        <div className="grid gap-2 sm:grid-cols-[180px_1fr] items-end">
          {comTipo && (
            <div>
              <Label className="text-xs">Tipo do arquivo</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as TipoArquivo)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className={comTipo ? "" : "sm:col-span-2"}>
            <Label className="text-xs">
              <Upload className="w-3 h-3 inline mr-1" /> Anexar arquivo
            </Label>
            <Input
              type="file"
              accept={ACEITOS}
              disabled={enviando}
              onChange={(e) => {
                enviar(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function PastaCliente({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <Card className="p-3 bg-blue-50 border-blue-200">
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 text-sm font-medium text-blue-800"
      >
        <FolderOpen className="w-4 h-4" /> Abrir pasta do cliente
      </a>
    </Card>
  );
}
