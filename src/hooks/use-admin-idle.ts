import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ADMIN_IDLE_MS, adminIdleExpired } from "@/lib/admin-access";
import { toast } from "sonner";

export function useAdminIdle() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    let lastActivity = Date.now();
    let ended = false;
    let timer: ReturnType<typeof setTimeout>;
    const expire = async () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      await queryClient.cancelQueries();
      queryClient.clear();
      try { await supabase.auth.signOut({ scope: "local" }); }
      finally {
        toast.info("Session admin fermée après 15 minutes d’inactivité.");
        await navigate({ to: "/auth", replace: true });
      }
    };
    const check = () => {
      if (adminIdleExpired(lastActivity, Date.now())) { void expire(); return; }
      clearTimeout(timer);
      timer = setTimeout(check, Math.max(1, ADMIN_IDLE_MS - (Date.now() - lastActivity)));
    };
    const activity = () => {
      // Une action après l’échéance ne ressuscite pas une session expirée.
      if (adminIdleExpired(lastActivity, Date.now())) { void expire(); return; }
      lastActivity = Date.now();
      check();
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((event) => window.addEventListener(event, activity, { passive: true }));
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    check();
    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, activity));
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [queryClient, navigate]);
}