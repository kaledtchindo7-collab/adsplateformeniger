import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  new URL("../../drizzle/migrations/0023_communaute_membres_valides.sql", import.meta.url),
  "utf8",
);
const sqlAssistant = readFileSync(
  new URL("../../drizzle/migrations/0024_assistant_ia_persistant.sql", import.meta.url),
  "utf8",
);

describe("accès au groupe communautaire (membres validés uniquement)", () => {
  it("is_validated_member exige statut actif ET validation effectuée", () => {
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain("validated_at IS NOT NULL");
    expect(sql).toContain("STABLE SECURITY DEFINER");
  });

  it("conversations et chat_messages (messagerie privée) ne sont pas modifiés", () => {
    expect(sql).not.toContain("ALTER TABLE public.conversations");
    expect(sql).not.toContain("ALTER TABLE public.chat_messages");
  });

  it("lecture et envoi réservés aux membres validés (l'admin peut modérer)", () => {
    expect(sql).toContain(
      "USING (public.is_validated_member(auth.uid()) OR public.is_admin(auth.uid()))",
    );
    expect(sql).toContain(
      "WITH CHECK (sender_id = auth.uid() AND public.is_validated_member(auth.uid()))",
    );
  });

  it("suppression douce : auteur ou admin, colonnes deleted_at/deleted_by uniquement", () => {
    expect(sql).toContain(
      "GRANT UPDATE (deleted_at, deleted_by) ON public.community_messages TO authenticated",
    );
    expect(sql).toContain("USING (sender_id = auth.uid() OR public.is_admin(auth.uid()))");
  });

  it("signalements : insertion par membre validé, lecture et traitement admin seuls", () => {
    expect(sql).toContain(
      "WITH CHECK (reporter_id = auth.uid() AND public.is_validated_member(auth.uid()))",
    );
    expect(sql).toContain("Seuls les admins lisent les signalements");
    expect(sql).toContain("Admin traite un signalement");
  });

  it("aucun accès anonyme : REVOKE ALL FROM anon sur chaque table", () => {
    for (const t of ["community_messages", "community_read_state", "community_reports"]) {
      expect(sql).toContain(`REVOKE ALL ON public.${t} FROM anon`);
    }
  });

  it("community_messages est publiée en temps réel (REPLICA IDENTITY FULL)", () => {
    expect(sql).toContain(
      "ALTER PUBLICATION supabase_realtime ADD TABLE public.community_messages",
    );
    expect(sql).toContain("REPLICA IDENTITY FULL");
  });

  it("bucket privé community-media : 3 Mo max, JPG/PNG/WEBP, membres validés", () => {
    expect(sql).toContain("INSERT INTO storage.buckets");
    expect(sql).toContain("3145728");
    expect(sql).toContain("'image/webp'");
    expect(sql).toContain("public = false");
    expect(sql).toContain(
      "bucket_id = 'community-media' AND public.is_validated_member(auth.uid())",
    );
  });

  it("contrainte : corps non vide OU image présente, 2 000 caractères max", () => {
    expect(sql).toContain("CHECK (btrim(body) <> '' OR image_path IS NOT NULL)");
    expect(sql).toContain("<= 2000");
  });
});

describe("profils publics du groupe — zéro donnée sensible exposée", () => {
  it("n'expose QUE id, full_name, avatar_url, badge_verified", () => {
    for (const safe of [
      "'id', p.id",
      "'full_name', p.full_name",
      "'avatar_url', p.avatar_url",
      "'badge_verified', p.badge_verified",
    ]) {
      expect(sql).toContain(safe);
    }
  });

  it("jamais email, téléphone, PIN, solde, statut interne ni code parrain", () => {
    for (const forbidden of ["'email'", "'phone'", "'pin'", "'balance'", "'role'", "'referral'", "'validated_by'", "'rejection_reason'"]) {
      expect(sql.toLowerCase()).not.toContain(forbidden);
    }
  });

  it("réservée aux utilisateurs authentifiés (jamais anon)", () => {
    expect(sql).toContain(
      "REVOKE ALL ON FUNCTION public.get_member_public_profiles(uuid[]) FROM PUBLIC, anon",
    );
    expect(sql).toContain(
      "GRANT EXECUTE ON FUNCTION public.get_member_public_profiles(uuid[]) TO authenticated, service_role",
    );
  });
});

describe("assistant IA — persistance strictement personnelle (0024)", () => {
  it("historique visible uniquement par son propriétaire", () => {
    expect(sqlAssistant).toContain("USING (user_id = auth.uid())");
    expect(sqlAssistant).toContain("WITH CHECK (user_id = auth.uid())");
  });

  it("aucune modification ni suppression client : le quota ne peut pas être contourné", () => {
    expect(sqlAssistant).toContain(
      "REVOKE UPDATE, DELETE ON public.ai_assistant_messages FROM authenticated",
    );
    expect(sqlAssistant).toContain("REVOKE ALL ON public.ai_assistant_messages FROM anon");
  });
});
