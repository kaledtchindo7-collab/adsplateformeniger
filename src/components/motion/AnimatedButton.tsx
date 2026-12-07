import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { forwardRef, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = Omit<HTMLMotionProps<"button">, "children"> & {
  children?: ReactNode;
  /** Ombre colorée sous le bouton (gardée pour compatibilité) */
  glow?: boolean;
  /** Affiche un indicateur et bloque les clics */
  loading?: boolean;
  variant?: "primary" | "secondary" | "outline";
};

const variants = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
  outline: "border border-border bg-transparent text-foreground hover:border-primary/60 hover:bg-accent",
};

/** Bouton avec retour tactile discret, état de chargement et focus clavier visible. */
export const AnimatedButton = forwardRef<HTMLButtonElement, Props>(
  ({ className, glow = true, loading = false, variant = "primary", disabled, children, ...props }, ref) => {
    const reduce = useReducedMotion();
    const inactive = disabled || loading;

    return (
      <motion.button
        ref={ref}
        disabled={inactive}
        aria-busy={loading || undefined}
        whileHover={reduce || inactive ? undefined : { y: -1 }}
        whileTap={reduce || inactive ? undefined : { scale: 0.98 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className={cn(
          "relative inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold",
          "transition-colors duration-200",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:cursor-not-allowed disabled:opacity-60",
          variants[variant],
          glow && variant === "primary" && "shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/25",
          className,
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {children}
      </motion.button>
    );
  },
);
AnimatedButton.displayName = "AnimatedButton";
