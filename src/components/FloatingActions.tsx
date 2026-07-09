import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bot, Download, MessageCircle } from "lucide-react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function FloatingActions() {
  const [installEvt, setInstallEvt] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onBIP = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onBIP);
    window.addEventListener("appinstalled", onInstalled);
    if (window.matchMedia("(display-mode: standalone)").matches) setInstalled(true);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBIP);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function triggerInstall() {
    if (!installEvt) {
      alert("Ajoutez l'application à l'écran d'accueil depuis le menu de votre navigateur.");
      return;
    }
    await installEvt.prompt();
    await installEvt.userChoice;
    setInstallEvt(null);
  }

  return (
    <div className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-3 sm:bottom-6">
      {open && (
        <>
          <a
            href="https://wa.me/22787379715"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-full bg-red-500 pl-3 pr-4 py-2.5 text-white shadow-lg hover:scale-105 transition"
          >
            <MessageCircle className="h-5 w-5" />
            <span className="text-xs font-semibold">Support</span>
          </a>
          {!installed && (
            <button
              onClick={triggerInstall}
              className="flex items-center gap-2 rounded-full bg-blue-600 pl-3 pr-4 py-2.5 text-white shadow-lg hover:scale-105 transition"
            >
              <Download className="h-5 w-5" />
              <span className="text-xs font-semibold">Installer l'app</span>
            </button>
          )}
          <Link
            to="/assistant"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-full bg-orange-500 pl-3 pr-4 py-2.5 text-white shadow-lg hover:scale-105 transition"
          >
            <Bot className="h-5 w-5" />
            <span className="text-xs font-semibold">Assistant IA</span>
          </Link>
        </>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Actions rapides"
        className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-orange-500 to-orange-700 text-white shadow-2xl hover:scale-110 transition"
      >
        <Bot className={`h-6 w-6 transition-transform ${open ? "rotate-45" : ""}`} />
      </button>
    </div>
  );
}
