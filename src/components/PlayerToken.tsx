import { animate as tween, motion, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import type { Coord, Position, Role } from "@/domain/types";

export const ROLE_COLOR: Record<Role, string> = {
  S: "bg-role-s text-ink",
  OPP: "bg-role-opp text-ink",
  OH1: "bg-role-oh text-ink",
  OH2: "bg-role-oh2 text-ink",
  MB1: "bg-role-mb text-ink",
  MB2: "bg-role-mb2 text-ink",
  L: "bg-role-l text-court-line",
};

export const ROLE_NUMBER: Record<Role, number> = {
  S: 1,
  OH2: 2,
  MB1: 3,
  OPP: 4,
  OH1: 5,
  MB2: 6,
  L: 9,
};

interface PlayerTokenProps {
  role: Role;
  pos: Position;
  coord: Coord;
  highlighted?: boolean;
  violating?: boolean;
  /** Neighbour who currently sets a line this player has crossed. */
  blocking?: boolean;
  frontRow?: boolean;
  ghost?: boolean;
  /** Libero and outsides: marked as the three serve-receive passers. */
  passer?: boolean;
  dragging?: boolean;
  animate?: boolean;
  /** travel to a new spot on a curve that bulges away from the centre, with a jump */
  arc?: boolean;
  className?: string;
  /** set when the token itself is interactive (drag & drop / keyboard select) */
  interactive?: boolean;
  dragRef?: (node: HTMLElement | null) => void;
  dragProps?: Record<string, unknown>;
  /** live drag offset in px, applied on top of the normalized position */
  dragOffset?: { x: number; y: number } | null;
  onSelect?: () => void;
}

export function PlayerToken({
  role,
  pos,
  coord,
  highlighted,
  violating,
  blocking,
  frontRow,
  ghost,
  passer,
  dragging,
  animate = true,
  arc,
  className,
  interactive,
  dragRef,
  dragProps,
  dragOffset,
  onSelect,
}: PlayerTokenProps) {
  const { t } = useTranslation();
  const { calmMotion } = useSettings();

  const { x, y, lift } = useTravel(coord, { animate, arc, calm: calmMotion });
  const left = useTransform(x, (v) => `${v * 100}%`);
  const top = useTransform(y, (v) => `${v * 100}%`);

  const label = passer
    ? `${t("court.token", { role: t(`roles.${role}`), pos })} (${t("court.passer")})`
    : t("court.token", { role: t(`roles.${role}`), pos });

  return (
    <motion.div
      className={cn(
        "arena-3d absolute z-20",
        interactive ? "pointer-events-auto" : "pointer-events-none",
        className,
      )}
      style={{ left, top }}
    >
      {/* contact shadow, only visible from the arena camera */}
      <div
        className="arena-only absolute h-[7cqw] w-[7cqw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--shadow-floor)] [transform:translateZ(0.5px)]"
        aria-hidden
      />
      <div className="arena-stand">
        <motion.div
          className="arena-3d"
          initial={false}
          animate={{ scale: highlighted && !calmMotion ? 1.14 : 1 }}
          style={{ y: lift }}
        >
          <div
            className="arena-only absolute left-[-0.9cqw] top-[calc(var(--disc)/2-3px)] h-[calc(var(--leg)+3px)] w-[1.8cqw] rounded-b-md bg-ink"
            aria-hidden
          />
          <div
            ref={dragRef}
            {...dragProps}
            {...(interactive
              ? {
                  role: "button",
                  tabIndex: 0,
                  "aria-pressed": !!highlighted,
                  onClick: onSelect,
                  // a div gets no click from the keyboard; stop here so the court's
                  // own Enter handler does not deselect right away
                  onKeyDown: (e: KeyboardEvent) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (!e.repeat) onSelect?.();
                  },
                }
              : {})}
            aria-label={label}
            style={
              dragOffset
                ? { transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)` }
                : undefined
            }
            className={cn(
              "absolute flex h-[var(--disc)] w-[var(--disc)] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-[3px] border-ink font-display font-black italic shadow-[var(--shadow-disc)]",
              ROLE_COLOR[role],
              interactive && "cursor-grab touch-none",
              ghost && "opacity-55",
              highlighted && "ring-4 ring-primary ring-offset-2 ring-offset-ink",
              violating && "ring-[5px] ring-destructive ring-offset-[3px] ring-offset-court-line",
              blocking && "ring-4 ring-destructive",
              dragging && "scale-110 cursor-grabbing",
              frontRow ? "border-solid" : "border-dashed",
            )}
          >
            <span className="text-[clamp(1.35rem,4.6cqw,1.8rem)] leading-none">
              {ROLE_NUMBER[role]}
            </span>
            <span className="font-sans text-[clamp(0.55rem,1.6cqw,0.65rem)] font-bold not-italic leading-none">
              {role}
            </span>
            {passer && <span className="mt-0.5 h-0.5 w-3 rounded-full bg-current" aria-hidden />}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

/**
 * Normalized position of a token. Coordinates stay the source of truth; this only
 * decides how the token gets from the old spot to the new one.
 */
function useTravel(
  coord: Coord,
  { animate, arc, calm }: { animate: boolean; arc?: boolean | undefined; calm: boolean },
) {
  const x = useMotionValue(coord.x);
  const y = useMotionValue(coord.y);
  const lift = useMotionValue(0);
  const target = useRef(coord);
  target.current = coord;

  useEffect(() => {
    const to = target.current;
    const from = { x: x.get(), y: y.get() };
    if (from.x === to.x && from.y === to.y) return;
    if (!animate || calm) {
      x.set(to.x);
      y.set(to.y);
      return;
    }
    if (!arc) {
      const spring = { type: "spring" as const, stiffness: 160, damping: 13, mass: 0.7 };
      const moves = [tween(x, to.x, spring), tween(y, to.y, spring)];
      return () => moves.forEach((m) => m.stop());
    }
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const bend = { x: mid.x + (mid.x - 0.5) * 0.45, y: mid.y + (mid.y - 0.5) * 0.45 };
    // never bulge past the front of the two spots, or players would cut through the net
    bend.y = Math.max(bend.y, Math.min(from.y, to.y));
    const at = (k: number, axis: "x" | "y") =>
      (1 - k) ** 2 * from[axis] + 2 * (1 - k) * k * bend[axis] + k ** 2 * to[axis];
    const move = tween(0, 1, {
      duration: 1.1,
      ease: [0.65, 0, 0.35, 1],
      onUpdate: (k) => {
        x.set(at(k, "x"));
        y.set(at(k, "y"));
        lift.set(-46 * Math.sin(Math.PI * k));
      },
    });
    return () => {
      move.stop();
      lift.set(0);
    };
  }, [coord.x, coord.y, animate, arc, calm, x, y, lift]);

  return { x, y, lift };
}
