-- TEST À BLANC de la migration 20261125120000_lock_down_shops_and_profiles_rls
--
-- À coller tel quel dans Supabase → SQL Editor, puis « Run ».
-- Tout s'exécute dans UN SEUL bloc qui se termine volontairement par une erreur :
-- PostgreSQL annule alors la migration ET les tests. La base reste exactement
-- dans son état d'origine. Le résultat des tests s'affiche dans le message d'erreur.

DO $dryrun$
DECLARE
  v_seller UUID;
  v_other  UUID;
  v_admin  UUID;
  n        INT;
  r        TEXT := '';
BEGIN
  -- ═════════════════════════════════════════════════════════════
  -- MIGRATION (copie de migrations/20261125120000_lock_down_shops_and_profiles_rls.sql)
  -- ═════════════════════════════════════════════════════════════
-- Migration : Verrouillage des politiques RLS sur public.shops et public.profiles
--
-- Problème corrigé :
--   Les migrations 20260812160000 et 20260812170000 ont créé
--     "Admin update shops"    ON shops    FOR ALL    USING (true)
--     "Admin update profiles" ON profiles FOR UPDATE USING (true)
--     "Admin insert profiles" ON profiles FOR INSERT WITH CHECK (true)
--   Ces politiques autorisaient N'IMPORTE QUI (même non connecté, avec la clé anon)
--   à créer / modifier / supprimer toutes les boutiques et à modifier tous les profils,
--   y compris s'attribuer le rôle 'admin' ou 'super_admin'.
--
-- Après cette migration :
--   - un utilisateur connecté ne peut créer / modifier QUE sa propre boutique et son propre profil ;
--   - seuls les administrateurs (public.is_admin()) peuvent gérer toutes les boutiques / profils ;
--   - les colonnes sensibles (rôle, rôle admin, statut, vérification) ne peuvent être changées
--     que par un administrateur, le service_role ou les fonctions internes (triggers SECURITY DEFINER).

-- ─────────────────────────────────────────────────────────────
-- 1. Suppression des politiques ouvertes à tous
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Admin update shops"    ON public.shops;
DROP POLICY IF EXISTS "Admin update profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admin insert profiles" ON public.profiles;

ALTER TABLE public.shops    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────────
-- 2. Politiques propriétaire (recréées avec WITH CHECK explicite)
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Sellers can insert own shop" ON public.shops;
DROP POLICY IF EXISTS "Sellers can update own shop" ON public.shops;
CREATE POLICY "Sellers can insert own shop" ON public.shops
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Sellers can update own shop" ON public.shops
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ─────────────────────────────────────────────────────────────
-- 3. Politiques administrateur (back-office web-admin)
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Admins manage all shops" ON public.shops;
CREATE POLICY "Admins manage all shops" ON public.shops
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage all profiles" ON public.profiles;
CREATE POLICY "Admins manage all profiles" ON public.profiles
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- 4. Protection des colonnes sensibles
--    Les requêtes venant de l'API (rôles 'anon' / 'authenticated') sans droits admin
--    ne peuvent pas modifier ces colonnes. Les triggers internes (ex. handle_new_user,
--    SECURITY DEFINER) et le service_role ne sont pas concernés.
--    On passe par to_jsonb() pour ne pas échouer si une colonne n'existe pas.
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_privileged_writer()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN current_user NOT IN ('anon', 'authenticated')
      OR auth.role() = 'service_role'
      OR public.is_admin();
END;
$$ LANGUAGE plpgsql STABLE;

-- 4a. Profils : rôle, rôle admin, statut
CREATE OR REPLACE FUNCTION public.trg_protect_profile_sensitive_columns()
RETURNS TRIGGER AS $$
DECLARE
  v_new JSONB := to_jsonb(NEW);
  v_old JSONB;
BEGIN
  IF public.is_privileged_writer() THEN
    RETURN NEW;
  END IF;

  -- Un utilisateur ne peut se donner que le rôle acheteur ou vendeur
  IF v_new ? 'role' AND v_new->>'role' IS NOT NULL
     AND v_new->>'role' NOT IN ('buyer', 'seller') THEN
    RAISE EXCEPTION 'Sécurité : rôle "%" non autorisé.', v_new->>'role'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF v_new->>'admin_role' IS NOT NULL THEN
      RAISE EXCEPTION 'Sécurité : admin_role ne peut pas être défini par un utilisateur.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  v_old := to_jsonb(OLD);
  IF (v_new->'admin_role') IS DISTINCT FROM (v_old->'admin_role')
     OR (v_new->'status') IS DISTINCT FROM (v_old->'status') THEN
    RAISE EXCEPTION 'Sécurité : seul un administrateur peut modifier admin_role ou status.'
      USING ERRCODE = '42501';
  END IF;

  -- Un compte déjà administrateur ne peut pas être modifié en rôle par lui-même
  IF (v_old->>'role') NOT IN ('buyer', 'seller')
     AND (v_new->'role') IS DISTINCT FROM (v_old->'role') THEN
    RAISE EXCEPTION 'Sécurité : changement de rôle non autorisé.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_protect_sensitive ON public.profiles;
