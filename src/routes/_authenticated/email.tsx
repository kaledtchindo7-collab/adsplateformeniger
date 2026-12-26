import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Mail } from "lucide-react";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/email")({
  component: EmailPage,
});

interface Notif { id: string; title: string; body: string | null; type: string; created_at: string; read: boolean | null; link: string | null; }

function EmailPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Notif[] | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from("notifications").select("id,title,body,type,created_at,read,link")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(100)
      .then(({ data }) => setRows((data ?? []) as unknown as Notif[]));
  }, [user]);

  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}>
        <div className="flex items-center gap-3">
          <BackArrow />
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-red-500"><Mail className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">Ads Email</h1>
            <p className="text-xs opacity-70">Notifications & messages internes</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2 space-y-2">
        {rows === null ? (
          <div className="text-center py-6 text-sm text-slate-500">Chargement…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            Aucun message pour le moment.
          </div>
        ) : rows.map((n) => (
          <div key={n.id} className={`rounded-2xl bg-slate-900 border p-3 ${n.read ? "border-slate-800" : "border-orange-500/40"}`}>
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase text-orange-400">{n.type}</div>
              <div className="text-[10px] text-slate-500">{new Date(n.created_at).toLocaleString("fr-FR")}</div>
            </div>
            <div className="text-sm font-bold mt-1">{n.title}</div>
            {n.body && <div className="text-xs text-slate-300 mt-1">{n.body}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
