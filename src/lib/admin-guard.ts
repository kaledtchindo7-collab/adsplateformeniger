/**
 * Garde d'administration pour les fonctions serveur : vérifie le rôle
 * `admin` ou `super_admin` de l'appelant dans `user_roles`.
 * À utiliser dans un `.handler` derrière le middleware requireSupabaseAuth.
 */
export async function requireAdminRole(
  supabase: { rpc: (name: "is_admin", args: { _user_id: string }) => any },
  userId: string,
): Promise<void> {
  const { data: isAdmin, error } = await supabase.rpc("is_admin", { _user_id: userId });
  if (error) throw new Error("Vérification du rôle impossible");
  if (isAdmin !== true) throw new Error("Accès admin : rôle et double authentification requis");
}
