import { supabase } from "@/integrations/supabase/client";

/**
 * Groupe communautaire ADS — constantes et fonctions pures partagées par la
 * page /messages/communaute et le badge de l'icône Messages.
 */

export const COMMUNITY_BODY_MAX = 2000;
export const COMMUNITY_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const COMMUNITY_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const COMMUNITY_SEND_COOLDOWN_MS = 2000;
export const COMMUNITY_PAGE_SIZE = 30;
export const COMMUNITY_SUPPORT_PHONE = "+227 87 37 97 15";
export const COMMUNITY_SUPPORT_URL = "https://wa.me/22787379715";

/** Clé locale du jour (YYYY-MM-DD) pour regrouper les messages par date. */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/** Libellé du séparateur de date : Aujourd'hui, Hier, puis date complète. */
export function dayLabel(iso: string, now: Date = new Date()): string {
  if (dayKey(iso) === dayKey(now.toISOString())) return "Aujourd'hui";
  const hier = new Date(now.getTime() - 24 * 3600 * 1000);
  if (dayKey(iso) === dayKey(hier.toISOString())) return "Hier";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Heure affichée sur chaque message (HH:MM). */
export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Aperçu court d'un corps de message, pour les réponses et les épingles. */
export function snippet(text: string | null, max = 90): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export interface DayGroup<T> {
  key: string;
  label: string;
  items: T[];
}

/** Regroupe les messages (triés du plus ancien au plus récent) par jour. */
export function groupByDay<T extends { created_at: string }>(
  items: T[],
  now: Date = new Date(),
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  let current = "";
  for (const item of items) {
    const key = dayKey(item.created_at);
    if (key !== current) {
      groups.push({ key, label: dayLabel(item.created_at, now), items: [] });
      current = key;
    }
    groups[groups.length - 1].items.push(item);
  }
  return groups;
}

/** Non lus du groupe pour le badge « Messages » (0 si accès refusé). */
export async function countMyCommunityUnread(): Promise<number> {
  const { data, error } = await supabase.rpc("count_my_community_unread");
  if (error || data == null) return 0;
  return Number(data);
}
