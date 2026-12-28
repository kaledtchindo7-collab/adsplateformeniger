import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

// Écran historique « en attente de validation » : tout le parcours
// d'activation (paiement 2 000 FCFA, statuts, refus) vit maintenant sur
// /activer. Cette route redirige pour ne casser aucun ancien lien
// (notifications, e-mails, favoris).
export const Route = createFileRoute("/_authenticated/en-attente")({
  component: WaitingRedirect,
});

function WaitingRedirect() {
  const { loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading) navigate({ to: "/activer", replace: true });
  }, [loading, navigate]);

  return (
    <div className="grid min-h-screen place-items-center bg-background">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
    </div>
  );
}
