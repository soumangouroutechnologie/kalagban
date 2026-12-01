-- Migration : colonne public.profiles.email garantie et remplie automatiquement
--
-- Problème corrigé :
--   À l'inscription vendeur, l'écriture du profil échouait avec
--   « Could not find the 'email' column of 'profiles' in the schema cache ».
--   La colonne (prévue dans 20260904180000) manquait sur la base de production,
--   alors que web-relay, web-admin et web-seller la lisent.
--
-- Après cette migration :
--   - la colonne existe ;
--   - elle est remplie depuis auth.users pour les comptes existants ;
--   - elle est remplie automatiquement (côté serveur) à la création d'un profil
--     et quand un utilisateur change d'email ; le front n'a plus à l'envoyer.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;

-- 1. Rattrapage des comptes existants
UPDATE public.profiles p
SET email = lower(u.email)
FROM auth.users u
WHERE u.id = p.id
  AND u.email IS NOT NULL
  AND p.email IS DISTINCT FROM lower(u.email);

-- 2. À la création d'un profil : email recopié depuis auth.users
CREATE OR REPLACE FUNCTION public.trg_profiles_fill_email()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email IS NULL THEN
    SELECT lower(u.email) INTO NEW.email FROM auth.users u WHERE u.id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_fill_email ON public.profiles;
CREATE TRIGGER trg_profiles_fill_email
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_profiles_fill_email();

-- 3. Quand l'email d'un compte change dans auth.users
CREATE OR REPLACE FUNCTION public.sync_profile_email_from_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  UPDATE public.profiles
  SET email = lower(NEW.email)
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_changed ON auth.users;
CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (NEW.email IS DISTINCT FROM OLD.email)
  EXECUTE FUNCTION public.sync_profile_email_from_auth();

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (email);

-- Recharge le cache de schéma de l'API (PostgREST)
NOTIFY pgrst, 'reload schema';
