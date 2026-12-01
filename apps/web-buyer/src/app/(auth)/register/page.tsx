"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { 
  ArrowRight, 
  Lock, 
  Mail, 
  User, 
  Phone, 
  Loader2, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  EyeOff,
  ShieldCheck,
  RotateCcw
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import AuthShell from "@/components/AuthShell";

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get("redirect") || "/account";

  const [authMethod, setAuthMethod] = useState<"phone" | "email">("phone");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [authStep, setAuthStep] = useState<"form" | "otp">("form");
  const [otpCode, setOtpCode] = useState("");
  const [countdown, setCountdown] = useState(60);
  const [canResend, setCanResend] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Countdown timer for OTP
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (authStep === "otp" && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            setCanResend(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [authStep, countdown]);

  const getCleanPhone = () => {
    let clean = phone.replace(/\D/g, "");
    if (clean.length === 10 && (clean.startsWith("07") || clean.startsWith("05") || clean.startsWith("01"))) {
      clean = "225" + clean;
    }
    return clean.startsWith("+") ? clean : "+" + clean;
  };

  // Step 1: Send OTP code
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    if (!fullName.trim()) {
      setErrorMsg("Veuillez entrer votre nom complet.");
      setIsLoading(false);
      return;
    }

    if (authMethod === "phone" && !phone.trim()) {
      setErrorMsg("Veuillez entrer un numéro de téléphone valide.");
      setIsLoading(false);
      return;
    }

    if (authMethod === "email" && (!email.trim() || !email.includes("@"))) {
      setErrorMsg("Veuillez entrer une adresse email valide.");
      setIsLoading(false);
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg("Le mot de passe doit contenir au moins 6 caractères.");
      setIsLoading(false);
      return;
    }

    try {
      if (authMethod === "email") {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            shouldCreateUser: true,
            data: {
              full_name: fullName.trim(),
              role: "buyer",
            },
          },
        });
        if (error) throw error;
      } else {
        const formatted = getCleanPhone();
        const { error } = await supabase.auth.signInWithOtp({
          phone: formatted,
          options: {
            shouldCreateUser: true,
            data: {
              full_name: fullName.trim(),
              role: "buyer",
            },
          },
        });
        if (error) throw error;
      }

      setAuthStep("otp");
      setCountdown(60);
      setCanResend(false);
      setSuccessMsg(`Un code de validation à 6 chiffres a été envoyé à ${authMethod === "email" ? email : phone}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Impossible d'envoyer le code de vérification.";
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Verify OTP code & set password
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg("");

    if (!otpCode || otpCode.trim().length < 6) {
      setErrorMsg("Veuillez saisir le code complet à 6 chiffres.");
      setIsLoading(false);
      return;
    }

    try {
      let authRes;
      if (authMethod === "email") {
        authRes = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: otpCode.trim(),
          type: "email",
        });
      } else {
        const formatted = getCleanPhone();
        authRes = await supabase.auth.verifyOtp({
          phone: formatted,
          token: otpCode.trim(),
          type: "sms",
        });
      }

      if (authRes.error) throw authRes.error;

      if (authRes.data.user) {
        // Save user password for future direct password logins
        if (password && password.length >= 6) {
          try {
            await supabase.auth.updateUser({ password });
          } catch (e) {
            console.warn("Password update error:", e);
          }
        }

        // Upsert profile in public.profiles table
        await supabase.from("profiles").upsert({
          id: authRes.data.user.id,
          full_name: fullName.trim(),
          phone: authMethod === "phone" ? phone : null,
          // email : rempli côté base depuis auth.users (trigger trg_profiles_fill_email)
          role: "buyer",
        });
      }

      router.push(redirectPath);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Code de validation invalide ou expiré.";
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const isOtp = authStep === "otp";

  return (
    <AuthShell
      image="/hero/duo-mobile.webp"
      imageAlt="Couple en tenues wax assorties"
      visualEyebrow="Bienvenue chez Kalagban"
      visualTitle={<>La mode qui vous <em>ressemble.</em></>}
      visualText="Créez votre compte en 30 secondes pour suivre vos commandes et retrouver vos favoris."
      switchPrompt="Vous avez déjà un compte ?"
      switchLabel="Se connecter"
      switchHref={`/login?redirect=${encodeURIComponent(redirectPath)}`}
      eyebrow={isOtp ? "Dernière étape" : "Nouveau client"}
      title={isOtp ? "Vérification" : "Créer un compte"}
      subtitle={
        isOtp
          ? "Saisissez le code reçu pour activer votre compte."
          : "Inscrivez-vous pour suivre vos commandes et retrouver vos favoris."
      }
    >
      {!isOtp && (
        <div className="kg-auth-tabs" role="tablist" aria-label="Mode d'inscription">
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
      )}

      {errorMsg && (
        <div className="kg-auth-alert is-error" role="alert">
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="kg-auth-alert is-success" role="status">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {isOtp ? (
        /* === ÉTAPE 2 : VALIDATION DU CODE === */
        <form className="kg-auth-form" onSubmit={handleVerifyOtp}>
          <div className="kg-otp-intro">
            <ShieldCheck size={22} aria-hidden="true" />
            <p>
              Code envoyé à{" "}
              <strong>{authMethod === "email" ? email : phone}</strong>
            </p>
          </div>

          <div className="kg-field">
            <label htmlFor="register-otp">Code de vérification</label>
            <input
              id="register-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              required
              autoFocus
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="••••••"
              className="kg-otp-input"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || otpCode.length < 6}
            className="kg-btn-primary"
          >
            {isLoading ? <Loader2 className="animate-spin" size={18} /> : null}
            {isLoading ? "Validation…" : "Valider mon inscription"}
            {!isLoading && <ArrowRight size={18} />}
          </button>

          <div className="kg-otp-resend">
            <span>Pas reçu de code ?</span>
            {canResend ? (
              <button type="button" onClick={() => handleSendOtp()} disabled={isLoading} className="kg-link">
                <RotateCcw size={13} /> Renvoyer le code
              </button>
            ) : (
              <span className="kg-muted">Renvoyer dans {countdown} s</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setAuthStep("form");
              setErrorMsg("");
              setSuccessMsg("");
            }}
            className="kg-btn-text"
          >
            ← Modifier mes informations
          </button>
        </form>
      ) : (
        /* === ÉTAPE 1 : FORMULAIRE D'INSCRIPTION === */
        <form className="kg-auth-form" onSubmit={handleSendOtp}>
          <div className="kg-field">
            <label htmlFor="register-name">Nom complet</label>
            <div className="kg-input">
              <User size={18} aria-hidden="true" />
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Votre nom et prénom"
              />
            </div>
          </div>

          {authMethod === "phone" ? (
            <div className="kg-field">
              <label htmlFor="register-phone">Numéro de téléphone</label>
              <div className="kg-input">
                <Phone size={18} aria-hidden="true" />
                <input
                  id="register-phone"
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
              <label htmlFor="register-email">Adresse e-mail</label>
              <div className="kg-input">
                <Mail size={18} aria-hidden="true" />
                <input
                  id="register-email"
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
            <label htmlFor="register-password">Mot de passe</label>
            <div className="kg-input">
              <Lock size={18} aria-hidden="true" />
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Au moins 6 caractères"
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
            {isLoading ? "Envoi du code…" : "Créer mon compte"}
            {!isLoading && <ArrowRight size={18} />}
          </button>

          <p className="kg-auth-legal">
            En créant un compte, vous acceptez nos{" "}
            <Link href="/terms">conditions générales</Link> et notre{" "}
            <Link href="/privacy-policy">politique de confidentialité</Link>.
          </p>
        </form>
      )}
    </AuthShell>
  );
}

export default function BuyerRegisterPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-[#faf8f5]">
        <Loader2 className="animate-spin text-gray-900" size={32} />
      </div>
    }>
      <RegisterContent />
    </Suspense>
  );
}
