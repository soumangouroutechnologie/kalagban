"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Lock, Mail, Phone, Loader2, AlertCircle, Eye, EyeOff } from "lucide-react";
import AuthShell from "@/components/AuthShell";
import { supabase } from "@/lib/supabase";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get("redirect") || "/account";

  const [authMethod, setAuthMethod] = useState<"phone" | "email">("phone");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg("");

    try {
      let credentials;
      if (authMethod === "phone") {
        let cleanPhone = phone.replace(/\D/g, "");
        if (cleanPhone.length === 10 && (cleanPhone.startsWith("07") || cleanPhone.startsWith("05") || cleanPhone.startsWith("01"))) {
          cleanPhone = "225" + cleanPhone;
        }
        credentials = { phone: cleanPhone, password };
      } else {
        credentials = { email, password };
      }

      const { error } = await supabase.auth.signInWithPassword(credentials);

      if (error) {
        setErrorMsg("Identifiant ou mot de passe incorrect. Veuillez réessayer.");
      } else {
        router.push(redirectPath);
      }
    } catch (err: unknown) {
      console.error("Login error:", err);
      setErrorMsg("Une erreur est survenue lors de la connexion.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      image="/hero/femme-mobile.webp"
      imageAlt="Femme souriante en tenue wax"
      visualEyebrow="Votre style, votre espace"
      visualTitle={<>Ravi de vous <em>retrouver.</em></>}
      visualText="Retrouvez vos commandes, vos favoris et les nouveautés de vos boutiques préférées."
      switchPrompt="Pas encore de compte ?"
      switchLabel="Créer un compte"
      switchHref={`/register?redirect=${encodeURIComponent(redirectPath)}`}
      eyebrow="Espace client"
      title="Connexion"
      subtitle="Connectez-vous avec votre numéro de téléphone ou votre e-mail."
    >
      <div className="kg-auth-tabs" role="tablist" aria-label="Mode de connexion">
        <button
          type="button"
          role="tab"
          aria-selected={authMethod === "phone"}
          onClick={() => setAuthMethod("phone")}
          className={authMethod === "phone" ? "is-active" : ""}
        >
          <Phone size={15} /> Téléphone
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={authMethod === "email"}
          onClick={() => setAuthMethod("email")}
          className={authMethod === "email" ? "is-active" : ""}
        >
          <Mail size={15} /> E-mail
        </button>
      </div>

      {errorMsg && (
        <div className="kg-auth-alert is-error" role="alert">
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      <form className="kg-auth-form" onSubmit={handleLogin}>
        {authMethod === "phone" ? (
          <div className="kg-field">
            <label htmlFor="login-phone">Numéro de téléphone</label>
            <div className="kg-input">
              <Phone size={18} aria-hidden="true" />
              <input
                id="login-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="07 08 09 10 11"
              />
            </div>
          </div>
        ) : (
          <div className="kg-field">
            <label htmlFor="login-email">Adresse e-mail</label>
            <div className="kg-input">
              <Mail size={18} aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@exemple.com"
              />
            </div>
          </div>
        )}

        <div className="kg-field">
          <div className="kg-field-row">
            <label htmlFor="login-password">Mot de passe</label>
            <Link href="/forgot-password" className="kg-link">
              Mot de passe oublié ?
            </Link>
          </div>
          <div className="kg-input">
            <Lock size={18} aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Votre mot de passe"
            />
            <button
              type="button"
              className="kg-input-action"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <button type="submit" disabled={isLoading} className="kg-btn-primary">
          {isLoading ? <Loader2 className="animate-spin" size={18} /> : null}
          {isLoading ? "Connexion…" : "Se connecter"}
          {!isLoading && <ArrowRight size={18} />}
        </button>
      </form>
    </AuthShell>
  );
}

export default function BuyerLoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-[#faf8f5]">
        <Loader2 className="animate-spin text-gray-900" size={32} />
      </div>
    }>
      <LoginContent />
    </Suspense>
  );
}
