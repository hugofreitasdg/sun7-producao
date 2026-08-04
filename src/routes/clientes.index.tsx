import { useRealtime } from "@/hooks/use-realtime";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useRequireAuth } from "@/lib/auth";
import { getClientes } from "@/lib/storage";
import type { Cliente } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NovoClienteForm } from "@/components/ClienteSelector";
import { UserPlus, Search } from "lucide-react";

export const Route = createFileRoute("/clientes/")({
  head: () => ({
    meta: [
      { title: "Clientes — Central de Produção Sun7" },
      {
        name: "description",
        content:
          "Base de clientes do Grupo Sun7: busque por nome, CPF ou CNPJ e veja os pedidos vinculados.",
      },
      { property: "og:title", content: "Clientes — Central de Produção Sun7" },
      {
        property: "og:description",
        content: "Base de clientes do Grupo Sun7 com pedidos vinculados.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClientesPage,
});

const digitos = (v?: string) => (v ?? "").replace(/\D/g, "");

function ClientesPage() {
  const user = useRequireAuth(["proprietario", "gerente", "vendedor"]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [termo, setTermo] = useState("");
  const [novo, setNovo] = useState(false);

  const carregar = useCallback(() => {
    getClientes()
      .then(setClientes)
      .catch(() => setClientes([]));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useRealtime(["clients"], carregar);

  const filtrados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    if (!t) return clientes;
    const d = digitos(t);
    return clientes.filter(
      (c) =>
        c.nome.toLowerCase().includes(t) ||
        (d.length > 0 && (digitos(c.cpf).includes(d) || digitos(c.cnpj).includes(d))),
    );
  }, [clientes, termo]);

  if (!user) return null;

  return (
    <AppShell>
      <div className="p-4 sm:p-8 max-w-5xl">
        <h1 className="text-3xl font-bold mb-1" style={{ color: "#1a365d" }}>
          Clientes
        </h1>
        <p className="text-muted-foreground mb-6">{clientes.length} cliente(s) cadastrado(s)</p>

        <div className="flex flex-wrap gap-2 mb-6">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar por nome, CPF ou CNPJ"
            />
          </div>
          <Button onClick={() => setNovo(true)} style={{ backgroundColor: "#e85d2f" }}>
            <UserPlus className="w-4 h-4 mr-1" /> Novo cliente
          </Button>
        </div>

        {novo && (
          <div className="mb-6">
            <NovoClienteForm
              onCancel={() => setNovo(false)}
              onSaved={() => {
                setNovo(false);
                void getClientes().then(setClientes);
              }}
            />
          </div>
        )}

        {filtrados.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground text-sm">
            Nenhum cliente encontrado.
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtrados.map((c) => (
              <Link key={c.id} to="/clientes/$id" params={{ id: c.id }}>
                <Card className="p-4 hover:ring-1 hover:ring-primary/40 transition-shadow">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{c.nome}</p>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted">{c.tipo}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {c.tipo === "PF" ? `CPF ${c.cpf}` : `CNPJ ${c.cnpj}`} · {c.telefone}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
