import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { AppShell } from "@/components/AppShell";
import { Court, type CourtView } from "@/components/Court";
import { PlayerToken, ROLE_COLOR } from "@/components/PlayerToken";
import { RotationControls } from "@/components/RotationControls";
import {
  BASE_SLOTS,
  FRONT_ROW,
  frontRowAttackers,
  isFrontRow,
  lineupForRotation,
  rotate,
  getRotationNumber,
  rotationNumber,
  setterPositionForRotation,
} from "@/domain/rotation";
import { POSITIONS, type Position } from "@/domain/types";
import { hasOnboarded, ONBOARDED_EVENT } from "@/lib/storage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "5-1 Rotation Rally — Learn the volleyball rotation" },
      {
        name: "description",
        content:
          "Explore all six rotations of the volleyball 5-1 system: role colours, front and back row, and what a side-out does.",
      },
      { property: "og:title", content: "5-1 Rotation Rally — Learn the volleyball rotation" },
      {
        property: "og:description",
        content: "Visual, mobile-first drills for beginners learning the volleyball 5-1 rotation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LearnPage,
});

/** The camera flight into the arena plays once per visit, not on every tab change. */
let introPlayed = false;

function LearnPage() {
  const { t } = useTranslation();
  const [rotation, setRotation] = useState<Position>(1);
  const [rally, setRally] = useState(0);
  const [view, setView] = useState<CourtView>("arena");
  const [introduced, setIntroduced] = useState(false);
  const [skipIntro] = useState(() => introPlayed);

  const lineup = lineupForRotation(rotation);
  const attackers = frontRowAttackers(lineup);

  // Hold the top view while the intro dialog is open, so the flight is not hidden.
  useEffect(() => {
    const start = () => {
      introPlayed = true;
      setIntroduced(true);
    };
    if (hasOnboarded()) {
      start();
      return;
    }
    window.addEventListener(ONBOARDED_EVENT, start);
    return () => window.removeEventListener(ONBOARDED_EVENT, start);
  }, []);

  const sideOut = () => {
    setRally((n) => n + 1);
    setRotation(getRotationNumber(rotate(lineup)));
  };

  return (
    <AppShell>
      <h2 className="heading-impact mb-4 text-4xl text-foreground sm:text-5xl">
        {t("learn.heading")}
      </h2>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Court
          view={introduced ? view : "top"}
          skipIntro={skipIntro}
          rally={rally}
          parallax
          badge={rotationNumber(rotation)}
          className="self-start"
          overlay={
            <button
              type="button"
              onClick={() => setView((v) => (v === "arena" ? "top" : "arena"))}
              className="tap-target absolute bottom-3 right-3 rounded-full border border-border bg-ink px-4 text-sm font-bold text-foreground hover:bg-secondary"
            >
              {t(view === "arena" ? "court.viewTop" : "court.viewArena")}
            </button>
          }
        >
          {POSITIONS.map((p) => (
            <span
              key={`slot-${p}`}
              className="heading-impact pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[clamp(2rem,9cqw,3.6rem)] text-court-line/45"
              style={{ left: `${BASE_SLOTS[p].x * 100}%`, top: `${BASE_SLOTS[p].y * 100}%` }}
            >
              {p}
            </span>
          ))}
          {POSITIONS.map((p) => (
            <PlayerToken
              key={lineup[p]}
              pos={p}
              role={lineup[p]}
              coord={BASE_SLOTS[p]}
              frontRow={isFrontRow(p)}
              highlighted={lineup[p] === "S"}
              arc
            />
          ))}
        </Court>

        <div className="flex flex-col gap-4">
          <RotationControls
            rotation={rotationNumber(rotation)}
            onRotationChange={(n) => setRotation(setterPositionForRotation(n))}
            onSideOut={sideOut}
            onReset={() => setRotation(1)}
          />

          <div className="panel p-4">
            <p className="text-sm leading-relaxed text-card-foreground">
              {t(`learn.notes.${rotation}`)}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-secondary p-2">
                <dt className="text-xs font-bold text-muted-foreground">{t("learn.attackers")}</dt>
                <dd className="font-display text-2xl font-extrabold text-foreground">
                  {attackers.length}
                </dd>
              </div>
              <div className="rounded-lg bg-secondary p-2">
                <dt className="text-xs font-bold text-muted-foreground">{t("roles.S")}</dt>
                <dd className="text-xs font-bold text-card-foreground">
                  {t("learn.setterRow", {
                    row: isFrontRow(rotation) ? t("common.front") : t("common.back"),
                  })}
                </dd>
              </div>
            </dl>

            <ul className="mt-3 flex flex-wrap gap-2">
              {POSITIONS.map((p) => (
                <li
                  key={p}
                  className="flex items-center gap-1.5 text-[0.7rem] text-muted-foreground"
                >
                  <span
                    className={`h-4 w-4 rounded-full border border-ink/50 ${ROLE_COLOR[lineup[p]]} ${
                      FRONT_ROW.includes(p) ? "ring-2 ring-card-foreground/70" : ""
                    }`}
                  />
                  {t(`roles.${lineup[p]}`)} · {p}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[0.65rem] text-muted-foreground">
              {t("court.front")}: 4 · 3 · 2 — {t("court.back")}: 5 · 6 · 1
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
