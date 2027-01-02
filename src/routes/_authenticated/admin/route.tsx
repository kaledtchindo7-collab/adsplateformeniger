import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AdminSidebar } from "@/components/AdminSidebar";
import { recordAdminLoginAlert } from "@/lib/admin-alerts.functions";
import { useAdminIdle } from "@/hooks/use-admin-idle";
import { adminAccessDecision } from "@/lib/admin-access";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw redirect({ to: "/auth" });
    const { data: roles, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", u.user.id);
    const isAdmin = (roles ?? []).some(
      (r) => r.role === "admin" || r.role === "super_admin",
    );
    if (roleError) throw new Error("Vérification du rôle impossible. Réessayez.");
    const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError) throw new Error("Vérification de la sécurité impossible. Réessayez.");
    const decision = adminAccessDecision(isAdmin, aal?.currentLevel ?? null);
    if (decision === "denied") throw redirect({ to: "/dashboard" });
    if (decision === "verify") throw redirect({ to: "/admin-access" });
  },
  component: AdminLayout,
});

function AdminLayout() {
  useAdminIdle();
  // Alerte externe (email / WhatsApp) une seule fois par session de navigation
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem("ads_admin_login_alerted") === "1") return;
    sessionStorage.setItem("ads_admin_login_alerted", "1");
    void recordAdminLoginAlert().catch(() => {
      /* l'alerte est de meilleure effort : jamais bloquante */
    });
  }, []);

  return (
    <div className="min-h-screen bg-background md:flex">
      <AdminSidebar />
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
