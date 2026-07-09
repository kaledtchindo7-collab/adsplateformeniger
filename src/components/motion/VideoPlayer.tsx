import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play, Volume2, VolumeX, Maximize2, Gauge } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { MediaSkeleton } from "./MediaSkeleton";

type Props = {
  src?: string | null;
  poster?: string;
  className?: string;
  title?: string;
};

/** Lecteur MP4 fluide avec contrôles en fondu. */
export function VideoPlayer({ src, poster, className, title }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const [progress, setProgress] = useState(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed]);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play();
    else v.pause();
  }

  function scheduleHide() {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setShowControls(true);
    hideTimer.current = setTimeout(() => setShowControls(false), 2200);
  }

  if (!src) {
    return <MediaSkeleton className={className} />;
  }

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl bg-black shadow-2xl",
        className,
      )}
      onMouseMove={scheduleHide}
      onMouseLeave={() => setShowControls(false)}
    >
      {!ready && <MediaSkeleton className="absolute inset-0 rounded-none" />}
      <video
        ref={ref}
        src={src}
        poster={poster}
        className="h-full w-full"
        onLoadedData={() => setReady(true)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setProgress(el.duration ? (el.currentTime / el.duration) * 100 : 0);
        }}
        onClick={toggle}
        playsInline
      />

      {title && (
        <AnimatePresence>
          {showControls && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent p-3 text-sm font-semibold text-white"
            >
              {title}
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <AnimatePresence>
        {(showControls || !playing) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-black/70 to-transparent p-3"
          >
            <button
              onClick={toggle}
              className="rounded-full bg-white/15 p-2 text-white backdrop-blur transition hover:bg-white/25"
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
              <motion.div
                className="h-full bg-primary"
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.2, ease: "linear" }}
              />
            </div>
            <button
              onClick={() => {
                const v = ref.current;
                if (v) v.muted = !v.muted;
                setMuted((m) => !m);
              }}
              className="rounded-full bg-white/15 p-2 text-white backdrop-blur transition hover:bg-white/25"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
              className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/25"
            >
              <Gauge size={14} /> {speed}x
            </button>
            <button
              onClick={() => ref.current?.requestFullscreen?.()}
              className="rounded-full bg-white/15 p-2 text-white backdrop-blur transition hover:bg-white/25"
            >
              <Maximize2 size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!playing && ready && (
          <motion.button
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.25 }}
            onClick={toggle}
            className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-2xl"
          >
            <Play size={28} className="ml-1" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
