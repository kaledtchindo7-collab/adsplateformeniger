import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COMMUNITY_IMAGE_MAX_BYTES,
  dayKey,
  dayLabel,
  groupByDay,
  snippet,
} from "./community";

const sql = readFileSync(
  new URL("../../drizzle/migrations/0027_communaute_pro.sql", import.meta.url),
  "utf8",
);

describe("séparateurs de date du groupe communautaire", () => {
  it("dayKey regroupe par jour local (YYYY-MM-DD)", () => {
    const a = new Date(2027, 0, 2, 8, 0).toISOString();
    const b = new Date(2027, 0, 2, 23, 59).toISOString();
    const c = new Date(2027, 0, 3, 0, 1).toISOString();
    expect(dayKey(a)).toBe("2027-01-02");
    expect(dayKey(b)).toBe("2027-01-02");
    expect(dayKey(c)).toBe("2027-01-03");
  });

  it("dayLabel affiche Aujourd'hui, Hier, puis la date complète", () => {
    const now = new Date(2027, 0, 2, 12, 0);
    expect(dayLabel(now.toISOString(), now)).toBe("Aujourd'hui");
    expect(dayLabel(new Date(now.getTime() - 24 * 3600 * 1000).toISOString(), now)).toBe("Hier");
    const older = new Date(2026, 10, 15, 10, 0).toISOString();
    const label = dayLabel(older, now);
    expect(label).not.toBe("Aujourd'hui");
    expect(label).not.toBe("Hier");
    expect(label).toMatch(/^15\s+\S+\s+2026$/);
  });

  it("groupByDay regroupe les messages du plus ancien au plus récent", () => {
    const now = new Date(2027, 0, 2, 12, 0);
    const items = [
      { created_at: new Date(2026, 11, 31, 9, 0).toISOString() },
      { created_at: new Date(2027, 0, 1, 18, 0).toISOString() },
      { created_at: new Date(2027, 0, 2, 10, 0).toISOString() },
      { created_at: now.toISOString() },
    ];
    const groups = groupByDay(items, now);
    expect(groups).toHaveLength(3);
    expect(groups.map((g) => g.items.length)).toEqual([1, 1, 2]);
    expect(groups[0].label).not.toBe("Aujourd'hui");
    expect(groups[1].label).toBe("Hier");
    expect(groups[2].label).toBe("Aujourd'hui");
  });

  it("snippet tronque proprement les aperçus de citation", () => {
    expect(snippet(null)).toBe("");
    expect(snippet("  bonjour  ")).toBe("bonjour");
    const long = "a".repeat(120);
    const cut = snippet(long, 90);
    expect(cut.length).toBeLessThanOrEqual(90);
    expect(cut.endsWith("…")).toBe(true);
    expect(snippet("court", 90)).toBe("court");
  });

  it("les images du groupe montent à 5 Mo maximum", () => {
    expect(COMMUNITY_IMAGE_MAX_BYTES).toBe(5 * 1024 * 1024);
  });
});

describe("migration 0027 : sécurité et modération du groupe", () => {
  it("la suspension ferme l'accès : is_validated_member exclut les suspendus", () => {
    expect(sql).toContain("AND NOT EXISTS (");
    expect(sql).toContain("SELECT 1 FROM public.community_suspensions");
  });

  it("l'envoi requiert la charte acceptée, sauf pour l'admin, et respecte le mode annonces", () => {
    expect(sql).toContain("OR EXISTS (");
    expect(sql).toContain("FROM public.community_charter c");
    expect(sql).toContain("WHERE s.announcements_only");
  });

  it("anti-spam côté base : un message toutes les 2 secondes maximum", () => {
    expect(sql).toContain("community_messages_antispam");
    expect(sql).toContain("interval '2 seconds'");
  });

  it("aucun accès anonyme : REVOKE ALL FROM anon sur chaque nouvelle table", () => {
    for (const t of ["community_settings", "community_pins", "community_suspensions", "community_charter"]) {
      expect(sql).toContain(`REVOKE ALL ON public.${t} FROM anon`);
    }
  });

  it("annonces épinglées et réglages : écriture réservée à l'admin", () => {
    expect(sql).toContain('"Admin épingle une annonce"');
    expect(sql).toContain('"Admin retire une annonce épinglée"');
    expect(sql).toContain('"Admin règle le mode annonces"');
    expect(sql).toContain("GRANT UPDATE (announcements_only, updated_by, updated_at)");
  });

  it("suspensions : le membre voit la sienne, l'admin seul suspend (jamais un admin)", () => {
    expect(sql).toContain('"Chacun voit sa propre suspension"');
    expect(sql).toContain("user_id = auth.uid() OR public.is_admin(auth.uid())");
    expect(sql).toContain("public.is_admin(auth.uid()) AND NOT public.is_admin(user_id)");
    expect(sql).toContain('"Admin lève une suspension"');
  });

  it("charte : acceptation en son nom, non révocable (ni UPDATE ni DELETE)", () => {
    expect(sql).toContain("REVOKE UPDATE, DELETE ON public.community_charter FROM authenticated");
    expect(sql).toContain("WITH CHECK (user_id = auth.uid() AND public.is_validated_member(auth.uid()))");
  });

  it("photos jusqu'à 5 Mo et colonne de réponse sur community_messages", () => {
    expect(sql).toContain("SET file_size_limit = 5242880");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS reply_to_message_id uuid");
  });

  it("RPC de comptage : membres réels et non lus, réservés aux connectés", () => {
    expect(sql).toContain("get_community_member_count");
    expect(sql).toContain("count_my_community_unread");
    expect(sql).toContain(
      "GRANT EXECUTE ON FUNCTION public.get_community_member_count() TO authenticated, service_role",
    );
    expect(sql).toContain(
      "GRANT EXECUTE ON FUNCTION public.count_my_community_unread() TO authenticated, service_role",
    );
  });

  it("la modération arrive en direct : nouvelles tables dans supabase_realtime", () => {
    for (const t of ["community_pins", "community_settings", "community_suspensions"]) {
      expect(sql).toContain(`'${t}'`);
    }
    expect(sql).toContain("REPLICA IDENTITY FULL");
  });
});
