import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { BackArrow } from "@/components/BackArrow";
import {
  Users,
  Plus,
  ImagePlus,
  FileUp,
  Eye,
  Pencil,
  Archive,
  PauseCircle,
  PlayCircle,
  FileText,
  Video,
  Music,
  Package,
  ShoppingCart,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Trash2,
  RefreshCw,
  Rocket,
  Save,
  ChevronLeft,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/createurs")({
  component: CreatorsPage,
});

const CATEGORIES = [
  "Marketing",
  "Business",
  "Informatique",
  "IA",
  "Design",
  "Commerce",
  "Entrepreneuriat",
  "Développement personnel",
  "Finance",
  "Réseaux sociaux",
  "E-commerce",
  "Autres",
];
const NIVEAUX = [
  { v: "debutant", l: "Débutant" },
  { v: "intermediaire", l: "Intermédiaire" },
  { v: "avance", l: "Avancé" },
  { v: "tous", l: "Tous niveaux" },
];
const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
  zip: "application/zip",
};
const MAX_CONTENT_SIZE = 500 * 1024 * 1024; // 500 Mo
const MAX_COVER_SIZE = 10 * 1024 * 1024;

interface Formation {
  id: string;
  reference: string | null;
  titre: string;
  description: string | null;
  description_courte: string | null;
  categorie: string | null;
  langue: string | null;
  duree_estimee: string | null;
  niveau: string | null;
  prix: number;
  prix_promo: number | null;
  countdown_end: string | null;
  gratuite: boolean;
  cover_url: string | null;
  cover_path: string | null;
  url_stockage: string | null;
  content_path: string | null;
  content_name: string | null;
  content_size: number | null;
  type_fichier: string | null;
  statut: string;
  vues: number;
  ventes: number;
  created_at: string;
}

interface FormState {
  titre: string;
  description_courte: string;
  description: string;
  categorie: string;
  niveau: string;
  langue: string;
  duree_estimee: string;
  prix: string;
  prix_promo: string;
  countdown_end: string;
  gratuite: boolean;
}

const EMPTY_FORM: FormState = {
  titre: "",
  description_courte: "",
  description: "",
  categorie: "",
  niveau: "debutant",
  langue: "fr",
  duree_estimee: "",
  prix: "",
  prix_promo: "",
  countdown_end: "",
  gratuite: false,
};

interface UploadState {
  progress: number;
  status: "idle" | "uploading" | "done" | "error";
  name?: string;
  size?: number;
}

const fmtSize = (n?: number | null) => {
  if (!n) return "";
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} Mo`;
  return `${Math.round(n / 1024)} Ko`;
};

async function uploadWithProgress(
  bucket: string,
  path: string,
  file: Blob,
  contentType: string,
  onProgress: (p: number) => void,
) {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  const url = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${bucket}/${path}`;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("apikey", import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Échec de l'upload"));
    xhr.onerror = () => reject(new Error("Connexion interrompue. Réessayez."));
    xhr.send(file);
  });
}

async function signedUrl(path: string) {
  const { data } = await supabase.storage
    .from("formations")
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
  return data?.signedUrl ?? null;
}

async function compressImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b!), "image/jpeg", 0.82));
}

function CreatorsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Formation[] | null>(null);
  const [filter, setFilter] = useState<"toutes" | "active" | "draft" | "archive">("toutes");
  const [editing, setEditing] = useState<Formation | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [step, setStep] = useState(1);
  const [cover, setCover] = useState<UploadState>({ progress: 0, status: "idle" });
  const [content, setContent] = useState<UploadState>({ progress: 0, status: "idle" });
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [publishing, setPublishing] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const contentInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    if (!user) return;
    supabase
      .from("formations")
      .select("*")
      .eq("creator_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setRows((data ?? []) as unknown as Formation[]));
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  // ---- Draft autosave (debounce 2s) ----
  const persist = useCallback(async (f: Formation, frm: FormState) => {
    setSaveState("saving");
    const { error } = await supabase
      .from("formations")
      .update({
        titre: frm.titre || "Sans titre",
        description: frm.description || null,
        description_courte: frm.description_courte || null,
        categorie: frm.categorie || null,
        niveau: frm.niveau,
        langue: frm.langue,
        duree_estimee: frm.duree_estimee || null,
        prix: frm.gratuite ? 0 : Number(frm.prix || 0),
        prix_promo: frm.gratuite || !frm.prix_promo ? null : Number(frm.prix_promo),
        countdown_end: frm.countdown_end ? new Date(frm.countdown_end).toISOString() : null,
        gratuite: frm.gratuite,
        updated_at: new Date().toISOString(),
      })
      .eq("id", f.id);
    setSaveState(error ? "error" : "saved");
    if (!error) setLastSaved(new Date());
  }, []);

  const scheduleSave = useCallback(
    (f: Formation, frm: FormState) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => persist(f, frm), 2000);
    },
    [persist],
  );

  const updateForm = (patch: Partial<FormState>) => {
    setForm((prev) => {
      const next = { ...prev, ...patch };
      if (editing) scheduleSave(editing, next);
      return next;
    });
  };

  // ---- New draft ----
  async function startNew() {
    if (!user) return;
    const ref = `ADS-FORM-2026-${String(Math.floor(100000 + Math.random() * 900000))}`;
    const { data, error } = await supabase
      .from("formations")
      .insert({
        creator_id: user.id,
        titre: "Sans titre",
        prix: 0,
        statut: "draft",
        reference: ref,
      })
      .select("*")
      .single();
    if (error) return toast.error("Impossible de créer le brouillon");
    openEditor(data as unknown as Formation);
  }

  async function openEditor(f: Formation) {
    setEditing(f);
    setForm({
      titre: f.titre === "Sans titre" ? "" : f.titre,
      description_courte: f.description_courte ?? "",
      description: f.description ?? "",
      categorie: f.categorie ?? "",
      niveau: f.niveau ?? "debutant",
      langue: f.langue ?? "fr",
      duree_estimee: f.duree_estimee ?? "",
      prix: f.prix ? String(f.prix) : "",
      prix_promo: f.prix_promo ? String(f.prix_promo) : "",
      countdown_end: f.countdown_end ? new Date(f.countdown_end).toISOString().slice(0, 16) : "",
      gratuite: f.gratuite,
    });
    setCover(f.cover_path ? { progress: 100, status: "done" } : { progress: 0, status: "idle" });
    setContent(
      f.content_path
        ? {
            progress: 100,
            status: "done",
            name: f.content_name ?? undefined,
            size: f.content_size ?? undefined,
          }
        : { progress: 0, status: "idle" },
    );
    setCoverPreview(f.cover_path ? await signedUrl(f.cover_path) : null);
    setStep(1);
    setSaveState("idle");
  }

  // ---- Cover upload ----
  async function pickCover(file: File) {
    if (!editing || !user) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type))
      return toast.error("Format de fichier non accepté. (JPG, PNG, WEBP)");
    if (file.size > MAX_COVER_SIZE) return toast.error("Fichier trop volumineux (max 10 Mo).");
    setCover({ progress: 0, status: "uploading", name: file.name, size: file.size });
    try {
      const blob = await compressImage(file);
      const path = `${user.id}/${editing.id}/cover/cover.jpg`;
      await uploadWithProgress("formations", path, blob, "image/jpeg", (p) =>
        setCover((c) => ({ ...c, progress: p })),
      );
      const url = await signedUrl(path);
      await supabase
        .from("formations")
        .update({ cover_path: path, cover_url: url })
        .eq("id", editing.id);
      setCover({ progress: 100, status: "done", name: file.name, size: blob.size });
      setCoverPreview(url);
      setEditing({ ...editing, cover_path: path, cover_url: url });
      toast.success("Image importée");
    } catch (e: any) {
      setCover((c) => ({ ...c, status: "error" }));
      toast.error(e.message ?? "L'upload a échoué.");
    }
  }

  async function removeCover() {
    if (!editing) return;
    if (editing.cover_path) await supabase.storage.from("formations").remove([editing.cover_path]);
    await supabase
      .from("formations")
      .update({ cover_path: null, cover_url: null })
      .eq("id", editing.id);
    setCover({ progress: 0, status: "idle" });
    setCoverPreview(null);
    setEditing({ ...editing, cover_path: null, cover_url: null });
  }

  // ---- Content upload ----
  async function pickContent(file: File) {
    if (!editing || !user) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!CONTENT_TYPES[ext])
      return toast.error("Format de fichier non accepté. (PDF, MP4, MP3, ZIP)");
    if (file.size > MAX_CONTENT_SIZE) return toast.error("Fichier trop volumineux (max 500 Mo).");
    setContent({ progress: 0, status: "uploading", name: file.name, size: file.size });
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/${editing.id}/content/${Date.now()}-${safeName}`;
      await uploadWithProgress("formations", path, file, CONTENT_TYPES[ext], (p) =>
        setContent((c) => ({ ...c, progress: p })),
      );
      const url = await signedUrl(path);
      await supabase
        .from("formations")
        .update({
          content_path: path,
          url_stockage: url,
          content_name: file.name,
          content_size: file.size,
          type_fichier: ext,
        })
        .eq("id", editing.id);
      setContent({ progress: 100, status: "done", name: file.name, size: file.size });
      setEditing({
        ...editing,
        content_path: path,
        url_stockage: url,
        content_name: file.name,
        content_size: file.size,
        type_fichier: ext,
      });
      toast.success("Contenu importé");
    } catch (e: any) {
      setContent((c) => ({ ...c, status: "error" }));
      toast.error(e.message ?? "L'upload a échoué.");
    }
  }

  async function removeContent() {
    if (!editing) return;
    if (editing.content_path)
      await supabase.storage.from("formations").remove([editing.content_path]);
    await supabase
      .from("formations")
      .update({
        content_path: null,
        url_stockage: null,
        content_name: null,
        content_size: null,
        type_fichier: null,
      })
      .eq("id", editing.id);
    setContent({ progress: 0, status: "idle" });
    setEditing({
      ...editing,
      content_path: null,
      url_stockage: null,
      content_name: null,
      content_size: null,
      type_fichier: null,
    });
  }

  // ---- Validation & publication ----
  function missing(): string[] {
    const m: string[] = [];
    if (!form.titre.trim()) m.push("Titre");
    if (!form.description.trim()) m.push("Description");
    if (!form.categorie) m.push("Catégorie");
    if (!form.niveau) m.push("Niveau");
    if (!editing?.cover_path) m.push("Image de couverture");
    if (!editing?.content_path) m.push("Fichier principal");
    if (!form.gratuite) {
      const p = Number(form.prix);
      if (!p || p <= 0) m.push("Prix");
      if (form.prix_promo && Number(form.prix_promo) >= p)
        m.push("Prix promo inférieur au prix normal");
    }
    return m;
  }

  async function publish() {
    if (!editing) return;
    const miss = missing();
    if (miss.length > 0) {
      toast.error(
        `Il manque encore ${miss.length} élément${miss.length > 1 ? "s" : ""} : ${miss.join(", ")}`,
      );
      return;
    }
    try {
      setPublishing("Préparation de votre formation...");
      await persist(editing, form);
      setPublishing("Vérification des informations...");
      await new Promise((r) => setTimeout(r, 400));
      setPublishing("Publication de votre formation...");
      const { error } = await supabase
        .from("formations")
        .update({ statut: "active" })
        .eq("id", editing.id);
      if (error) throw error;
      toast.success("Formation publiée avec succès");
      setEditing(null);
      load();
    } catch {
      toast.error("Votre formation n'a pas pu être publiée.");
    } finally {
      setPublishing(null);
    }
  }

  async function setStatut(f: Formation, statut: string) {
    const { error } = await supabase.from("formations").update({ statut }).eq("id", f.id);
    if (error) return toast.error(error.message);
    toast.success(
      statut === "archive"
        ? "Formation archivée"
        : statut === "active"
          ? "Formation réactivée"
          : "Formation désactivée",
    );
    load();
  }

  const filtered = (rows ?? []).filter((r) =>
    filter === "toutes"
      ? true
      : filter === "active"
        ? r.statut === "active"
        : filter === "draft"
          ? r.statut === "draft"
          : r.statut === "archive",
  );

  const promoPct =
    form.prix && form.prix_promo && Number(form.prix_promo) < Number(form.prix)
      ? Math.round((1 - Number(form.prix_promo) / Number(form.prix)) * 100)
      : 0;

  // ==================== EDITOR ====================
  if (editing) {
    const steps = ["Informations", "Contenu", "Prix", "Aperçu", "Publication"];
    return (
      <div className="min-h-screen bg-[#0A0F1E] text-white pb-24">
        <div
          className="px-4 pt-6 pb-6"
          style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}
        >
          <button
            onClick={() => {
              setEditing(null);
              load();
            }}
            className="inline-flex items-center gap-1 text-xs opacity-70 mb-2"
          >
            <ChevronLeft className="h-3 w-3" /> Mes formations
          </button>
          <h1 className="font-display text-xl font-black">Éditeur de formation</h1>
          <div className="flex items-center justify-between mt-1">
            <p className="text-[11px] opacity-60">{editing.reference}</p>
            <p className="text-[11px] flex items-center gap-1">
              {saveState === "saving" && (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Enregistrement...
                </>
              )}
              {saveState === "saved" && (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" /> Brouillon enregistré
                  {lastSaved
                    ? ` · ${lastSaved.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
                    : ""}
                </>
              )}
              {saveState === "error" && (
                <>
                  <AlertTriangle className="h-3 w-3 text-red-400" /> Échec de sauvegarde
                </>
              )}
            </p>
          </div>
          {/* Steps */}
          <div className="flex gap-1 mt-4">
            {steps.map((s, i) => (
              <button
                key={s}
                onClick={() => setStep(i + 1)}
                className={`flex-1 rounded-lg py-1.5 text-[10px] font-bold transition ${step === i + 1 ? "bg-orange-500 text-white" : step > i + 1 ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-white/50"}`}
              >
                {i + 1}. {s}
              </button>
            ))}
          </div>
        </div>

        <div className="px-4 mt-4 space-y-4">
          {/* STEP 1 — Informations */}
          {step === 1 && (
            <div className="space-y-3">
              <Field
                label="Titre de la formation *"
                error={!form.titre.trim() ? "Titre obligatoire" : ""}
              >
                <input
                  value={form.titre}
                  onChange={(e) => updateForm({ titre: e.target.value })}
                  placeholder="Ex : Marketing digital pour débutants"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm focus:border-orange-500 outline-none"
                />
              </Field>
              <Field label="Description courte">
                <input
                  value={form.description_courte}
                  onChange={(e) => updateForm({ description_courte: e.target.value })}
                  placeholder="Une phrase d'accroche"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm focus:border-orange-500 outline-none"
                />
              </Field>
              <Field
                label="Description complète *"
                error={!form.description.trim() ? "Description obligatoire" : ""}
              >
                <textarea
                  value={form.description}
                  onChange={(e) => updateForm({ description: e.target.value })}
                  placeholder="Contenu, objectifs, public visé..."
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm min-h-28 focus:border-orange-500 outline-none"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Catégorie *" error={!form.categorie ? "Catégorie obligatoire" : ""}>
                  <select
                    value={form.categorie}
                    onChange={(e) => updateForm({ categorie: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-3 text-sm"
                  >
                    <option value="">Choisir...</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Niveau *">
                  <select
                    value={form.niveau}
                    onChange={(e) => updateForm({ niveau: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-3 text-sm"
                  >
                    {NIVEAUX.map((n) => (
                      <option key={n.v} value={n.v}>
                        {n.l}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Langue">
                  <select
                    value={form.langue}
                    onChange={(e) => updateForm({ langue: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-3 text-sm"
                  >
                    <option value="fr">Français</option>
                    <option value="hausa">Haoussa</option>
                    <option value="zarma">Zarma</option>
                    <option value="en">Anglais</option>
                  </select>
                </Field>
                <Field label="Durée estimée">
                  <input
                    value={form.duree_estimee}
                    onChange={(e) => updateForm({ duree_estimee: e.target.value })}
                    placeholder="Ex : 2h30"
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm"
                  />
                </Field>
              </div>
              <NextButton onClick={() => setStep(2)} />
            </div>
          )}

          {/* STEP 2 — Contenu */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Cover */}
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-sm font-bold mb-1">Image de couverture *</div>
                <p className="text-[11px] text-slate-400 mb-3">
                  Format recommandé : 1280 × 720 px · JPG, PNG, WEBP
                </p>
                {coverPreview ? (
                  <div className="space-y-2">
                    <img
                      src={coverPreview}
                      alt=""
                      className="w-full h-40 object-cover rounded-xl"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => coverInput.current?.click()}
                        className="flex-1 rounded-lg bg-slate-800 py-2 text-xs font-bold"
                      >
                        Remplacer
                      </button>
                      <button
                        onClick={removeCover}
                        className="rounded-lg bg-red-500/15 text-red-400 px-4 py-2 text-xs font-bold"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => coverInput.current?.click()}
                    disabled={cover.status === "uploading"}
                    className="w-full rounded-2xl border-2 border-dashed border-slate-700 py-10 flex flex-col items-center gap-2 text-slate-400 active:border-orange-500"
                  >
                    <ImagePlus className="h-8 w-8 text-orange-400" />
                    <span className="text-sm font-bold text-white">
                      {cover.status === "uploading" ? "Envoi en cours..." : "Importer une image"}
                    </span>
                    <span className="text-[10px]">Galerie · Appareil photo · Fichiers</span>
                  </button>
                )}
                {cover.status === "uploading" && <ProgressBar pct={cover.progress} />}
                {cover.status === "error" && (
                  <button
                    onClick={() => coverInput.current?.click()}
                    className="mt-2 inline-flex items-center gap-1 text-xs text-red-400"
                  >
                    <RefreshCw className="h-3 w-3" /> Réessayer
                  </button>
                )}
                <input
                  ref={coverInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) pickCover(f);
                    e.target.value = "";
                  }}
                />
              </div>

              {/* Content */}
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-sm font-bold mb-1">Contenu principal *</div>
                <p className="text-[11px] text-slate-400 mb-3">
                  PDF · MP4 · MP3 · ZIP — max 500 Mo
                </p>
                {content.status === "done" ? (
                  <div className="rounded-xl bg-slate-800 p-3 space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="grid place-items-center">
                        {editing.type_fichier === "pdf" ? (
                          <FileText className="h-4 w-4" />
                        ) : editing.type_fichier === "mp4" ? (
                          <Video className="h-4 w-4" />
                        ) : editing.type_fichier === "mp3" ? (
                          <Music className="h-4 w-4" />
                        ) : (
                          <Package className="h-4 w-4" />
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold truncate">{content.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {fmtSize(content.size)} · {(editing.type_fichier ?? "").toUpperCase()}
                        </div>
                      </div>
                      <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                    </div>
                    {editing.type_fichier === "mp4" && editing.url_stockage && (
                      <video src={editing.url_stockage} controls className="w-full rounded-lg" />
                    )}
                    {editing.type_fichier === "mp3" && editing.url_stockage && (
                      <audio src={editing.url_stockage} controls className="w-full" />
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={() => contentInput.current?.click()}
                        className="flex-1 rounded-lg bg-slate-700 py-2 text-xs font-bold"
                      >
                        Remplacer
                      </button>
                      <button
                        onClick={removeContent}
                        className="rounded-lg bg-red-500/15 text-red-400 px-4 py-2 text-xs font-bold"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => contentInput.current?.click()}
                    disabled={content.status === "uploading"}
                    className="w-full rounded-2xl border-2 border-dashed border-slate-700 py-10 flex flex-col items-center gap-2 text-slate-400 active:border-orange-500"
                  >
                    <FileUp className="h-8 w-8 text-orange-400" />
                    <span className="text-sm font-bold text-white">
                      {content.status === "uploading"
                        ? "Upload en cours..."
                        : "Importer le contenu"}
                    </span>
                    <span className="text-[10px]">PDF · MP4 · MP3 · ZIP</span>
                  </button>
                )}
                {content.status === "uploading" && (
                  <div className="mt-2">
                    <div className="text-[11px] text-slate-400 mb-1 truncate">
                      {content.name} · {fmtSize(content.size)}
                    </div>
                    <ProgressBar pct={content.progress} />
                  </div>
                )}
                {content.status === "error" && (
                  <button
                    onClick={() => contentInput.current?.click()}
                    className="mt-2 inline-flex items-center gap-1 text-xs text-red-400"
                  >
                    <RefreshCw className="h-3 w-3" /> Réessayer
                  </button>
                )}
                <input
                  ref={contentInput}
                  type="file"
                  accept=".pdf,.mp4,.mp3,.zip"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) pickContent(f);
                    e.target.value = "";
                  }}
                />
              </div>
              <NextButton onClick={() => setStep(3)} back={() => setStep(1)} />
            </div>
          )}

          {/* STEP 3 — Prix */}
          {step === 3 && (
            <div className="space-y-3">
              <label className="flex items-center gap-3 rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <input
                  type="checkbox"
                  checked={form.gratuite}
                  onChange={(e) => updateForm({ gratuite: e.target.checked })}
                  className="h-5 w-5 accent-orange-500"
                />
                <div>
                  <div className="text-sm font-bold">Formation gratuite</div>
                  <div className="text-[11px] text-slate-400">
                    Le prix sera masqué et affiché « GRATUIT »
                  </div>
                </div>
              </label>
              {!form.gratuite && (
                <>
                  <Field
                    label="Prix normal (FCFA) *"
                    error={form.prix && Number(form.prix) <= 0 ? "Prix invalide" : ""}
                  >
                    <input
                      type="number"
                      min="0"
                      value={form.prix}
                      onChange={(e) => updateForm({ prix: e.target.value })}
                      placeholder="10 000"
                      className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm"
                    />
                  </Field>
                  <Field
                    label="Prix promotionnel (FCFA)"
                    error={
                      form.prix_promo && Number(form.prix_promo) >= Number(form.prix)
                        ? "Le prix promo doit être inférieur au prix normal"
                        : ""
                    }
                  >
                    <input
                      type="number"
                      min="0"
                      value={form.prix_promo}
                      onChange={(e) => updateForm({ prix_promo: e.target.value })}
                      placeholder="5 000"
                      className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm"
                    />
                  </Field>
                  {promoPct > 0 && (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-center text-emerald-400 font-black text-sm">
                      {promoPct} % DE RÉDUCTION
                    </div>
                  )}
                  <Field label="Fin de promotion">
                    <input
                      type="datetime-local"
                      value={form.countdown_end}
                      onChange={(e) => updateForm({ countdown_end: e.target.value })}
                      className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm"
                    />
                  </Field>
                  {form.countdown_end && (
                    <p className="text-[11px] text-slate-400">
                      Promotion active jusqu'au :{" "}
                      {new Date(form.countdown_end).toLocaleString("fr-FR", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  )}
                </>
              )}
              <NextButton onClick={() => setStep(4)} back={() => setStep(2)} />
            </div>
          )}

          {/* STEP 4 — Aperçu */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
                {coverPreview ? (
                  <img src={coverPreview} alt="" className="w-full h-44 object-cover" />
                ) : (
                  <div className="h-44 grid place-items-center bg-slate-800 text-slate-500 text-sm">
                    Pas d'image
                  </div>
                )}
                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold">{form.titre || "Sans titre"}</div>
                      <div className="text-[11px] text-slate-400 uppercase tracking-wider">
                        {form.categorie || "—"} · {NIVEAUX.find((n) => n.v === form.niveau)?.l}
                        {form.duree_estimee ? ` · ${form.duree_estimee}` : ""}
                      </div>
                    </div>
                    <div className="text-right">
                      {form.gratuite ? (
                        <div className="font-black text-emerald-400">GRATUIT</div>
                      ) : promoPct > 0 ? (
                        <>
                          <div className="text-xs text-slate-500 line-through">
                            {Number(form.prix).toLocaleString("fr-FR")} F
                          </div>
                          <div className="font-black text-orange-400">
                            {Number(form.prix_promo).toLocaleString("fr-FR")} F
                          </div>
                        </>
                      ) : (
                        <div className="font-black text-orange-400">
                          {Number(form.prix || 0).toLocaleString("fr-FR")} F
                        </div>
                      )}
                    </div>
                  </div>
                  {form.description_courte && (
                    <p className="text-xs text-slate-300">{form.description_courte}</p>
                  )}
                  {form.description && <p className="text-xs text-slate-400">{form.description}</p>}
                  {editing.type_fichier === "mp4" && editing.url_stockage && (
                    <video src={editing.url_stockage} controls className="w-full rounded-lg" />
                  )}
                  {editing.type_fichier === "mp3" && editing.url_stockage && (
                    <audio src={editing.url_stockage} controls className="w-full" />
                  )}
                  {(editing.type_fichier === "pdf" || editing.type_fichier === "zip") &&
                    editing.content_name && (
                      <div className="rounded-lg bg-slate-800 p-3 text-xs flex items-center gap-2">
                        <span className="grid place-items-center">
                          {editing.type_fichier === "pdf" ? (
                            <FileText className="h-4 w-4" />
                          ) : (
                            <Package className="h-4 w-4" />
                          )}
                        </span>{" "}
                        {editing.content_name} · {fmtSize(editing.content_size)}
                      </div>
                    )}
                </div>
              </div>
              <NextButton
                label="Continuer vers la publication"
                onClick={() => setStep(5)}
                back={() => setStep(3)}
              />
            </div>
          )}

          {/* STEP 5 — Publication */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
                <div className="text-sm font-bold mb-2">Vérification avant publication</div>
                {[
                  { ok: !!form.titre.trim(), l: "Titre" },
                  { ok: !!form.description.trim(), l: "Description" },
                  { ok: !!form.categorie, l: "Catégorie" },
                  { ok: !!form.niveau, l: "Niveau" },
                  { ok: !!editing.cover_path, l: "Image de couverture" },
                  { ok: !!editing.content_path, l: "Fichier principal" },
                  { ok: form.gratuite || Number(form.prix) > 0, l: "Prix" },
                ].map((c) => (
                  <div key={c.l} className="flex items-center gap-2 text-sm">
                    {c.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    )}
                    <span className={c.ok ? "" : "text-amber-300"}>{c.l}</span>
                  </div>
                ))}
                {missing().length > 0 && (
                  <p className="text-xs text-amber-300 pt-1">
                    Il manque encore {missing().length} élément{missing().length > 1 ? "s" : ""}
                  </p>
                )}
              </div>
              <button
                onClick={publish}
                disabled={!!publishing || missing().length > 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-500 py-4 font-black text-sm disabled:opacity-50"
              >
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> {publishing}
                  </>
                ) : (
                  <>
                    <Rocket className="h-4 w-4" /> Publier maintenant
                  </>
                )}
              </button>
              <button
                onClick={() => {
                  setEditing(null);
                  load();
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-800 py-3 text-sm font-bold"
              >
                <Save className="h-4 w-4" /> Enregistrer comme brouillon
              </button>
              <button onClick={() => setStep(4)} className="w-full text-xs text-slate-400">
                ← Modifier
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== LISTE ====================
  return (
    <div className="min-h-screen bg-[#0A0F1E] text-white pb-24">
      <div
        className="px-4 pt-6 pb-8"
        style={{ background: "linear-gradient(135deg,#0A0F1E,#111827)" }}
      >
        <div className="flex items-center gap-3">
          <BackArrow fallback="/dashboard" />
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-black">Espace créateurs</h1>
            <p className="text-xs opacity-70">Publiez et monétisez vos formations</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2 space-y-3">
        <button
          onClick={startNew}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3.5 font-bold text-sm"
        >
          <Plus className="h-4 w-4" /> Publier une formation
        </button>

        <div className="flex gap-2 overflow-x-auto pt-1">
          {(
            [
              ["toutes", "Toutes"],
              ["active", "Publiées"],
              ["draft", "Brouillons"],
              ["archive", "Archivées"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              onClick={() => setFilter(v)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold whitespace-nowrap ${filter === v ? "bg-orange-500 text-white" : "bg-slate-800 text-slate-400"}`}
            >
              {l}
            </button>
          ))}
        </div>

        {rows === null ? (
          <div className="text-center py-10 text-slate-400 text-sm">Chargement…</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            Aucune formation dans cette catégorie.
          </div>
        ) : (
          filtered.map((f) => (
            <div
              key={f.id}
              className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
            >
              <div className="flex">
                {f.cover_url ? (
                  <img src={f.cover_url} alt="" className="w-24 h-24 object-cover" />
                ) : (
                  <div className="w-24 h-24 grid place-items-center bg-slate-800 text-slate-600">
                    <ImagePlus className="h-5 w-5" />
                  </div>
                )}
                <div className="flex-1 p-3 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm truncate">{f.titre}</div>
                    <StatutBadge statut={f.statut} />
                  </div>
                  <div className="text-[10px] text-slate-500">{f.reference}</div>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
                    <span className="text-orange-400 font-black">
                      {f.gratuite ? "GRATUIT" : `${Number(f.prix).toLocaleString("fr-FR")} F`}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" /> {f.vues}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShoppingCart className="h-3 w-3" /> {f.ventes}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex border-t border-slate-800 divide-x divide-slate-800">
                <button
                  onClick={() => openEditor(f)}
                  className="flex-1 py-2.5 text-[11px] font-bold inline-flex items-center justify-center gap-1 text-slate-300"
                >
                  <Pencil className="h-3 w-3" /> Modifier
                </button>
                {f.statut === "active" ? (
                  <button
                    onClick={() => setStatut(f, "suspendu")}
                    className="flex-1 py-2.5 text-[11px] font-bold inline-flex items-center justify-center gap-1 text-amber-400"
                  >
                    <PauseCircle className="h-3 w-3" /> Désactiver
                  </button>
                ) : f.statut !== "archive" ? (
                  <button
                    onClick={() => setStatut(f, "active")}
                    className="flex-1 py-2.5 text-[11px] font-bold inline-flex items-center justify-center gap-1 text-emerald-400"
                  >
                    <PlayCircle className="h-3 w-3" /> Activer
                  </button>
                ) : null}
                {f.statut !== "archive" && (
                  <button
                    onClick={() => setStatut(f, "archive")}
                    className="flex-1 py-2.5 text-[11px] font-bold inline-flex items-center justify-center gap-1 text-red-400"
                  >
                    <Archive className="h-3 w-3" /> Archiver
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function StatutBadge({ statut }: { statut: string }) {
  const map: Record<string, string> = {
    active: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    draft: "bg-slate-500/15 text-slate-400 border-slate-500/30",
    suspendu: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    archive: "bg-red-500/15 text-red-400 border-red-500/30",
  };
  const labels: Record<string, string> = {
    active: "Publiée",
    draft: "Brouillon",
    suspendu: "Désactivée",
    archive: "Archivée",
  };
  return (
    <span
      className={`text-[9px] font-bold uppercase rounded-full border px-2 py-0.5 shrink-0 ${map[statut] ?? map.draft}`}
    >
      {labels[statut] ?? statut}
    </span>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-slate-300 mb-1 block">{label}</span>
      {children}
      {error && <span className="text-[11px] text-red-400 mt-1 block">{error}</span>}
    </label>
  );
}

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="mt-2">
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div className="h-full bg-orange-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="text-[10px] text-slate-400 mt-1">
        {pct < 100 ? `${pct} %` : "Upload terminé"}
      </div>
    </div>
  );
}

function NextButton({
  onClick,
  back,
  label,
}: {
  onClick: () => void;
  back?: () => void;
  label?: string;
}) {
  return (
    <div className="flex gap-2 pt-2">
      {back && (
        <button onClick={back} className="rounded-xl bg-slate-800 px-5 py-3 text-sm font-bold">
          ← Retour
        </button>
      )}
      <button onClick={onClick} className="flex-1 rounded-xl bg-orange-500 py-3 text-sm font-bold">
        {label ?? "Continuer →"}
      </button>
    </div>
  );
}
