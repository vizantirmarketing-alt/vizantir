"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import type { MainNavLink } from "@/data/navigation";

type NavMenuProps = {
  link: MainNavLink;
  active: boolean;
  pathname: string;
};

/**
 * Desktop menu for a nav item with children. The item name stays a normal link
 * to its page; the chevron button opens the menu for keyboard and touch users,
 * and pointer hover opens it too.
 */
export function NavMenu({ link, active, pathname }: NavMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Close after navigating. Adjusting state during render, not in an effect.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative flex items-center gap-1"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <Link
        href={link.path}
        className="link-lift relative text-sm font-semibold text-foreground"
        style={{ color: active ? "var(--cobalt-text)" : undefined }}
      >
        {link.name}
        {active && <span className="absolute -bottom-1 left-0 h-0.5 w-full rounded-full bg-primary" />}
      </Link>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${link.name} menu`}
        onClick={() => setOpen((value) => !value)}
        className="flex h-6 w-6 items-center justify-center rounded-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/40 focus-visible:ring-offset-2"
      >
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* pt-4 keeps the hover path between the item and the panel unbroken. */}
      <div
        id={panelId}
        hidden={!open}
        className="absolute left-1/2 top-full z-50 w-[22rem] -translate-x-1/2 pt-4"
      >
        <ul className="rounded-2xl border border-border bg-background py-2 shadow-[0_18px_48px_rgba(0,0,0,0.08)]">
          {link.children?.map((child) => (
            <li key={child.path + child.name}>
              <Link
                href={child.path}
                onClick={() => setOpen(false)}
                className={`block px-5 focus-visible:bg-muted focus-visible:outline-none hover:bg-muted ${
                  child.line ? "py-3" : "mt-1 border-t border-border py-3"
                }`}
              >
                <span className="block text-sm font-semibold text-foreground">{child.name}</span>
                {child.line ? (
                  <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{child.line}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
