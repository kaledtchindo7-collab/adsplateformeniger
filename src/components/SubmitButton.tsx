import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComponentProps } from "react";

/**
 * Bouton d'action financière / validation : spinner animé pendant le traitement
 * et désactivation systématique contre le double-clic.
 */
export function SubmitButton({
  busy = false,
  children,
  ...props
}: ComponentProps<typeof Button> & { busy?: boolean }) {
  return (
    <Button type="submit" aria-busy={busy} disabled={busy || props.disabled} {...props}>
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </Button>
  );
}
