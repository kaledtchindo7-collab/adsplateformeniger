import { useEffect, useState } from 'react';
import { Download, Loader2, Check, Share } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export function InstallAppButton() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia('(display-mode: standalone)').matches);
    const available = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const done = () => { setInstalled(true); setEvent(null); };
    window.addEventListener('beforeinstallprompt', available);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', available); window.removeEventListener('appinstalled', done); };
  }, []);
  async function install() {
    if (!event) { setGuide(true); return; }
    setBusy(true);
    try { await event.prompt(); await event.userChoice; setEvent(null); } finally { setBusy(false); }
  }
  return <><Button size="lg" variant="secondary" disabled={busy || installed} onClick={install}>{busy ? <Loader2 className="animate-spin" /> : installed ? <Check /> : <Download />}{installed ? 'Application installée' : 'Installer ADS'}</Button><Dialog open={guide} onOpenChange={setGuide}><DialogContent><DialogHeader><DialogTitle>Installer ADS sur votre téléphone</DialogTitle><DialogDescription>Ouvrez ADS dans votre navigateur habituel.</DialogDescription></DialogHeader><div className="space-y-4 text-sm"><p><strong>Android :</strong> ouvrez le menu du navigateur, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p><p><strong>iPhone :</strong> ouvrez Safari, touchez <Share className="inline h-4 w-4" /> Partager, puis « Sur l’écran d’accueil ».</p><p className="text-muted-foreground">Une connexion Internet reste nécessaire. Il ne s’agit pas d’un fichier APK.</p></div></DialogContent></Dialog></>;
}
