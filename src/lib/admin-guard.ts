/**
 * Garde d'administration pour les fonctions serveur : vérifie le rôle
 * `admin` ou `super_admin` de l'appelant dans `user_roles`.
 * À utiliser dans un `.handler` derrière le middleware requireSupabaseAuth.
 */
export async function requireAdminRole(
  supabase: { from: (t: string) => any },
  userId: string,
): Promise<void> {
  const { data: roles, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) throw new Error("Vérification du rôle impossible");
  const isAdmin = (roles ?? []).some(
    (r: { role: string }) => r.role === "admin" || r.role === "super_admin",
  );
  if (!isAdmin) throw new Error("Réservé aux administrateurs");
}
