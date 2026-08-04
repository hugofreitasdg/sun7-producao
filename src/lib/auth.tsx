import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { Role, User } from "./types";
import { rotaInicial } from "./storage";
import { setUsuarioAuditoria } from "./gestao";

interface AuthCtx {
  user: User | null;
  carregando: boolean;
  login: (email: string, senha: string) => Promise<User | null>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({
  user: null,
  carregando: true,
  login: async () => null,
  logout: async () => {},
});

async function carregarPerfil(userId: string, email: string): Promise<User> {
  const [{ data: perfil }, { data: papel }] = await Promise.all([
    supabase.from("profiles").select("name, email").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
  ]);
  return {
    id: userId,
    nome: (perfil?.name as string) || email.split("@")[0],
    email: (perfil?.email as string) || email,
    role: ((papel?.role as Role) ?? "vendedor") as Role,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;

    const sincronizar = async (sessionUser: { id: string; email?: string } | null) => {
      if (!sessionUser) {
        if (ativo) setUser(null);
        setUsuarioAuditoria(null);
        return;
      }
      const perfil = await carregarPerfil(sessionUser.id, sessionUser.email ?? "");
      setUsuarioAuditoria(perfil);
      if (ativo) setUser(perfil);
    };

    supabase.auth.getSession().then(async ({ data }) => {
      await sincronizar(data.session?.user ?? null);
      if (ativo) setCarregando(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void sincronizar(session?.user ?? null);
      }
    });

    return () => {
      ativo = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, senha: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password: senha,
    });
    if (error || !data.user) return null;
    const perfil = await carregarPerfil(data.user.id, data.user.email ?? email);
    setUsuarioAuditoria(perfil);
    setUser(perfil);
    return perfil;
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setUsuarioAuditoria(null);
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, carregando, login, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Garante sessão ativa e (opcionalmente) perfil permitido. */
export function useRequireAuth(allowed?: Role[]) {
  const { user, carregando } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (carregando) return;
    if (!user) {
      navigate({ to: "/" });
    } else if (allowed && !allowed.includes(user.role)) {
      // Redireciona para a tela inicial do próprio perfil (evita loop no /dashboard).
      navigate({ to: rotaInicial(user.role) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, carregando, navigate]);
  if (carregando || !user) return null;
  if (allowed && !allowed.includes(user.role)) return null;
  return user;
}
