import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BackArrow } from "@/components/BackArrow";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  component: AuditPage,
});

interface Row {
  id: string;
  admin_id: string;
  action: string;
  target_id: string | null;
  payload: any;
  created_at: string;
}

function AuditPage() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    supabase
      .from("admin_audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => setRows((data ?? []) as Row[]));
  }, []);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-6 flex items-center gap-1"><BackArrow fallback="/admin" /><h1 className="font-display text-2xl font-extrabold">Journal d'audit admin</h1></div>
      {rows === null ? (
        <div className="text-sm text-muted-foreground">Chargement...</div>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="rounded-lg border border-border bg-card/60 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted">{r.action}</span>
                <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString("fr-FR")}</span>
              </div>
              {r.payload && (
                <pre className="mt-2 text-[11px] text-muted-foreground overflow-x-auto">
                  {JSON.stringify(r.payload, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
