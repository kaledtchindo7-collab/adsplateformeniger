import { useSyncExternalStore } from "react";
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
  /** true si le chargement des rôles ou du statut a échoué (réseau lent, coupure) */
  error?: boolean;
}

const initial: AuthState = {
  loading: true,
  user: null,
  session: null,
  roles: [],
  status: null,
  isAdmin: false,
  isSuperAdmin: false,
  error: false,
};
const signedOut: AuthState = { ...initial, loading: false };

/* État partagé : une seule écoute et un seul chargement pour toute l'application */
let state: AuthState = initial;
let started = false;
let receivedEvent = false;
let sequence = 0;
const listeners = new Set<() => void>();

function emit(next: AuthState) {
  state = next;
  listeners.forEach((l) => l());
}

function build(session: Session, roles: AppRole[], status: AccountStatus | null, error = false): AuthState {
  return {
    loading: false,
    user: session.user,
    session,
    roles,
    status,
    isAdmin: roles.includes("admin") || roles.includes("super_admin"),
    isSuperAdmin: roles.includes("super_admin"),
    error,
  };
}

async function loadExtras(session: Session) {
  const current = ++sequence; // une réponse plus ancienne ne doit jamais écraser une plus récente
  const userId = session.user.id;
  try {
    const [rolesRes, profileRes] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("profiles").select("status").eq("id", userId).maybeSingle(),
    ]);
    if (current !== sequence) return;
    if (rolesRes.error || profileRes.error) throw rolesRes.error ?? profileRes.error;

    const roles = (rolesRes.data ?? []).map((r) => r.role as AppRole);
    emit(build(session, roles, (profileRes.data?.status as AccountStatus | undefined) ?? null));
  } catch (error) {
    if (current !== sequence) return;
    console.error("Chargement du profil impossible", error);
    // Même utilisateur : on garde ses rôles connus pour ne pas l'éjecter à cause d'une coupure réseau
    const same = state.user?.id === userId;
    emit(build(session, same ? state.roles : [], same ? state.status : null, true));
  }
}

function handleSession(session: Session | null, event?: string) {
  if (!session?.user) {
    sequence++;
    emit(signedOut);
    return;
  }
  // Renouvellement automatique du jeton : rien à recharger
  if (event === "TOKEN_REFRESHED" && state.user?.id === session.user.id) {
    emit({ ...state, user: session.user, session });
    return;
  }
  // Différé : on n'appelle jamais Supabase directement dans le callback d'authentification
  setTimeout(() => void loadExtras(session), 0);
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    receivedEvent = true;
    handleSession(session, event);
  });
  supabase.auth
    .getSession()
    .then(({ data }) => {
      if (!receivedEvent) handleSession(data.session, "INITIAL_SESSION");
    })
    .catch(() => {
      if (!receivedEvent) emit({ ...signedOut, error: true });
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

/** À appeler après une action qui change le compte (validation par l'admin, changement de rôle). */
export function refreshAuth() {
  if (state.session) void loadExtras(state.session);
}

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, () => state, () => initial);
}
