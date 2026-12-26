import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AdminSidebar } from "@/components/AdminSidebar";
import { recordAdminLoginAlert } from "@/lib/admin-alerts.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", u.user.id);
    const isAdmin = (roles ?? []).some(
      (r: any) => r.role === "admin" || r.role === "super_admin",
    );
    if (!isAdmin) throw redirect({ to: "/dashboard" });
  },
  component: AdminLayout,
});

function AdminLayout() {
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
