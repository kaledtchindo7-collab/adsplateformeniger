## Objectif

Finaliser la plateforme ADS: nouveau tableau de bord mobile style "SBC", corriger les 14 bugs listés, brancher toutes les pages sur Supabase, reçus PDF pro, FAB fonctionnels, animations, photo/message fondateur, admin complet.

## Note importante sur la base de données

Le projet Supabase actuellement connecté (`eqmlitgpbqlfmbketpde`) utilise un schéma anglais (`wallets`, `profiles.referral_code`, `payment_requests`, `withdrawal_requests`, `products`, `orders`, `referrals`, `notifications`, `promo_codes`, `platform_settings`…). Les tables que tu listes (`retraits`, `produits`, `achats`, `parrainages`, `recus`, `parametres`, `access_tokens`, `formations`, `evenements`…) et l'URL `xwzzkcwumybwnoesdmgj.supabase.co` viennent d'un autre projet.

Je vais donc **mapper 1:1** ton cahier des charges sur le schéma existant (ex: `retraits` → `withdrawal_requests`, `produits` → `products`, `parrainages` → `referrals`, `parametres` → `platform_settings`) et **ajouter par migration** ce qui manque vraiment: `access_tokens`, `formations`, `progressions_formations`, `evenements`, `participations_evenements`, `recus`, `boutiques.commission_config`.

Confirme-moi ce point avant que je lance — ou dis "reste sur la base actuelle" pour que je démarre.

## Plan d'exécution

### 1. Refonte du Dashboard mobile (style SBC / capture 1000172297.jpg)

Réécrire `src/routes/_authenticated/dashboard.tsx`:
- Header dégradé bleu foncé/violet: logo ADS rond, "BIENVENUE" jaune + `full_name` capitales blanches + email, cloche notifs + bouton déconnexion.
- Carte wallet blanche flottante: icône portefeuille orange, "SOLDE WALLET ADS · Disponible", bouton refresh, solde masquable (œil), point jaune "En attente" ou vert "Compte actif" selon `status`, QR mini (ouvre popup).
- Bandeau 3 stats: Validés (vert ✓), En attente (horloge jaune), TOTAL (carte orange pleine, blanc).
- Grille "Mes services" 4 colonnes (Formations, Cours, Store, Wallet / Ma carte, Dépôt, Suivi, Livraison / Service, Monétisation, Créateurs, Connect / Email) — carrés colorés arrondis, icône blanche, label dessous.
- Bottom nav fixe bleu foncé 5 onglets: Accueil (orange actif), Formations, Store, Carte, Profil.
- Supprimer le bandeau rose/rouge d'erreur en haut, retirer l'émoji 🖐️ du bonjour.

### 2. Corrections des 14 bugs

Traités dans cet ordre, en un seul batch:
1. `BroadcastBanner` masqué si aucun broadcast actif — supprime le bandeau rose.
2. Message "Bonjour {prenom} !" sans émoji, alimenté par `profiles.full_name`.
3. Dépôt: page `depot.tsx` existe déjà — vérifier insert dans `payment_requests` + `notify_user(admin, …)`.
4. Retrait: `retrait.tsx` via RPC `request_withdrawal` — ajouter notif admin.
5. Transfert: `transfert.tsx` via RPC `transfer_funds` (déjà en place, frais 1%).
6. QR: popup agrandi + bouton "Télécharger PNG" + "Partager WhatsApp".
7. Boutiques (13): page `boutiques.tsx` + `boutiques.$slug.tsx` — état vide élégant "Aucun produit disponible…" si `products` vide.
8. Admin dashboard `admin/index.tsx`: requêtes count sur `profiles`, `payment_requests(status=pending)`, `withdrawal_requests(status=pending)`, sum `orders.platform_share`.
9. Admin users `admin/users.tsx`: liste `profiles` + état vide.
10. Token unique: nouvelle table `access_tokens (token text 32, user_id, expires_at)` + génération après `approve_payment` + boutons Copier/WhatsApp.
11. Uniformiser messages FR, spinners sur boutons, toasts verts succès.
12. Admin settings `admin/settings.tsx`: lit/écrit `platform_settings` (prix `1600`, `withdrawals_enabled`, `signups_enabled`, `maintenance_mode`, `whatsapp_number=+22787379715`).
13. Navbar dupliquée sur boutiques: retirer le Header interne.
14. Brancher tous les compteurs dashboard sur `wallets`, `user_stats`, `referrals`, `orders`, `profiles`.

### 3. Création de produits (13 boutiques)

