import { motion, type HTMLMotionProps } from "framer-motion";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Props = HTMLMotionProps<"button"> & {
  glow?: boolean;
};

/** Bouton avec micro-interaction (zoom + lueur interne + gradient fluide). */
export const AnimatedButton = forwardRef<HTMLButtonElement, Props>(
  ({ className, glow = true, children, ...props }, ref) => {
    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        transition={{ type: "spring", stiffness: 400, damping: 22 }}
        className={cn(
          "relative overflow-hidden rounded-2xl px-5 py-3 font-semibold text-white",
          "bg-gradient-to-r from-primary via-fuchsia-600 to-primary bg-[length:200%_100%]",
          "shadow-lg shadow-primary/30 transition-[background-position] duration-500 hover:bg-[position:100%_0]",
          glow &&
            "before:pointer-events-none before:absolute before:inset-0 before:rounded-2xl before:bg-white/0 before:transition-colors before:duration-300 hover:before:bg-white/10",
          className,
        )}
        {...props}
      >
        {children}
      </motion.button>
    );
  },
);
AnimatedButton.displayName = "AnimatedButton";
