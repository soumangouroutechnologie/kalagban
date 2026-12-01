-- RETOUR ARRIÈRE de la migration 20261125120000_lock_down_shops_and_profiles_rls
--
-- À n'utiliser QUE si, après application, une fonction essentielle du site casse
-- (inscription, modification de boutique, back-office…). Remet les politiques
-- exactement comme relevées en production le 30/11/2026 — y compris les
-- politiques ouvertes à tous, donc la faille de sécurité revient.
-- Ensuite : analyser la panne, corriger, et réappliquer la migration.

BEGIN;

-- 1. Retrait des protections de colonnes
DROP TRIGGER IF EXISTS trg_shops_protect_sensitive     ON public.shops;
DROP TRIGGER IF EXISTS trg_profiles_protect_sensitive  ON public.profiles;
DROP FUNCTION IF EXISTS public.trg_protect_shop_sensitive_columns();
DROP FUNCTION IF EXISTS public.trg_protect_profile_sensitive_columns();
DROP FUNCTION IF EXISTS public.is_privileged_writer();

-- 2. Retrait des politiques créées par la migration
DROP POLICY IF EXISTS "Admins manage all shops"    ON public.shops;
DROP POLICY IF EXISTS "Admins manage all profiles" ON public.profiles;

-- 3. Politiques propriétaire telles qu'avant (rôle public, sans WITH CHECK sur UPDATE)
DROP POLICY IF EXISTS "Sellers can insert own shop" ON public.shops;
DROP POLICY IF EXISTS "Sellers can update own shop" ON public.shops;
CREATE POLICY "Sellers can insert own shop" ON public.shops
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Sellers can update own shop" ON public.shops
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- 4. Politiques ouvertes d'origine (la faille)
CREATE POLICY "Admin update shops"    ON public.shops    FOR ALL    USING (true);
CREATE POLICY "Admin update profiles" ON public.profiles FOR UPDATE USING (true);
CREATE POLICY "Admin insert profiles" ON public.profiles FOR INSERT WITH CHECK (true);

COMMIT;

NOTIFY pgrst, 'reload schema';
