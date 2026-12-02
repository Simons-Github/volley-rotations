import { animate, motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { forwardRef, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export type CourtView = "top" | "arena";

/** Camera pose of the arena view, in degrees. */
const ARENA_TILT = 54;
const ARENA_SPIN = -12;
/** Extra orbit at the peak of a side-out. */
const SWING_SPIN = 24;

interface CourtProps {
  children: ReactNode;
  view?: CourtView;
  /** jump to the first view instead of flying there */
  skipIntro?: boolean;
  /** each new value restarts the flight from the arena into the current view */
  flyInKey?: number;
  /** each new value plays a side-out: camera orbit and a ball over the net */
  rally?: number;
  /** let a mouse nudge the arena camera */
  parallax?: boolean;
  /** large number shown in the corner of the arena view */
  badge?: number;
  /** true once the camera rests in the exact top view */
  onFlatChange?: (flat: boolean) => void;
  /** controls laid over the scene */
  overlay?: ReactNode;
  className?: string;
}

/**
 * Your own half of a hall floor, seen from above or from a camera behind the end
 * line. Net at the TOP. Children are positioned with normalized coordinates
 * (percent of the court box), so players with x < 0 or x > 1 stand in the run-out
 * zone beside the sidelines. The ref points at that court box.
 */
export const Court = forwardRef<HTMLDivElement, CourtProps>(function Court(
  {
    children,
    view = "top",
    skipIntro,
    flyInKey,
    rally = 0,
    parallax,
    badge,
    onFlatChange,
    overlay,
    className,
  },
  ref,
) {
  const { t } = useTranslation();
  const { calmMotion, ready } = useSettings();
  const [flat, setFlat] = useState(true);
  const [ballFlying, setBallFlying] = useState(false);

  const depth = useMotionValue(0);
  const swing = useMotionValue(0);
  const ball = useMotionValue(0);
  const pointerX = useSpring(0, { stiffness: 60, damping: 18 });
  const pointerY = useSpring(0, { stiffness: 60, damping: 18 });

  const tilt = useTransform(() => depth.get() * (ARENA_TILT - pointerY.get() * 9));
  const spin = useTransform(
    () => depth.get() * (ARENA_SPIN + pointerX.get() * 14) + swing.get() * SWING_SPIN,
  );

  const ballLeft = useTransform(ball, (k) => `${85 - 70 * k}%`);
  const ballTop = useTransform(ball, (k) => `${105 - 130 * k}%`);
  const ballHeight = useTransform(ball, (k) => `${3 + 28 * Math.sin(Math.PI * k)}cqw`);

  const first = useRef(true);
  const lastFlyIn = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!ready) return;
    const target = view === "arena" ? 1 : 0;
    const jump = calmMotion || (first.current && skipIntro);
    first.current = false;
    if (!jump && flyInKey !== lastFlyIn.current) depth.set(1);
    lastFlyIn.current = flyInKey;

    if (jump || depth.get() === target) {
      depth.set(target);
      setFlat(target === 0);
      return;
    }
    setFlat(false);
    const flight = animate(depth, target, {
      duration: target === 1 ? 1.6 : 1.1,
      ease: [0.65, 0, 0.2, 1],
      onComplete: () => setFlat(target === 0),
    });
    return () => flight.stop();
    // skipIntro only matters for the first run
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, flyInKey, calmMotion, ready, depth]);

  useEffect(() => {
    onFlatChange?.(flat);
  }, [flat, onFlatChange]);

  const lastRally = useRef(rally);
  useEffect(() => {
    if (rally === lastRally.current) return;
    lastRally.current = rally;
    if (calmMotion || view !== "arena") return;
    setBallFlying(true);
    const flight = animate(0, 1, {
      duration: 1.2,
      ease: "linear",
      onUpdate: (k) => {
        ball.set(k);
        swing.set(Math.sin(Math.PI * k) ** 2);
      },
      onComplete: () => setBallFlying(false),
    });
    return () => {
      flight.stop();
      swing.set(0);
      setBallFlying(false);
    };
  }, [rally, calmMotion, view, ball, swing]);

  const follow = parallax && !calmMotion && view === "arena";

  useEffect(() => {
    if (follow) return;
    pointerX.set(0);
    pointerY.set(0);
  }, [follow, pointerX, pointerY]);

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!follow || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-3xl bg-hall shadow-[var(--shadow-board)] [container-type:inline-size]",
        className,
      )}
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        pointerX.set(0);
        pointerY.set(0);
      }}
    >
      <div className="arena-camera px-[14%] py-[10%]">
        <motion.div
          ref={ref}
          role="group"
          aria-label={t("court.label")}
          data-flat={flat}
          className="arena-plane relative aspect-square w-full"
          style={
            {
              "--depth": depth,
              "--swing": swing,
              "--tilt-n": tilt,
              "--spin-n": spin,
            } as Record<string, typeof depth>
          }
        >
          {/* run-out zone and court paint, stacked just below the players */}
          <div
            className="pointer-events-none absolute -inset-[20%] bg-free [transform:translateZ(-2px)]"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -inset-[3px] border-[3px] border-court-line bg-court [transform:translateZ(-1px)]"
            aria-hidden
          />
          {/* attack line, 3 m from the net */}
          <div
            className="pointer-events-none absolute left-0 top-1/3 h-[3px] w-full bg-court-line"
            aria-hidden
          />
          {/* net: tape seen from above, mesh standing up in the arena */}
          <div
            className="pointer-events-none absolute -left-[5%] -top-[7px] h-[10px] w-[110%] border-t-[3px] border-court-line bg-ink"
            aria-hidden
          />
          <motion.div
            className="arena-only pointer-events-none absolute -left-[5%] bottom-full h-[22%] w-[110%] origin-bottom border-x-[5px] border-t-[8px] border-x-ink border-t-court-line [transform:rotateX(-90deg)]"
            style={{
              opacity: depth,
              backgroundImage:
                "repeating-linear-gradient(90deg, transparent 0 11px, color-mix(in oklab, var(--court-line) 55%, transparent) 11px 12px), repeating-linear-gradient(0deg, transparent 0 11px, color-mix(in oklab, var(--court-line) 55%, transparent) 11px 12px)",
            }}
            aria-hidden
          />

          {children}

          {ballFlying && (
            <motion.div
              className="arena-3d pointer-events-none absolute z-30"
              style={{ left: ballLeft, top: ballTop, z: ballHeight }}
              aria-hidden
            >
              <div className="arena-stand">
                <div className="absolute h-[5cqw] w-[5cqw] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-ink bg-primary" />
              </div>
            </motion.div>
          )}
        </motion.div>
      </div>

      {badge !== undefined && (
        <motion.div
          className="heading-impact pointer-events-none absolute right-[4%] top-0 text-[20cqw] text-primary [perspective:400px]"
          style={{ opacity: depth }}
          aria-hidden
        >
          <motion.span
            key={badge}
            className="inline-block"
            initial={calmMotion || !ready ? false : { rotateX: -90, y: "-20%" }}
            animate={{ rotateX: 0, y: 0 }}
            transition={{ type: "spring", stiffness: 180, damping: 14 }}
          >
            {badge}
          </motion.span>
        </motion.div>
      )}
      {overlay}
    </div>
  );
});
