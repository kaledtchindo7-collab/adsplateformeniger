import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Skeleton haut de gamme avec shimmer, pour cartes photo/vidéo. */
export function MediaSkeleton({
  className,
  aspect = "video",
}: {
  className?: string;
  aspect?: "video" | "square" | "portrait";
}) {
  const aspectClass =
    aspect === "square" ? "aspect-square" : aspect === "portrait" ? "aspect-[3/4]" : "aspect-video";
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800/60 to-slate-900/60",
        aspectClass,
        className,
      )}
    >
      <motion.div
        animate={{ x: ["-100%", "100%"] }}
        transition={{ repeat: Infinity, duration: 1.4, ease: "linear" }}
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"
      />
      <div className="absolute bottom-3 left-3 right-3 space-y-2">
        <div className="h-3 w-2/3 rounded-full bg-white/10" />
        <div className="h-2 w-1/3 rounded-full bg-white/10" />
      </div>
    </div>
  );
}
