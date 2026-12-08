{/* 1. PÔLE COMMERCE */}
<div className="space-y-2">
  <div className="flex items-center gap-2">
    <span className="h-3.5 w-1 rounded-full bg-emerald-500" />
    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Mon Commerce</h3>
  </div>
  <div className="grid grid-cols-3 gap-2.5">
    <Link to="/ma-boutique" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-emerald-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400">
        <Store className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Ma Boutique</span>
    </Link>
    <Link to="/produits" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-emerald-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400">
        <Package className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Mes Produits</span>
    </Link>
    <Link to="/commandes-vendeur" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-emerald-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400">
        <Truck className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Commandes</span>
    </Link>
  </div>
</div>

{/* 2. PÔLE NÉOBANQUE */}
<div className="space-y-2">
  <div className="flex items-center gap-2">
    <span className="h-3.5 w-1 rounded-full bg-orange-500" />
    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Finance & Moyens de paiement</h3>
  </div>
  <div className="grid grid-cols-3 gap-2.5">
    <Link to="/carte" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-orange-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-orange-500/10 text-orange-400">
        <CreditCard className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Carte Virtuelle</span>
    </Link>
    <Link to="/wallet" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-orange-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-orange-500/10 text-orange-400">
        <Wallet className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Portefeuille</span>
    </Link>
    <Link to="/suivi" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-orange-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-orange-500/10 text-orange-400">
        <BarChart3 className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Historique</span>
    </Link>
  </div>
</div>

{/* 3. PÔLE ACADÉMIE & RÉSEAU */}
<div className="space-y-2">
  <div className="flex items-center gap-2">
    <span className="h-3.5 w-1 rounded-full bg-blue-500" />
    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Formations & Réseau</h3>
  </div>
  <div className="grid grid-cols-3 gap-2.5">
    <Link to="/formations" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-blue-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-500/10 text-blue-400">
        <GraduationCap className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Formations</span>
    </Link>
    <Link to="/createurs" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-blue-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-500/10 text-blue-400">
        <Users className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Créateurs</span>
    </Link>
    <Link to="/parrainage" className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center transition hover:border-blue-500/50">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-500/10 text-blue-400">
        <Coins className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium">Parrainage</span>
    </Link>
  </div>
