import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Assina alterações em tempo real nas tabelas informadas e chama `onChange`
 * (com debounce) sempre que algo muda no banco — sem recarregar a página.
 */
export function useRealtime(tables: string[], onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  const key = tables.join(",");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const agendar = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => cb.current(), 250);
    };

    const canal = supabase.channel(`rt:${key}:${Math.random().toString(36).slice(2)}`);
    for (const table of key.split(",")) {
      canal.on("postgres_changes", { event: "*", schema: "public", table }, agendar);
    }
    canal.subscribe();

    // Reconsulta ao voltar a ter internet (fallback offline).
    const online = () => agendar();
    window.addEventListener("online", online);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("online", online);
      supabase.removeChannel(canal);
    };
  }, [key]);
}
