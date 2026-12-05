import { useEffect, useState, type ComponentProps } from 'react';
import { Download, Loader2, Check, Share, MoreVertical, PlusSquare, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// Le signal d'installation n'arrive qu'une fois : on le garde en mémoire dès le chargement du fichier
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

type Props = {
  apkUrl?: string;
  size?: ComponentProps<typeof Button>['size'];
  variant?: ComponentProps<typeof Button>['variant'];
};

export function InstallAppButton({ apkUrl, size = 'lg', variant = 'secondary' }: Props) {
  const [event, setEvent] = useState<InstallEvent | null>(deferred);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [env, setEnv] = useState({ ios: false, inApp: false });

  useEffect(() => {
    const ua = navigator.userAgent;
    setEnv({
      ios: /iphone|ipad|ipod/i.test(ua),
      inApp: /FBAN|FBAV|Instagram|TikTok|musical_ly|BytedanceWebview|Line\//i.test(ua),
    });
    setInstalled(
      window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
    const sync = () => setEvent(deferred);
    const onInstalled = () => setInstalled(true);
    listeners.add(sync);
    window.addEventListener('appinstalled', onInstalled);
    sync();
    return () => {
      listeners.delete(sync);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!event) { setGuide(true); return; }
    setBusy(true);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } finally {
      deferred = null;
      setEvent(null);
      setBusy(false);
    }
  }

  return (
    <>
      <Button size={size} variant={variant} disabled={busy || installed} onClick={install}>
        {busy ? <Loader2 className="animate-spin" /> : installed ? <Check /> : <Download />}
        {installed ? 'Application installée' : 'Installer ADS'}
      </Button>

      <Dialog open={guide} onOpenChange={setGuide}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Installer ADS sur votre téléphone</DialogTitle>
            <DialogDescription>Quelques secondes suffisent, sans passer par un magasin d'applications.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            {env.inApp ? (
              <div className="rounded-lg border border-border bg-secondary/50 p-4">
                <p className="flex items-center gap-2 font-semibold"><ExternalLink className="h-4 w-4" />Ouvrez ce lien dans votre navigateur</p>
                <p className="mt-2 text-muted-foreground">
                  Vous êtes dans le navigateur intégré d'une application (WhatsApp, Facebook, Instagram ou TikTok), qui ne permet pas l'installation.
                  Touchez le menu ⋮ ou « ... », puis « Ouvrir dans Chrome » (ou Safari sur iPhone), et recommencez.
                </p>
              </div>
            ) : env.ios ? (
              <ol className="list-decimal space-y-2 pl-5">
                <li>Ouvrez cette page dans <strong>Safari</strong>.</li>
                <li>Touchez le bouton Partager <Share className="inline h-4 w-4" />.</li>
                <li>Choisissez « Sur l'écran d'accueil » <PlusSquare className="inline h-4 w-4" />, puis « Ajouter ».</li>
              </ol>
            ) : (
              <ol className="list-decimal space-y-2 pl-5">
                <li>Ouvrez cette page dans <strong>Chrome</strong>.</li>
                <li>Touchez le menu <MoreVertical className="inline h-4 w-4" /> en haut à droite.</li>
                <li>Choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil ».</li>
              </ol>
            )}

            {apkUrl && !env.ios && (
              <Button variant="outline" className="w-full" asChild>
                <a href={apkUrl} download><Download />Télécharger le fichier APK</a>
              </Button>
            )}

            <p className="text-muted-foreground">Une connexion Internet reste nécessaire pour utiliser ADS.</p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
