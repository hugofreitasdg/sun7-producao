import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getClienteById, getPedidos } from "@/lib/storage";
import type { Cliente, Pedido } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NovoClienteForm } from "@/components/ClienteSelector";
import { formatMoeda } from "@/lib/masks";
import { ArrowLeft, Pencil } from "lucide-react";

export const Route = createFileRoute("/clientes/$id")({
  head: () => ({
    meta: [
      { title: "Detalhe do Cliente — Sun7" },
      {
        name: "description",
        content: "Dados cadastrais do cliente e pedidos vinculados na Central de Produção Sun7.",
      },
      { property: "og:title", content: "Detalhe do Cliente — Sun7" },
      { property: "og:description", content: "Dados cadastrais e pedidos vinculados do cliente." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClienteDetalhe,
});

function ClienteDetalhe() {
  const { id } = Route.useParams();
  const user = useRequireAuth(["proprietario", "gerente", "vendedor"]);
  const [cliente, setCliente] = useState<Cliente | undefined>();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [editando, setEditando] = useState(false);

  useEffect(() => {
    let ativo = true;
    getPedidos()
      .then((lista) => {
        if (!ativo) return;
        setPedidos(lista.filter((p) => p.clienteId === id));
        setCliente(getClienteById(id));
      })
      .catch(() => setPedidos([]));
    return () => {
      ativo = false;
    };
  }, [id]);

  if (!user) return null;

  return (
    <AppShell>
      <div className="p-4 sm:p-8 max-w-4xl">
        <Link
          to="/clientes"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar para Clientes
        </Link>

        {!cliente ? (
          <Card className="p-8 text-center text-muted-foreground">Cliente não encontrado.</Card>
        ) : editando ? (
          <NovoClienteForm
            inicial={cliente}
            onCancel={() => setEditando(false)}
            onSaved={(c) => {
              setCliente(c);
              setEditando(false);
            }}
          />
        ) : (
          <>
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <h1 className="text-3xl font-bold" style={{ color: "#1a365d" }}>
                  {cliente.nome}
                </h1>
                <p className="text-muted-foreground">
                  {cliente.tipo === "PF" ? "Pessoa Física" : "Pessoa Jurídica"} · Cliente desde{" "}
                  {new Date(cliente.createdAt).toLocaleDateString("pt-BR")}
                </p>
              </div>
              <Button variant="outline" onClick={() => setEditando(true)}>
                <Pencil className="w-4 h-4 mr-1" /> Editar
              </Button>
            </div>

            <Card className="p-6 mb-6 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              <Campo
                label={cliente.tipo === "PF" ? "CPF" : "CNPJ"}
                valor={cliente.tipo === "PF" ? cliente.cpf : cliente.cnpj}
              />
              <Campo label="Telefone" valor={cliente.telefone} />
              {cliente.tipo === "PF" && (
                <Campo
                  label="Data de nascimento"
                  valor={
                    cliente.dataNascimento &&
                    new Date(cliente.dataNascimento).toLocaleDateString("pt-BR")
                  }
                />
              )}
              {cliente.tipo === "PF" && <Campo label="CEP" valor={cliente.cep} />}
              {cliente.tipo === "PF" && <Campo label="Número" valor={cliente.numero} />}
              {cliente.tipo === "PJ" && <Campo label="Estado" valor={cliente.estado} />}
            </Card>

            <h2 className="font-semibold text-lg mb-3" style={{ color: "#1a365d" }}>
              Pedidos vinculados ({pedidos.length})
            </h2>
            {pedidos.length === 0 ? (
              <Card className="p-6 text-center text-sm text-muted-foreground">
                Nenhum pedido para este cliente.
              </Card>
            ) : (
              <div className="space-y-2">
                {pedidos.map((p) => (
                  <Link key={p.id} to="/pedidos/$id" params={{ id: p.id }}>
                    <Card className="p-4 flex items-center justify-between hover:ring-1 hover:ring-primary/40">
                      <div>
                        <p className="font-mono text-xs text-muted-foreground">{p.codigo}</p>
                        <p className="text-sm">
                          {p.tipoMalha} · {p.cor} · {p.quantidade}un
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold" style={{ color: "#e85d2f" }}>
                          {formatMoeda(p.valorTotal ?? 0)}
                        </p>
                        <p className="text-xs text-muted-foreground capitalize">
                          {p.kanban.replace(/_/g, " ")}
                        </p>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function Campo({ label, valor }: { label: string; valor?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{valor || "-"}</p>
    </div>
  );
}