Page `_authenticated/produits.tsx` déjà présente — la compléter:
- Formulaire: titre, description, prix, catégorie, image cover, fichier produit, boutique cible (select 13), aperçu gratuit 30%, bouton PUBLIER.
- Upload fichiers via nouveau bucket Storage `products` (PDF, MP4, MP3, ZIP, JPG, PNG, DOC, HTML/CSS/JS — max 500 Mo).
- Insert `products` avec `status='pending'` + notif admin.
- Vue "Mes produits" avec statut (En attente/Actif/Rejeté), stats vues/ventes/revenus.
- Migration: ajouter colonnes manquantes à `products` si besoin (`file_url`, `preview_pct`, `category`) et seed des 13 `boutiques` avec la config de commission de ton tableau (stockée en JSON dans `boutiques.commission_config`).

### 4. Reçus PDF pro (existants — à enrichir)

`src/lib/receipt.ts` existe. Enrichir avec:
- Logo ADS, "Niamey, Niger", numéro `ADS-2026-XXXXXX`, QR de vérification, cachet "Vérifié", statut coloré, WhatsApp support.
- Boutons Imprimer / Télécharger PDF / Partager WhatsApp sur chaque reçu.
- Table `recus` (nouvelle) pour archiver + page "Mes reçus" dans le profil.
- Génération auto après dépôt approuvé, retrait approuvé, vente, transfert.

### 5. Boutons flottants (FAB)

Nouveau composant `FloatingActions.tsx` monté dans `__root.tsx`, visible sur toutes les pages:
- 🤖 Assistant IA orange → ouvre `/assistant` (chat AI déjà branché sur Lovable AI Gateway).
- ⬇️ Bleu → déclenche `beforeinstallprompt` PWA (manifest déjà présent).
- ✉️ Rouge → `https://wa.me/22787379715`.

### 6. Photo & message fondateur + vidéo hero

- Générer image "Khaled fondateur" via imagegen (cadre glassmorphism).
- Insérer sur `/auth` (droite) et section hero `/` avec message "Préférez une opportunité, pas un simple emploi." + CTA "OSEZ L'OPPORTUNITÉ !".
- Vidéo hero 20-30s: intégrer un `<video autoplay muted loop>` avec placeholder mp4 (ou animation Lottie si pas de vidéo fournie — je te demanderai le fichier).

### 7. Animations

- `framer-motion` (déjà installé) pour fade-in au scroll, pulse boutons, texte progressif.
- `canvas-confetti` pour réussites (dépôt validé, vente).
- Compteurs animés sur `StatsBar`, carrousel témoignages auto, glassmorphism hover.

### 8. Admin complet

- `admin/index.tsx`: KPIs temps réel + graphs (recharts déjà dispo).
- `admin/users.tsx`, `admin/payments.tsx`, `admin/withdrawals.tsx`, `admin/treasury.tsx`, `admin/promo.tsx`, `admin/broadcast.tsx`, `admin/settings.tsx`, `admin/audit.tsx` — tous branchés Supabase avec états vides.
- Validation dépôt → génère `access_tokens` + notif user avec lien 24h.

### 9. Détails techniques

```text
Nouvelles tables migration:
  - access_tokens(id, user_id FK, token text unique, expires_at, used_at)
  - recus(id, user_id, kind, ref_id, numero unique, pdf_url, payload jsonb)
  - formations(id, boutique_id, title, description, price, cover, video_url, pdf_url, status)
  - progressions_formations(user_id, formation_id, pct, last_seen_at)
  - evenements(id, title, description, starts_at, cover)
  - participations_evenements(user_id, evenement_id)

Storage buckets:
  - products (public read, auth write)
  - receipts (private)
  - avatars (public)

RPC ajoutés:
  - issue_access_token(_user_id) -> text 32
  - approve_payment_v2 (wrap existant + génération token + reçu)
```

Palette respectée: fond sombre existant, orange `#FF6B35` (actions), vert `#00D4AA` (succès), rouge `#EF4444` (alertes), bleu foncé nav.

## Livrables

- 1 migration SQL (tables, RPC, seed 13 boutiques, buckets).
- ~15 fichiers front réécrits/créés (dashboard, FAB, produits, reçus, boutiques, admin).
- 1 image générée (fondateur).
- 0 régression sur le design sombre existant hors dashboard mobile (qui suit ton mock SBC).

## À confirmer avant de builder

1. **On reste sur le projet Supabase actuel** (`eqmlitgpbqlfmbketpde`, schéma EN mappé sur tes noms FR) — OK ?
2. **Vidéo d'accueil**: tu me fournis un `.mp4`, ou je pars sur une animation Lottie/canvas ?
3. **Photo Khaled**: je la génère via IA, ou tu m'uploades la vraie photo ?
