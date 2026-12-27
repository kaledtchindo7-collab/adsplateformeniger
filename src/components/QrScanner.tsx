import { useEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Camera, X, ClipboardCheck, ScanLine } from "lucide-react";

/**
 * Scanner QR minimal (API BarcodeDetector, Android Chrome / Chrome desktop).
 * Repli : saisie manuelle du code. Aucune dépendance lourde, aucune image envoyée au serveur.
 */
export function QrScanner({ onClose, onResult }: { onClose: () => void; onResult?: (value: string) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manual, setManual] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let cancelled = false;

    async function start() {
      const AnyWindow = window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
        };
      };
      if (!AnyWindow.BarcodeDetector) {
        setError("Scanner non disponible sur cet appareil. Utilisez la saisie manuelle ci-dessous.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
        if (cancelled || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new AnyWindow.BarcodeDetector({ formats: ["qr_code"] });
        const loop = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              setResult(codes[0].rawValue);
              return;
            }
          } catch {
            // image non prête : on retente à la frame suivante
          }
          raf = requestAnimationFrame(() => void loop());
        };
        void loop();
      } catch {
        setError("Accès caméra refusé. Utilisez la saisie manuelle ci-dessous.");
      }
    }
    void start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function openValue(value: string) {
    const v = value.trim();
    if (!v) return;
    if (onResult) {
      onResult(v);
      onClose();
      return;
    }
    try {
      const url = new URL(v);
      if (url.origin === window.location.origin) {
        router.history.push(url.pathname + url.search + url.hash);
        onClose();
        return;
      }
      window.open(url.toString(), "_blank", "noopener,noreferrer");
      onClose();
      return;
    } catch {
      // pas une URL : on affiche simplement le contenu
    }
    setResult(v);
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-label="Scanner un QR Code"
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-foreground">
          <ScanLine className="h-5 w-5 text-primary" /> Scanner un QR Code
        </h2>

        {!result && (
          <div className="mt-3 overflow-hidden rounded-xl border border-border bg-background">
            <video ref={videoRef} muted playsInline className="aspect-square w-full object-cover" />
          </div>
        )}

        {error && <p className="mt-2 text-xs text-muted-foreground">{error}</p>}

        {result ? (
          <div className="mt-4 space-y-3">
            <div className="break-all rounded-lg border border-border bg-background p-3 text-sm text-foreground">
              {result}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openValue(result)}
                className="rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
              >
                Ouvrir
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(result);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-input py-2.5 text-sm font-semibold text-foreground hover:bg-accent"
              >
                <ClipboardCheck className="h-4 w-4" /> Copier
              </button>
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="w-full text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              Scanner un autre code
            </button>
          </div>
        ) : (
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              openValue(manual);
            }}
          >
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Ou collez un code / lien"
              className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg bg-secondary px-3 py-2 text-sm font-semibold text-secondary-foreground hover:bg-secondary/80"
            >
              Valider
            </button>
          </form>
        )}

        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Camera className="h-3.5 w-3.5" /> La caméra s'utilise uniquement sur votre téléphone, aucune image n'est envoyée.
        </p>
      </div>
    </div>
  );
}
