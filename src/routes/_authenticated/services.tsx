import { createFileRoute, Link } from "@tanstack/react-router";
import { Wrench, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/services")({
  component: ServicesPage,
});

const items = [
  { to: "/assistant", label: "Assistant IA", desc: "Aide 24/7 sur toutes vos questions", icon: "🤖" },
  { to: "/formations", label: "Formations", desc: "Catalogue en ligne", icon: "🎓" },
  { to: "/store", label: "ADS Store", desc: "Produits digitaux", icon: "🛍️" },
  { to: "/connect", label: "Ads Connect", desc: "Communauté & annonces", icon: "🌐" },
  { to: "/createurs", label: "Espace créateurs", desc: "Publier & monétiser", icon: "🎬" },
  { to: "/livraison", label: "Livraison", desc: "Commandes & support", icon: "🚚" },
];

function ServicesPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white pb-24">
      <div className="px-4 pt-6 pb-8" style={{ background: "linear-gradient(135deg,#1E1B4B,#4C1D95)" }}>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-orange-500"><Wrench className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-xl font-black">Services ADS</h1>
            <p className="text-xs opacity-70">Tous les outils au même endroit</p>
          </div>
        </div>
      </div>

      <div className="px-4 -mt-2 grid gap-3">
        {items.map((i) => (
          <Link key={i.to} to={i.to} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex items-center gap-3 hover:border-orange-500/50 transition">
            <div className="text-2xl">{i.icon}</div>
            <div className="flex-1">
              <div className="font-bold text-sm">{i.label}</div>
              <div className="text-[11px] text-slate-400">{i.desc}</div>
            </div>
            <Sparkles className="h-4 w-4 text-orange-400" />
          </Link>
        ))}
      </div>
    </div>
  );
}
