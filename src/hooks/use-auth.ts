import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "user" | "admin" | "super_admin";
export type AccountStatus = "pending" | "active" | "rejected" | "banned";

export interface AuthState {
  loading: boolean;
  user: User | null;
  session: Session | null;
  roles: AppRole[];
  status: AccountStatus | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

const initial: AuthState = {
  loading: true,
  user: null,
  session: null,
  roles: [],
  status: null,
  isAdmin: false,
  isSuperAdmin: false,
};

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(initial);

  useEffect(() => {
    let cancelled = false;

    async function load(session: Session | null) {
      if (!session?.user) {
        if (!cancelled) setState({ ...initial, loading: false });
        return;
      }
      const userId = session.user.id;

      // Defer extra fetches so onAuthStateChange callback never blocks.
      setTimeout(async () => {
        const [{ data: rolesData }, { data: profile }] = await Promise.all([
          supabase.from("user_roles").select("role").eq("user_id", userId),
          supabase.from("profiles").select("status").eq("id", userId).maybeSingle(),
        ]);
        if (cancelled) return;
        const roles = (rolesData ?? []).map((r: any) => r.role as AppRole);
        setState({
          loading: false,
          user: session.user,
          session,
          roles,
          status: (profile?.status as AccountStatus | undefined) ?? null,
          isAdmin: roles.includes("admin") || roles.includes("super_admin"),
          isSuperAdmin: roles.includes("super_admin"),
        });
      }, 0);
    }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      load(session);
    });

    supabase.auth.getSession().then(({ data }) => load(data.session));

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}
