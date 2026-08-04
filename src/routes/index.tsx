import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Factory, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { rotaInicial } from "@/lib/storage";
import { seedEquipe } from "@/lib/seed.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Login — Central de Produção Sun7" },
      { name: "description", content: "Sistema de gestão de produção do Grupo Sun7." },
      { property: "og:title", content: "Login — Central de Produção Sun7" },
      { property: "og:description", content: "Acesse a Central de Produção do Grupo Sun7." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Só habilita o envio depois da hidratação, evitando submit nativo do HTML
  // (que recarregava a página e limpava os campos sem autenticar).
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    setPronto(true);
    void seedEquipe().then((r) => {
      if (r && !r.jaExistia) console.log(`initUsers: ${r.criados} usuários criados`);
    });
  }, []);

  useEffect(() => {
    if (user) navigate({ to: rotaInicial(user.role) });
  }, [user, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pronto) return;
    setErro(null);
    setLoading(true);
    const u = await login(email.trim(), senha);
    setLoading(false);
    if (u) {
      toast.success(`Bem-vindo(a), ${u.nome}!`);
      navigate({ to: rotaInicial(u.role) });
    } else {
      setErro("E-mail ou senha incorretos");
      toast.error("E-mail ou senha inválidos");
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: "linear-gradient(135deg, #1a365d 0%, #2c4a7a 100%)" }}
    >
      <div className="w-full max-w-md bg-card rounded-2xl shadow-2xl p-8">
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-16 h-16 rounded-xl flex items-center justify-center mb-4"
            style={{ backgroundColor: "#e85d2f" }}
          >
            <Factory className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold" style={{ color: "#1a365d" }}>
            Central de Produção Sun7
          </h1>
          <p className="text-sm text-muted-foreground">Grupo Sun7</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
            />
          </div>
          <div>
            <Label htmlFor="senha">Senha</Label>
            <Input
              id="senha"
              type="password"
              required
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="••••••"
            />
          </div>
          <Button
            type="submit"
            disabled={loading || !pronto}
            className="w-full"
            style={{ backgroundColor: "#e85d2f" }}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Entrar"}
          </Button>
          {erro && (
            <p className="text-sm font-medium text-destructive text-center" role="alert">
              {erro}
            </p>
          )}
        </form>
        <div className="mt-6 pt-6 border-t text-xs text-muted-foreground">
          <p className="font-medium mb-1">Usuários (senha: sunset123):</p>
          <p>hugo@sun7.com · jennifer@sun7.com · regiane@sun7.com · alexandre@sun7.com</p>
        </div>
      </div>
    </div>
  );
}
