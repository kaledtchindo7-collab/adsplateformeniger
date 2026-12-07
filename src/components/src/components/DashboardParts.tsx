import { GraduationCap, PlayCircle, Store, Wallet, CreditCard, ArrowDownToLine, BarChart3, Truck, Wrench, Coins, Users, Link2, Mail } from "lucide-react";
import { QuickActions, StatsRow, ServiceGrid } from "@/components/DashboardParts";

const groups = [
  { title: "Apprendre", items: [
    { label: "Formations", to: "/formations", icon: GraduationCap },
    { label: "Cours en ligne", to: "/cours", icon: PlayCircle },
  ]},
  { title: "Vendre", items: [
    { label: "Store", to: "/store", icon: Store },
    { label: "Livraison", to: "/livraison", icon: Truck },
    { label: "Suivi", to: "/suivi", icon: BarChart3 },
    { label: "Services", to: "/services", icon: Wrench },
  ]},
  { title: "Argent", items: [
    { label: "Wallet", to: "/wallet", icon: Wallet },
    { label: "Ma carte", to: "/carte", icon: CreditCard },
    { label: "Dépôt", to: "/depot", icon: ArrowDownToLine },
    { label: "Monétisation", to: "/monetisation", icon: Coins },
  ]},
  { title: "Réseau", items: [
    { label: "Créateurs", to: "/createurs", icon: Users },
    { label: "Connect", to: "/connect", icon: Link2 },
    { label: "Email", to: "/email", icon: Mail },
  ]},
];

<QuickActions depositTo="/depot" withdrawTo="/retrait" transferTo="/transfert" />
<StatsRow items={[{ label: "Validés", value: 1 }, { label: "En attente", value: 1 }, { label: "Total", value: 2 }]} />
<ServiceGrid groups={groups} />
