import { createServerFn } from "@tanstack/react-start";

export const USUARIOS_PADRAO = [
  { nome: "Hugo", email: "hugo@sun7.com", role: "proprietario" },
  { nome: "Paloma", email: "paloma@sun7.com", role: "proprietario" },
  { nome: "Jennifer", email: "jennifer@sun7.com", role: "gerente" },
  { nome: "Regiane", email: "regiane@sun7.com", role: "vendedor" },
  { nome: "Luzvania", email: "luzvania@sun7.com", role: "vendedor" },
  { nome: "Aldo", email: "aldo@sun7.com", role: "vendedor" },
  { nome: "Alexandre", email: "alexandre@sun7.com", role: "impressor" },
  { nome: "Manuel", email: "manuel@sun7.com", role: "impressor" },
  { nome: "Erineide", email: "erineide@sun7.com", role: "acabamento" },
  { nome: "Leidimar", email: "leidimar@sun7.com", role: "acabamento" },
  { nome: "Costureira 1", email: "costureira1@sun7.com", role: "costureira" },
  { nome: "Costureira 2", email: "costureira2@sun7.com", role: "costureira" },
  { nome: "Costureira 3", email: "costureira3@sun7.com", role: "costureira" },
] as const;

/**
 * Cria a equipe padrão do Grupo Sun7 na primeira execução.
 * É idempotente: se já existir qualquer perfil cadastrado, não faz nada.
 */
export const seedEquipe = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { count } = await supabaseAdmin
    .from("profiles")
    .select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) return { criados: 0, jaExistia: true };

  let criados = 0;
  for (const u of USUARIOS_PADRAO) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: u.email,
      password: "sunset123",
      email_confirm: true,
      user_metadata: { name: u.nome },
    });
    if (error || !data.user) continue;
    await supabaseAdmin.from("profiles").upsert({ id: data.user.id, name: u.nome, email: u.email });
    await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: data.user.id, role: u.role }, { onConflict: "user_id,role" });
    criados += 1;
  }
  return { criados, jaExistia: false };
});

/**
 * Garante que todos os usuários padrão existam, com e-mail confirmado,
 * senha padrão e perfil/papel corretos. Uso administrativo (idempotente).
 */
export const garantirEquipe = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const resultado: { email: string; acao: string }[] = [];

  const { data: lista } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const porEmail = new Map(
    (lista?.users ?? []).map((u) => [(u.email ?? "").toLowerCase(), u] as const),
  );

  for (const u of USUARIOS_PADRAO) {
    const existente = porEmail.get(u.email);
    let id = existente?.id;
    if (!id) {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: u.email,
        password: "sunset123",
        email_confirm: true,
        user_metadata: { name: u.nome },
      });
      if (error || !data.user) {
        resultado.push({ email: u.email, acao: `erro: ${error?.message ?? "desconhecido"}` });
        continue;
      }
      id = data.user.id;
      resultado.push({ email: u.email, acao: "criado" });
    } else {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(id, {
        password: "sunset123",
        email_confirm: true,
      });
      resultado.push({ email: u.email, acao: error ? `erro: ${error.message}` : "atualizado" });
    }
    await supabaseAdmin.from("profiles").upsert({ id, name: u.nome, email: u.email });
    await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: id, role: u.role }, { onConflict: "user_id,role" });
  }

  return { resultado };
});