</div>
  tracking-wider text-slate-500">VALIDÉS</div>
          </div>
          <div className="rounded-2xl bg-white p-3 shadow">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-yellow-100 text-yellow-600">
              <Clock className="h-4 w-4" />
            </div>
            <div className="mt-2 font-display text-xl font-black text-slate-900">{data.pending}</div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">EN ATTENTE</div>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 p-3 shadow text-white">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/20">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div className="mt-2 font-display text-xl font-black">{data.validated + data.pending}</div>
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-90">TOTAL</div>
          </div>
        </div>

        {/* Actions rapides (dépôt / retrait / transfert) */}
        <div className="grid grid-cols-3 gap-3">
          <Link to="/depot" className="rounded-2xl bg-gradient-to-br from-orange-500 to-orange-700 text-white px-3 py-3 text-xs font-bold text-center shadow-lg">
            💰 Déposer
          </Link>
          <Link to="/retrait" className="rounded-2xl bg-slate-800 text-white px-3 py-3 text-xs font-bold text-center shadow-lg">
            💸 Retirer
          </Link>
          <Link to="/transfert" className="rounded-2xl bg-slate-800 text-white px-3 py-3 text-xs font-bold text-center shadow-lg">
            🔄 Transférer
          </Link>
        </div>

        {/* MES SERVICES */}
        <div>
          <div className="flex items-center gap-2 mt-2 mb-3">
            <span className="h-4 w-1 rounded-full bg-orange-500" />
            <h2 className="font-display text-sm font-black text-white uppercase tracking-wider">
              Mes services {prenom}
            </h2>
          </div>
          <StaggerGrid className="grid grid-cols-4 gap-3">
            {[
              <Service key="formations" to="/formations" icon={<GraduationCap className="h-5 w-5" />} bg="bg-blue-500" label="Formations" />,
              <Service key="cours" to="/formations" icon={<PlayCircle className="h-5 w-5" />} bg="bg-sky-500" label="Cours en ligne" />,
              <Service key="store" to="/store" icon={<Store className="h-5 w-5" />} bg="bg-orange-500" label="Store" />,
              <Service key="wallet" to="/wallet" icon={<WalletIcon className="h-5 w-5" />} bg="bg-blue-600" label="Wallet" />,
              <Service key="carte" to="/carte" icon={<CreditCard className="h-5 w-5" />} bg="bg-orange-500" label="Ma carte" />,
              <Service key="depot" to="/depot" icon={<ArrowDownCircle className="h-5 w-5" />} bg="bg-emerald-500" label="Dépôt" />,
              <Service key="suivi" to="/suivi" icon={<BarChart3 className="h-5 w-5" />} bg="bg-indigo-700" label="Suivi" />,
              <Service key="livraison" to="/livraison" icon={<Truck className="h-5 w-5" />} bg="bg-emerald-600" label="Livraison" />,
              <Service key="services" to="/services" icon={<Wrench className="h-5 w-5" />} bg="bg-orange-600" label="Services" />,
              <Service key="monet" to="/monetisation" icon={<Coins className="h-5 w-5" />} bg="bg-yellow-500" label="Monétisation" />,
              <Service key="createurs" to="/createurs" icon={<Users className="h-5 w-5" />} bg="bg-purple-600" label="Créateurs" />,
              <Service key="connect" to="/connect" icon={<LinkIcon className="h-5 w-5" />} bg="bg-emerald-500" label="Connect" />,
              <Service key="email" to="/email" icon={<Mail className="h-5 w-5" />} bg="bg-red-500" label="Email" />,
            ]}
          </StaggerGrid>
        </div>

        {/* Stats rapides */}
        <div>
          <div className="flex items-center gap-2 mt-2 mb-3">
            <span className="h-4 w-1 rounded-full bg-emerald-500" />
            <h2 className="font-display text-sm font-black text-white uppercase tracking-wider">
              Statistiques rapides
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <MiniStat label="VENTES" value={data.total_sales} tint="orange" />
            <MiniStat label="FILLEULS" value={data.active_referrals} tint="blue" />
            <MiniStat label="NIVEAU" value={data.level} tint="purple" small />
          </div>
        </div>

        <div className="text-center text-[11px] text-slate-500 pt-2">
          <span className="font-mono">{memberId}</span> · Total gagné{" "}
          <span className="font-bold text-emerald-400">{hide(fmt(data.total_earned))}</span>
        </div>
      </div>

      {/* BOTTOM NAV */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-slate-900/95 backdrop-blur border-t border-slate-800">
        <div className="grid grid-cols-5 max-w-md mx-auto">
          <NavItem to="/dashboard" icon={<Home className="h-5 w-5" />} label="Accueil" active />
          <NavItem to="/formations" icon={<GraduationCap className="h-5 w-5" />} label="Formations" />
          <NavItem to="/store" icon={<Store className="h-5 w-5" />} label="Store" />
          <NavItem to="/carte" icon={<CreditCard className="h-5 w-5" />} label="Carte" />
          <NavItem to="/parrainage" icon={<User className="h-5 w-5" />} label="Profil" />
        </div>
      </nav>

      {/* Popup QR */}
      {showQr && refLink && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setShowQr(false)}>
          <div className="relative bg-white rounded-2xl p-6 max-w-xs w-full text-center" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setShowQr(false)} className="absolute top-2 right-2 text-gray-500 hover:text-black">
              <X className="h-5 w-5" />
            </button>
            <QRCodeSVG value={refLink} size={240} level="H" />
            <div className="mt-3 font-mono text-lg font-bold text-gray-900">{data.referral_code}</div>
            <div className="mt-1 text-xs text-gray-600 break-all">{refLink}</div>
            <div className="mt-4 flex gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Rejoins-moi sur ADS avec mon code ${data.referral_code} 👉 ${refLink}`)}`}
                target="_blank" rel="noreferrer"
                className="flex-1 rounded-lg bg-emerald-600 text-white text-xs font-bold py-2"
              >Partager WhatsApp</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Service({ to, icon, label, bg }: { to: string; icon: React.ReactNode; label: string; bg: string }) {
  return (
    <Link to={to} className="flex flex-col items-center gap-1.5 group">
      <div className={`grid h-14 w-14 place-items-center rounded-2xl ${bg} text-white shadow-lg group-active:scale-95 transition`}>
        {icon}
      </div>
      <div className="text-[10px] font-semibold text-center text-slate-300 leading-tight">{label}</div>
    </Link>
  );
}

function MiniStat({ label, value, tint, small }: { label: string; value: string | number; tint: "orange" | "blue" | "purple"; small?: boolean }) {
  const map = {
    orange: "bg-orange-500/10 text-orange-400 border-orange-500/30",
    blue: "bg-blue-500/10 text-blue-400 border-blue-500/30",
    purple: "bg-purple-500/10 text-purple-400 border-purple-500/30",
  };
  return (
    <div className={`rounded-2xl border p-3 ${map[tint]}`}>
      <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">{label}</div>
      <div className={`mt-1 font-display font-black text-white ${small ? "text-sm" : "text-xl"}`}>{value}</div>
    </div>
  );
}

function NavItem({ to, icon, label, active }: { to: string; icon: React.ReactNode; label: string; active?: boolean }) {
  return (
    <Link
      to={to}
      className={`flex flex-col items-center gap-0.5 py-2.5 ${active ? "text-orange-500" : "text-slate-400 hover:text-white"}`}
    >
      {icon}
      <span className="text-[10px] font-semibold">{label}</span>
    </Link>
  );
}
