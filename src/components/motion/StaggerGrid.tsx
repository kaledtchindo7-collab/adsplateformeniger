import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Grille avec apparition en cascade (staggered fade-in) + effet 3D au survol. */
export function StaggerGrid({
  children,
  className,
  itemClassName,
}: {
  children: ReactNode[];
  className?: string;
  itemClassName?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
      }}
      className={className}
    >
      {children.map((child, i) => (
        <motion.div
          key={i}
          variants={{
            hidden: { opacity: 0, y: 18, scale: 0.96 },
            show: {
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.3, ease: "easeOut" },
            },
          }}
          whileHover={{ y: -6, rotateX: 4, rotateY: -4, scale: 1.02 }}
          style={{ transformPerspective: 800 }}
          className={cn("will-change-transform", itemClassName)}
        >
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
}
