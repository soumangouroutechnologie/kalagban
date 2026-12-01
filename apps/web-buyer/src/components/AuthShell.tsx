/* eslint-disable @next/next/no-img-element */
import React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

/**
 * Mise en page commune des pages Connexion / Inscription :
 * une grande photo à gauche (bandeau sur mobile) et le formulaire à droite.
 */
interface AuthShellProps {
  image: string;
  imageAlt: string;
  visualEyebrow: string;
  visualTitle: React.ReactNode;
  visualText: string;
  switchPrompt: string;
  switchLabel: string;
  switchHref: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export default function AuthShell({
  image,
  imageAlt,
  visualEyebrow,
  visualTitle,
  visualText,
  switchPrompt,
  switchLabel,
  switchHref,
  eyebrow,
  title,
  subtitle,
  children,
}: AuthShellProps) {
  return (
    <div className="kg-auth">
      <aside className="kg-auth-visual">
        <img src={image} alt={imageAlt} fetchPriority="high" decoding="async" />
        <div className="kg-auth-visual-shade" aria-hidden="true" />
        <Link href="/" className="kg-auth-brand" aria-label="Kalagban — retour à l'accueil">
          KALAGBAN
          <span>LA MODE NOUS RASSEMBLE</span>
        </Link>
        <div className="kg-auth-visual-copy">
          <span className="kg-auth-visual-eyebrow">{visualEyebrow}</span>
          <h2>{visualTitle}</h2>
          <p>{visualText}</p>
          <Link href={switchHref} className="kg-auth-visual-link">
            {switchLabel} <ArrowRight size={16} />
          </Link>
        </div>
      </aside>

      <main className="kg-auth-panel">
        <div className="kg-auth-topbar">
          <Link href="/" className="kg-auth-back">
            <ArrowLeft size={16} /> Retour à la boutique
          </Link>
        </div>

        <div className="kg-auth-form-wrap">
          <span className="kg-auth-eyebrow">{eyebrow}</span>
          <h1 className="kg-auth-title">{title}</h1>
          <p className="kg-auth-subtitle">{subtitle}</p>

          {children}

          <p className="kg-auth-switch">
            {switchPrompt}{" "}
            <Link href={switchHref}>{switchLabel}</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
