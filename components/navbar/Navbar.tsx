'use client'

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { HomeLogoLink } from "@/components/ui/HomeLogoLink";
import { trackBookStrategyCall } from "@/lib/analytics";
import { isNavLinkActive, mainNavLinks } from "@/data/navigation";
import { MenuButton } from "@/components/navbar/MenuButton";
import { NavOverlay } from "@/components/navbar/NavOverlay";
import { NavMenu } from "@/components/navbar/NavMenu";

/** Paths that use logo + CTA only (no menu links). */
const MINIMAL_NAV_PATHS = new Set([
  "/law-firm-web-design",
  "/hospitality-web-design",
  "/commercial-real-estate-web-design",
  "/las-vegas-web-design",
  "/website-redesign-las-vegas",
  "/landing-pages",
  "/landing-pages/for-google-ads",
  "/landing-pages/for-product-launches",
]);

type NavbarProps = {
  /** When true, hide all nav links; logo + Book a Strategy Call only. */
  minimal?: boolean;
};


const Navbar = ({ minimal }: NavbarProps) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const isMinimal = minimal ?? MINIMAL_NAV_PATHS.has(pathname);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // iOS WebKit keeps a stale fixed-position origin after the viewport changes shape.
  useEffect(() => {
    if (typeof window === "undefined") return;

    let outerFrame = 0;
    let innerFrame = 0;

    const settleFixedBar = () => {
      cancelAnimationFrame(outerFrame);
      cancelAnimationFrame(innerFrame);
      outerFrame = requestAnimationFrame(() => {
        innerFrame = requestAnimationFrame(() => {
          if (typeof window === "undefined") return;
          const bar = navRef.current;
          if (!bar) return;
          void bar.offsetHeight;
          window.scrollTo(0, window.scrollY);
          const offsetTop = window.visualViewport?.offsetTop ?? 0;
          bar.style.top = offsetTop !== 0 ? `${offsetTop}px` : "0px";
        });
      });
    };

    window.addEventListener("orientationchange", settleFixedBar);
    const viewport = window.visualViewport;
    if (viewport) {
      viewport.addEventListener("resize", settleFixedBar);
      viewport.addEventListener("scroll", settleFixedBar);
    }

    return () => {
      cancelAnimationFrame(outerFrame);
      cancelAnimationFrame(innerFrame);
      window.removeEventListener("orientationchange", settleFixedBar);
      if (viewport) {
        viewport.removeEventListener("resize", settleFixedBar);
        viewport.removeEventListener("scroll", settleFixedBar);
      }
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const closeOnDesktop = () => {
      if (media.matches) setMenuOpen(false);
    };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Close mobile menu when switching into minimal mode
  if (isMinimal && menuOpen) {
    setMenuOpen(false);
  }

  const handleStrategyCallClick = (location: string) => {
    trackBookStrategyCall(location);
  };

  return (
    <>
      <style>{`
        @keyframes pulse-glow {
          0%, 100% {
            box-shadow: 0 0 20px rgba(0, 112, 243, 0.4),
                        0 0 40px rgba(0, 112, 243, 0.2),
                        0 0 60px rgba(0, 112, 243, 0.1);
          }
          50% {
            box-shadow: 0 0 30px rgba(0, 112, 243, 0.6),
                        0 0 60px rgba(0, 112, 243, 0.3),
                        0 0 80px rgba(0, 112, 243, 0.15);
          }
        }
        
        .glow-button {
          animation: pulse-glow 2s ease-in-out infinite;
          transition: all 0.3s ease;
        }
        
        .glow-button:hover {
          transform: translateY(-2px);
          box-shadow: 0 0 35px rgba(0, 112, 243, 0.7),
                      0 0 70px rgba(0, 112, 243, 0.4),
                      0 0 100px rgba(0, 112, 243, 0.2) !important;
        }
      `}</style>

      <nav
        ref={navRef}
        className="fixed top-0 left-0 right-0 z-50 transition-all duration-500"
        style={{
          // Opaque while the mobile menu is open so overlay content scrolls under a solid bar.
          background: menuOpen
            ? 'var(--background)'
            : isScrolled
              ? 'rgba(250, 249, 245, 0.18)'
              : 'transparent',
          backdropFilter: isScrolled ? 'blur(20px) saturate(180%)' : 'none',
          WebkitBackdropFilter: isScrolled ? 'blur(20px) saturate(180%)' : 'none',
          borderBottom: isScrolled ? '1px solid rgba(0, 0, 0, 0.03)' : 'none',
          boxShadow: isScrolled ? '0 4px 24px rgba(0, 0, 0, 0.04)' : 'none',
          paddingTop: isScrolled ? '0.75rem' : '1.25rem',
          paddingBottom: isScrolled ? '0.75rem' : '1.25rem',
        }}
      >
        <div className="container mx-auto px-gutter">
          <div className="flex items-center justify-between">
            <HomeLogoLink className="flex items-center cursor-pointer">
              <Image
                src="/logo/logo-light.svg"
                alt="Vizantir Logo"
                width={140}
                height={28}
                priority
                className="h-5 md:h-7 w-auto transition-opacity duration-300"
              />
            </HomeLogoLink>

            {/* Desktop Navigation — hidden in minimal mode */}
            {!isMinimal && (
              <div className="hidden xl:flex items-center gap-8">
                {mainNavLinks.map((link) => {
                  const active = isNavLinkActive(link, pathname);
                  return link.children ? (
                    <NavMenu key={link.path} link={link} active={active} pathname={pathname} />
                  ) : (
                    <Link
                      key={link.path}
                      href={link.path}
                      title={link.description}
                      className="link-lift relative text-sm font-semibold text-foreground"
                      style={{
                        color: active ? 'var(--cobalt-text)' : undefined,
                      }}
                    >
                      {link.name}
                      {active && (
                        <span className="absolute -bottom-1 left-0 w-full h-0.5 bg-primary rounded-full" />
                      )}
                    </Link>
                  );
                })}
              </div>
            )}

            <div
              className={
                isMinimal
                  ? 'flex items-center gap-4'
                  : 'hidden xl:flex items-center gap-4'
              }
            >
              <Link
                href="/contact"
                onClick={() => handleStrategyCallClick(isMinimal ? 'navbar_minimal' : 'navbar')}
              >
                <button
                  type="button"
                  className="bg-cobalt-gradient px-5 py-2.5 sm:px-6 rounded-xl text-sm font-semibold text-white shadow-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]/40 focus-visible:ring-offset-2"
                >
                  Book a Strategy Call
                </button>
              </Link>
            </div>

            {!isMinimal && (
              <MenuButton
                open={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              />
            )}
          </div>
        </div>
      </nav>

      {!isMinimal && (
        <NavOverlay open={menuOpen} onClose={closeMenu} links={mainNavLinks} />
      )}
    </>
  );
};

export default Navbar;
