"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { MainNavLink } from "@/data/navigation";
import { servicePillars, type PillarId } from "@/data/positioning";
import { carePricing, formatUsd, getProjectTier } from "@/data/pricing";
import { trackBookStrategyCall } from "@/lib/analytics";

type NavMenuProps = {
  link: MainNavLink;
  active: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Price anchor under each pillar preview. Amounts come from data/pricing.ts. */
const PRICE_ANCHORS: Record<PillarId, string> = {
  build: `Website projects from ${getProjectTier("essentials").price}`,
  grow: `Monthly plans from ${formatUsd(carePricing[0].priceMin)}`,
  automate: "Assessed in every Essentials and Growth project",
};

/** Hover close delay, so crossing from the item into the panel never flickers. */
const CLOSE_DELAY_MS = 120;

/*
 * Visibility turns on at once (so the content is focusable on the very next Tab)
 * and turns off only after the fade, so the fade-out is still seen.
 */
const SHOW_PANEL =
  "visible translate-y-0 opacity-100 [transition:opacity_180ms_ease-out,transform_180ms_ease-out]";
const HIDE_PANEL =
  "invisible -translate-y-2 opacity-0 [transition:opacity_180ms_ease-out,transform_180ms_ease-out,visibility_0s_linear_180ms]";
const SHOW_PREVIEW = "visible opacity-100 [transition:opacity_150ms_ease]";
const HIDE_PREVIEW = "invisible opacity-0 [transition:opacity_150ms_ease,visibility_0s_linear_150ms]";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/**
 * Desktop Services menu: an index of the three pillars on the left and a
 * preview of the active one on the right, in a full-width panel attached to
 * the nav bar. The item name stays a normal link to its page; the chevron
 * button opens the panel for keyboard and touch users, and pointer hover
 * opens it too. The panel is positioned against the <nav>, so this component's
 * root must stay unpositioned. Open state lives in Navbar so the bar can turn
 * solid with the panel.
 */
export function NavMenu({ link, active, open, onOpenChange }: NavMenuProps) {
  const [activePillar, setActivePillar] = useState<PillarId>("build");
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pillarLinks = useRef<(HTMLAnchorElement | null)[]>([]);
  const panelId = useId();

  /** Up and Down move focus between pillars (wrapping), Home and End to the ends. Focus makes the pillar active. */
  const onPillarKeyDown = (event: ReactKeyboardEvent<HTMLAnchorElement>, index: number) => {
    const count = servicePillars.length;
    const target =
      event.key === "ArrowDown" ? (index + 1) % count
      : event.key === "ArrowUp" ? (index - 1 + count) % count
      : event.key === "Home" ? 0
      : event.key === "End" ? count - 1
      : null;
    if (target === null) return;
    event.preventDefault();
    setActivePillar(servicePillars[target].id);
    pillarLinks.current[target]?.focus();
  };

  // Each opening starts on Build. Adjusting state during render, not in an effect.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setActivePillar("build");
  }

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const openNow = () => {
    cancelClose();
    onOpenChange(true);
  };

  const closeSoon = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => onOpenChange(false), CLOSE_DELAY_MS);
  };

  const closeNow = () => {
    cancelClose();
    onOpenChange(false);
  };

  useEffect(() => cancelClose, [cancelClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        cancelClose();
        onOpenChange(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        cancelClose();
        onOpenChange(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, onOpenChange, cancelClose]);

  return (
    <div
      ref={rootRef}
      className="flex items-center"
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node)) closeNow();
      }}
    >
      <div className="flex items-center gap-1" onMouseEnter={openNow} onMouseLeave={closeSoon}>
        <Link
          href={link.path}
          className="link-lift relative text-sm font-semibold text-foreground"
          style={{ color: active ? "var(--cobalt-text)" : undefined }}
        >
          {link.name}
          {active && <span className="absolute -bottom-1 left-0 h-0.5 w-full rounded-full bg-primary" />}
        </Link>
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${link.name} menu`}
          onClick={() => (open ? closeNow() : openNow())}
          className="flex h-6 w-6 items-center justify-center rounded-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/40 focus-visible:ring-offset-2"
        >
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {/* Dim over the page below the bar. Clicking it closes the panel. */}
      <div
        aria-hidden="true"
        onClick={closeNow}
        className={`absolute inset-x-0 top-full h-[100vh] bg-[rgba(20,20,20,0.07)] transition-opacity duration-[180ms] motion-reduce:transition-none ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <div
        id={panelId}
        inert={!open}
        onMouseEnter={openNow}
        onMouseLeave={closeSoon}
        className={`absolute inset-x-0 top-full border-y border-border bg-background shadow-[0_40px_80px_-40px_rgba(20,20,20,0.28)] motion-reduce:translate-y-0 motion-reduce:[transition:none] ${
          open ? SHOW_PANEL : HIDE_PANEL
        }`}
      >
        <div className="container mx-auto flex px-gutter">
          {/* Index */}
          {/* Roving tabindex: only the active pillar is in the Tab order; arrows, Home and End move between them. */}
          <ul aria-label="Service areas" className="w-[500px] shrink-0 border-r border-border py-14 pr-12">
            {servicePillars.map((pillar, index) => {
              const isActive = pillar.id === activePillar;
              return (
                <li key={pillar.id}>
                  <Link
                    ref={(node) => {
                      pillarLinks.current[index] = node;
                    }}
                    href={pillar.href}
                    tabIndex={isActive ? 0 : -1}
                    onClick={closeNow}
                    onKeyDown={(event) => onPillarKeyDown(event, index)}
                    onMouseEnter={() => setActivePillar(pillar.id)}
                    onFocus={() => setActivePillar(pillar.id)}
                    aria-current={isActive ? "true" : undefined}
                    className={`group flex items-center rounded-sm py-1 ${FOCUS_RING}`}
                  >
                    <span aria-hidden="true" className="mr-5 flex w-9 shrink-0 items-center">
                      <span
                        className={`block h-[3px] bg-[var(--cobalt-primary)] transition-[width] duration-200 ease-out motion-reduce:transition-none ${
                          isActive ? "w-9" : "w-0"
                        }`}
                      />
                    </span>
                    <span
                      className={`text-[64px] font-bold leading-[1.04] tracking-[-0.035em] transition-colors duration-150 motion-reduce:transition-none ${
                        isActive ? "text-foreground" : "text-[#8f8c84]"
                      }`}
                    >
                      {pillar.name}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Preview. All three stay stacked in one cell so the panel height holds and they can crossfade. */}
          <div className="min-w-0 flex-1">
            <div className="grid py-14 pl-14">
              {servicePillars.map((pillar) => {
                const shown = pillar.id === activePillar;
                return (
                  <div
                    key={pillar.id}
                    inert={!shown}
                    aria-hidden={shown ? undefined : true}
                    className={`col-start-1 row-start-1 motion-reduce:[transition:none] ${shown ? SHOW_PREVIEW : HIDE_PREVIEW}`}
                  >
                    <p className="max-w-[38rem] text-[22px] leading-[1.5] text-foreground">{pillar.summary}</p>

                    <ul className="mt-8 grid grid-cols-2 gap-x-10">
                      {pillar.navLinks.map((item) => (
                        <li key={item.href + item.label}>
                          <Link
                            href={item.href}
                            onClick={closeNow}
                            className={`group flex items-center justify-between border-b border-border py-3.5 text-[15px] font-semibold text-foreground ${FOCUS_RING}`}
                          >
                            <span className="transition-colors duration-150 group-hover:text-[var(--cobalt-text)] motion-reduce:transition-none">
                              {item.label}
                            </span>
                            <ArrowRight
                              aria-hidden="true"
                              className="h-3.5 w-3.5 text-muted-foreground opacity-50 transition-[opacity,transform,color] duration-150 group-hover:translate-x-[3px] group-hover:text-[var(--cobalt-text)] group-hover:opacity-100 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-8 flex items-center justify-between gap-6">
                      <p className="text-sm text-muted-foreground">{PRICE_ANCHORS[pillar.id]}</p>
                      <Link
                        href={pillar.href}
                        onClick={closeNow}
                        className={`group inline-flex items-center gap-1.5 rounded-sm text-[15px] font-semibold text-[var(--cobalt-text)] ${FOCUS_RING}`}
                      >
                        {pillar.cta}
                        <ArrowRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-[3px] motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                        />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer strip */}
        <div className="border-t border-border bg-[#F3F2EC]">
          <div className="container mx-auto flex items-center justify-between gap-6 px-gutter py-4 text-sm">
            <Link
              href="/services"
              onClick={closeNow}
              className={`rounded-sm font-semibold text-foreground hover:text-[var(--cobalt-text)] ${FOCUS_RING}`}
            >
              All services and pricing
            </Link>
            <p className="text-muted-foreground">
              Not sure where to start?{" "}
              <Link
                href="/contact"
                onClick={() => {
                  trackBookStrategyCall("nav_services_panel");
                  closeNow();
                }}
                className={`rounded-sm font-semibold text-foreground underline underline-offset-4 hover:text-[var(--cobalt-text)] ${FOCUS_RING}`}
              >
                Book a Strategy Call
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