CREATE TRIGGER trg_profiles_protect_sensitive
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_protect_profile_sensitive_columns();

-- 4b. Boutiques : statut, vérification, mise en avant
CREATE OR REPLACE FUNCTION public.trg_protect_shop_sensitive_columns()
RETURNS TRIGGER AS $$
DECLARE
  v_new JSONB := to_jsonb(NEW);
  v_old JSONB;
BEGIN
  IF public.is_privileged_writer() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE((v_new->>'is_verified')::BOOLEAN, FALSE)
       OR COALESCE((v_new->>'is_featured')::BOOLEAN, FALSE)
       OR COALESCE(v_new->>'status', 'active') = 'suspended' THEN
      RAISE EXCEPTION 'Sécurité : champs de vérification réservés à l''administration.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  v_old := to_jsonb(OLD);
  IF (v_new->'status')       IS DISTINCT FROM (v_old->'status')
     OR (v_new->'is_verified')  IS DISTINCT FROM (v_old->'is_verified')
     OR (v_new->'is_featured')  IS DISTINCT FROM (v_old->'is_featured')
     OR (v_new->'kyc_deadline') IS DISTINCT FROM (v_old->'kyc_deadline') THEN
    RAISE EXCEPTION 'Sécurité : seul un administrateur peut modifier le statut ou la vérification de la boutique.'
      USING ERRCODE = '42501';
  END IF;

  -- Le vendeur peut seulement soumettre son dossier KYC (passage à 'pending')
  IF (v_new->'kyc_status') IS DISTINCT FROM (v_old->'kyc_status')
     AND v_new->>'kyc_status' IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Sécurité : statut KYC non modifiable par le vendeur.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_shops_protect_sensitive ON public.shops;
CREATE TRIGGER trg_shops_protect_sensitive
  BEFORE INSERT OR UPDATE ON public.shops
  FOR EACH ROW EXECUTE FUNCTION public.trg_protect_shop_sensitive_columns();

