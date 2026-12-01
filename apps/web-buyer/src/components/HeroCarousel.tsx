"use client";

/* eslint-disable @next/next/no-img-element */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

/**
 * Diaporama plein écran de la page d'accueil.
 * - Défilement automatique (7 s), en pause au survol, au focus clavier,
 *   quand l'onglet est caché, et désactivé si l'utilisateur préfère réduire les animations.
 * - Seule la première image est chargée en priorité ; les suivantes en différé.
 */

type PhotoSlide = {
  kind: "photo";
  id: string;
  eyebrow: string;
  title: React.ReactNode;
  text: string;
  cta: { label: string; href: string };
  secondary?: { label: string; href: string };
  desktop: string;
  mobile: string;
  alt: string;
  focus: string; // object-position
  /** "full" : photo plein cadre ; "right" : photo à droite, texte sur fond uni à gauche */
  layout?: "full" | "right";
};

type CollectionSlide = {
  kind: "collections";
  id: string;
  eyebrow: string;
  title: React.ReactNode;
  text: string;
  cta: { label: string; href: string };
  panels: { label: string; href: string; image: string }[];
};

type Slide = PhotoSlide | CollectionSlide;

const SLIDES: Slide[] = [
  {
    kind: "photo",
    id: "femme",
    eyebrow: "Nouvelle saison",
    title: (
      <>
        Votre style.
        <br />
        Vos envies. <em>Kalagban.</em>
      </>
    ),
    text: "Des pièces qui vous ressemblent, signées par des boutiques ivoiriennes vérifiées.",
    cta: { label: "Découvrir la collection femme", href: "/category/femme" },
    secondary: { label: "Tout explorer", href: "#catalogue" },
    desktop: "/hero/femme-desktop.webp",
    mobile: "/hero/femme-mobile.webp",
    alt: "Femme souriante en ensemble wax dans un jardin tropical",
    focus: "center 42%",
  },
  {
    kind: "photo",
    id: "duo",
    eyebrow: "Le style se partage",
    title: (
      <>
        Assortis,
        <br />
        <em>naturellement.</em>
      </>
    ),
    text: "Tenues coordonnées, pagnes et coupes sur mesure : habillez-vous ensemble pour chaque occasion.",
    cta: { label: "Voir la collection homme", href: "/category/homme" },
    secondary: { label: "Tout explorer", href: "#catalogue" },
    desktop: "/hero/duo-desktop.webp",
    mobile: "/hero/duo-mobile.webp",
    alt: "Couple en tenues wax assorties violet et or",
    focus: "center 14%",
    layout: "right",
  },
  {
    kind: "collections",
    id: "collections",
    eyebrow: "Pour toute la famille",
    title: (
      <>
        Femme, homme,
        <br />
        <em>enfant.</em>
      </>
    ),
    text: "Trois univers, une même exigence de qualité. Livraison en point relais ou à domicile.",
    cta: { label: "Explorer la sélection", href: "#catalogue" },
    panels: [
      { label: "Femme", href: "/category/femme", image: "/hero/collection-femme.webp" },
      { label: "Homme", href: "/category/homme", image: "/hero/collection-homme.webp" },
      { label: "Enfant", href: "/category/enfant", image: "/hero/collection-enfant.webp" },
    ],
  },
];

const INTERVAL_MS = 7000;

export default function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const regionRef = useRef<HTMLElement>(null);
  const count = SLIDES.length;

  const goTo = useCallback((i: number) => setIndex((i + count) % count), [count]);
  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const prev = useCallback(() => goTo(index - 1), [goTo, index]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    const onVisibility = () => setIsPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      mq.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const running = !isPaused && !userPaused && !reducedMotion;

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearTimeout(t);
  }, [index, running, count]);

  // Glisser du doigt sur mobile
  const touchX = useRef<number | null>(null);

  return (
    <section
      ref={regionRef}
      className="kg-hero"
      aria-roledescription="carrousel"
      aria-label="Sélection Kalagban à la une"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={(e) => {
        if (!regionRef.current?.contains(e.relatedTarget as Node)) setIsPaused(false);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
        touchX.current = null;
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") next();
        if (e.key === "ArrowLeft") prev();
      }}
    >
      {SLIDES.map((slide, i) => {
        const active = i === index;
        return (
          <div
            key={slide.id}
            className={`kg-hero-slide ${active ? "is-active" : ""} ${slide.kind === "collections" || (slide.kind === "photo" && slide.layout === "right") ? "is-split" : ""}`}
            role="group"
            aria-roledescription="diapositive"
            aria-label={`${i + 1} sur ${count}`}
            aria-hidden={!active}
          >
            {slide.kind === "photo" ? (
              <picture className="kg-hero-media">
                <source media="(max-width: 767px)" srcSet={slide.mobile} />
                <img
                  src={slide.desktop}
                  alt={slide.alt}
                  style={{ objectPosition: slide.focus }}
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "low"}
                  decoding="async"
                />
              </picture>
            ) : (
              <div className="kg-hero-panels">
                {slide.panels.map((p) => (
                  <a key={p.label} href={p.href} tabIndex={active ? 0 : -1} className="kg-hero-panel">
                    <img src={p.image} alt="" loading="lazy" decoding="async" />
                    <span>
                      {p.label} <ArrowRight size={16} />
                    </span>
                  </a>
                ))}
              </div>
            )}

            <div className="kg-hero-shade" aria-hidden="true" />

            <div className="kg-hero-copy">
              <span className="kg-hero-eyebrow">{slide.eyebrow}</span>
              {i === 0 ? <h1>{slide.title}</h1> : <h2>{slide.title}</h2>}
              <p>{slide.text}</p>
              <div className="kg-hero-actions">
                <a href={slide.cta.href} className="kg-btn-light" tabIndex={active ? 0 : -1}>
                  {slide.cta.label} <ArrowRight size={17} />
                </a>
                {slide.kind === "photo" && slide.secondary && (
                  <a href={slide.secondary.href} className="kg-btn-ghost" tabIndex={active ? 0 : -1}>
                    {slide.secondary.label}
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })}

      <div className="kg-hero-controls">
        <div className="kg-hero-progress" role="tablist" aria-label="Choisir une diapositive">
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Diapositive ${i + 1}`}
              onClick={() => goTo(i)}
              className={`kg-hero-bar ${i === index ? "is-active" : ""} ${i < index ? "is-done" : ""}`}
            >
              <span
                key={i === index ? `run-${index}-${running}` : `idle-${i}`}
                style={{
                  animationDuration: `${INTERVAL_MS}ms`,
                  animationPlayState: running ? "running" : "paused",
                }}
              />
            </button>
          ))}
        </div>
        <div className="kg-hero-arrows">
          <button
            type="button"
            onClick={() => setUserPaused((v) => !v)}
            aria-label={userPaused ? "Reprendre le défilement" : "Mettre en pause le défilement"}
          >
            {userPaused ? <Play size={15} /> : <Pause size={15} />}
          </button>
          <button type="button" onClick={prev} aria-label="Diapositive précédente">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={next} aria-label="Diapositive suivante">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}