-- (NOTIFY retiré du test à blanc)

  -- ═════════════════════════════════════════════════════════════
  -- TESTS (exécutés avec la migration ci-dessus déjà appliquée)
  -- ═════════════════════════════════════════════════════════════
  SELECT id INTO v_seller FROM public.shops
   WHERE COALESCE(is_verified, false) = false ORDER BY created_at LIMIT 1;
  SELECT id INTO v_other FROM public.shops WHERE id <> v_seller ORDER BY created_at LIMIT 1;
  SELECT id INTO v_admin FROM public.profiles
   WHERE role IN ('admin', 'super_admin') OR admin_role IS NOT NULL LIMIT 1;

  IF v_seller IS NULL OR v_other IS NULL OR v_admin IS NULL THEN
    RAISE EXCEPTION 'Tests impossibles : vendeur, autre boutique ou admin introuvable.';
  END IF;

  -- ── 1. Visiteur non connecté (clé anon) ──
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'anon', true);
  EXECUTE 'SET LOCAL ROLE anon';

  BEGIN
    UPDATE public.shops SET name = name WHERE id = v_other;
    GET DIAGNOSTICS n = ROW_COUNT;
    r := r || format(E'\n[%s] anon modifie une boutique : %s ligne(s) (attendu 0)', CASE WHEN n = 0 THEN 'OK' ELSE 'ÉCHEC' END, n);
  EXCEPTION WHEN insufficient_privilege THEN
    r := r || E'\n[OK] anon modifie une boutique : refusé';
  END;

  BEGIN
    UPDATE public.profiles SET role = 'super_admin' WHERE id = v_seller;
    GET DIAGNOSTICS n = ROW_COUNT;
    r := r || format(E'\n[%s] anon se nomme super_admin : %s ligne(s) (attendu 0)', CASE WHEN n = 0 THEN 'OK' ELSE 'ÉCHEC' END, n);
  EXCEPTION WHEN insufficient_privilege THEN
    r := r || E'\n[OK] anon se nomme super_admin : refusé';
  END;

  EXECUTE 'RESET ROLE';

  -- ── 2. Vendeur connecté ──
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_seller::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  UPDATE public.shops SET name = name, description = description WHERE id = v_seller;
  GET DIAGNOSTICS n = ROW_COUNT;
  r := r || format(E'\n[%s] vendeur modifie le nom de SA boutique : %s ligne(s) (attendu 1)', CASE WHEN n = 1 THEN 'OK' ELSE 'ÉCHEC' END, n);

  UPDATE public.shops SET name = name WHERE id = v_other;
  GET DIAGNOSTICS n = ROW_COUNT;
  r := r || format(E'\n[%s] vendeur modifie une AUTRE boutique : %s ligne(s) (attendu 0)', CASE WHEN n = 0 THEN 'OK' ELSE 'ÉCHEC' END, n);

  BEGIN
    UPDATE public.shops SET is_verified = true WHERE id = v_seller;
    r := r || E'\n[ÉCHEC] vendeur se donne le badge Vérifié : accepté';
  EXCEPTION WHEN insufficient_privilege THEN
    r := r || E'\n[OK] vendeur se donne le badge Vérifié : refusé';
  END;

  BEGIN
    UPDATE public.shops SET kyc_deadline = now() + interval '1 year' WHERE id = v_seller;
    r := r || E'\n[ÉCHEC] vendeur repousse son délai KYC : accepté';
  EXCEPTION WHEN insufficient_privilege THEN
    r := r || E'\n[OK] vendeur repousse son délai KYC : refusé';
  END;

  BEGIN
    UPDATE public.shops SET kyc_status = 'pending' WHERE id = v_seller;
    r := r || E'\n[OK] vendeur soumet son dossier (kyc_status = pending) : accepté';
  EXCEPTION WHEN OTHERS THEN
    r := r || E'\n[ÉCHEC] vendeur soumet son dossier : refusé (' || SQLERRM || ')';
  END;

  BEGIN
    UPDATE public.profiles SET first_name = first_name WHERE id = v_seller;
    GET DIAGNOSTICS n = ROW_COUNT;
    r := r || format(E'\n[%s] vendeur modifie SON profil : %s ligne(s) (attendu 1)', CASE WHEN n = 1 THEN 'OK' ELSE 'ÉCHEC' END, n);
  EXCEPTION WHEN OTHERS THEN
    r := r || E'\n[ÉCHEC] vendeur modifie SON profil : refusé (' || SQLERRM || ')';
  END;

  BEGIN
    UPDATE public.profiles SET role = 'super_admin' WHERE id = v_seller;
    r := r || E'\n[ÉCHEC] vendeur se nomme super_admin : accepté';
  EXCEPTION WHEN insufficient_privilege THEN
    r := r || E'\n[OK] vendeur se nomme super_admin : refusé';
  END;

  EXECUTE 'RESET ROLE';

  -- ── 3. Administrateur connecté (back-office) ──
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  BEGIN
    UPDATE public.shops SET kyc_deadline = now() + interval '5 days', status = status WHERE id = v_seller;
    GET DIAGNOSTICS n = ROW_COUNT;
    r := r || format(E'\n[%s] admin prolonge le délai KYC : %s ligne(s) (attendu 1)', CASE WHEN n = 1 THEN 'OK' ELSE 'ÉCHEC' END, n);
  EXCEPTION WHEN OTHERS THEN
    r := r || E'\n[ÉCHEC] admin prolonge le délai KYC : refusé (' || SQLERRM || ')';
  END;

  BEGIN
    UPDATE public.shops SET is_verified = is_verified, status = status WHERE id = v_other;
    GET DIAGNOSTICS n = ROW_COUNT;
    r := r || format(E'\n[%s] admin modifie une boutique (statut/badge) : %s ligne(s) (attendu 1)', CASE WHEN n = 1 THEN 'OK' ELSE 'ÉCHEC' END, n);
  EXCEPTION WHEN OTHERS THEN
    r := r || E'\n[ÉCHEC] admin modifie une boutique : refusé (' || SQLERRM || ')';
  END;

  EXECUTE 'RESET ROLE';

  -- Tout est annulé : l'exception ci-dessous défait la migration ET les tests.
  RAISE EXCEPTION E'TEST À BLANC TERMINÉ — RIEN N''A ÉTÉ MODIFIÉ.%', r;
END
$dryrun$;
