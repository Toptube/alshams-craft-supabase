-- ==============================================================================
-- الملف الموحّد الشامل للأمان والمزامنة السحابية وإصلاح الجداول الناقصة
-- التاريخ: 2026-12-05
-- ==============================================================================
-- ✅ ضمان الأمان التام للبيانات:
--    • هذا الملف لا يحذف أي بيانات فنانين أو عملاء أو منتجات أو طلبات.
--    • لا يحذف أي أعمدة من الجداول الحالية حتى لا تتعطل أي شاشة قديمة أو جديدة.
--    • آمن 100% للتشغيل أكثر من مرة في Supabase SQL Editor بدون أي أخطاء.
-- ==============================================================================


-- ==============================================================================
-- القسم 1: تثبيت حساب السوبر أدمن الصحيح فقط (hmb.top.tube@gmail.com)
-- وإزالة الإيميل المكتوب بالخطأ (tupe) + ربط أصحاب الورش المفقود لديهم owner_uid
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', ''))) = 'hmb.top.tube@gmail.com';
$$;

CREATE OR REPLACE FUNCTION public.is_shamousa_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

-- دالة مساعدة سريعة للتحقق هل المستخدم الحالي هو صاحب الورشة المطلوبة أم لا
CREATE OR REPLACE FUNCTION public.is_workshop_owner(target_workshop_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_super_admin()
    OR (
      auth.uid() IS NOT NULL
      AND target_workshop_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.workshops w
        WHERE (
          w.id::text = target_workshop_id
          OR COALESCE(w.workshop_id::text, '') = target_workshop_id
        )
        AND (
          w.owner_uid::text = auth.uid()::text
          OR LOWER(TRIM(COALESCE(w.email::text, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
        )
      )
    );
$$;

-- إصلاح تلقائي: أي ورشة قديمة فيها إيميل لكن owner_uid فاضي يتم ربطها بحساب صاحبها تلقائياً
DO $$
BEGIN
  IF to_regclass('public.workshops') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'workshops' AND column_name = 'owner_uid'
     )
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'workshops' AND column_name = 'email'
     )
  THEN
    UPDATE public.workshops w
    SET owner_uid = u.id
    FROM auth.users u
    WHERE w.owner_uid IS NULL
      AND COALESCE(TRIM(w.email::text), '') <> ''
      AND LOWER(TRIM(w.email::text)) = LOWER(TRIM(COALESCE(u.email, '')));
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Skipped workshops.owner_uid backfill: %', SQLERRM;
END $$;


-- ==============================================================================
-- القسم 2: إنشاء الجداول والأعمدة الناقصة (سجل تعثر المزامنة + ديوان العيلة + حالة إشعارات تيليجرام)
-- ==============================================================================

-- 2.1 جدول تسجيل أي تعثر في المزامنة السحابية لمتابعته فوراً من لوحة السوبر أدمن
CREATE TABLE IF NOT EXISTS public.sync_failures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route text NOT NULL,
  status_code integer NOT NULL DEFAULT 500,
  workshop_id text,
  user_email text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_failures_created_at
  ON public.sync_failures (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_failures_workshop_id
  ON public.sync_failures (workshop_id);

ALTER TABLE public.sync_failures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sync_failures_super_admin_read" ON public.sync_failures;
CREATE POLICY "sync_failures_super_admin_read"
  ON public.sync_failures
  FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "sync_failures_super_admin_manage" ON public.sync_failures;
CREATE POLICY "sync_failures_super_admin_manage"
  ON public.sync_failures
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 2.2 جداول ديوان عائلة الشمساوية (تعمل الآن سحابياً بالكامل مع تحديث فوري)
CREATE TABLE IF NOT EXISTS public.family_posts (
  id text PRIMARY KEY,
  workshop_id text NOT NULL,
  author_email text,
  author_name text NOT NULL DEFAULT 'فنان الشمساوية',
  brand_name text NOT NULL DEFAULT 'ورشة الشمساوية',
  avatar_url text,
  is_super_admin boolean NOT NULL DEFAULT false,
  post_type text NOT NULL DEFAULT 'text',
  poll_options jsonb NOT NULL DEFAULT '[]'::jsonb,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_family_posts_created_at
  ON public.family_posts (created_at DESC);

CREATE TABLE IF NOT EXISTS public.family_comments (
  id text PRIMARY KEY,
  post_id text NOT NULL,
  workshop_id text NOT NULL,
  author_email text,
  author_name text NOT NULL DEFAULT 'فنان الشمساوية',
  brand_name text NOT NULL DEFAULT 'ورشة الشمساوية',
  avatar_url text,
  is_super_admin boolean NOT NULL DEFAULT false,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_family_comments_post_id
  ON public.family_comments (post_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.family_chat_messages (
  id text PRIMARY KEY,
  workshop_id text NOT NULL,
  author_email text,
  author_name text NOT NULL DEFAULT 'فنان الشمساوية',
  brand_name text NOT NULL DEFAULT 'ورشة الشمساوية',
  avatar_url text,
  is_super_admin boolean NOT NULL DEFAULT false,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_family_chat_messages_created_at
  ON public.family_chat_messages (created_at DESC);

CREATE TABLE IF NOT EXISTS public.family_restrictions (
  workshop_id text PRIMARY KEY,
  author_email text,
  status text NOT NULL DEFAULT 'active',
  reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.family_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_restrictions ENABLE ROW LEVEL SECURITY;

-- صلاحيات ديوان العيلة: القراءة للمسجلين فقط (لتشغيل التحديث الفوري)، والكتابة/الحذف لصاحب المحتوى أو السوبر أدمن
DROP POLICY IF EXISTS "family_posts_auth_read" ON public.family_posts;
CREATE POLICY "family_posts_auth_read"
  ON public.family_posts FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "family_posts_owner_delete" ON public.family_posts;
CREATE POLICY "family_posts_owner_delete"
  ON public.family_posts FOR DELETE TO authenticated
  USING (
    public.is_super_admin()
    OR LOWER(TRIM(COALESCE(author_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
    OR public.is_workshop_owner(workshop_id)
  );

DROP POLICY IF EXISTS "family_comments_auth_read" ON public.family_comments;
CREATE POLICY "family_comments_auth_read"
  ON public.family_comments FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "family_comments_owner_delete" ON public.family_comments;
CREATE POLICY "family_comments_owner_delete"
  ON public.family_comments FOR DELETE TO authenticated
  USING (
    public.is_super_admin()
    OR LOWER(TRIM(COALESCE(author_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
    OR public.is_workshop_owner(workshop_id)
  );

DROP POLICY IF EXISTS "family_chat_auth_read" ON public.family_chat_messages;
CREATE POLICY "family_chat_auth_read"
  ON public.family_chat_messages FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "family_chat_owner_delete" ON public.family_chat_messages;
CREATE POLICY "family_chat_owner_delete"
  ON public.family_chat_messages FOR DELETE TO authenticated
  USING (
    public.is_super_admin()
    OR LOWER(TRIM(COALESCE(author_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
    OR public.is_workshop_owner(workshop_id)
  );

DROP POLICY IF EXISTS "family_restrictions_self_or_admin_read" ON public.family_restrictions;
CREATE POLICY "family_restrictions_self_or_admin_read"
  ON public.family_restrictions FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR LOWER(TRIM(COALESCE(author_email, ''))) = LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')))
    OR public.is_workshop_owner(workshop_id)
  );

DROP POLICY IF EXISTS "family_restrictions_admin_write" ON public.family_restrictions;
CREATE POLICY "family_restrictions_admin_write"
  ON public.family_restrictions FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 2.3 أعمدة تتبع وصول إشعارات التيليجرام على الطلبات السحابية
DO $$
BEGIN
  IF to_regclass('public.marketplace_orders') IS NOT NULL THEN
    ALTER TABLE public.marketplace_orders
      ADD COLUMN IF NOT EXISTS telegram_notified boolean,
      ADD COLUMN IF NOT EXISTS telegram_error text;
  END IF;
END $$;


-- ==============================================================================
-- القسم 3: عزل جميع التوكنات والمفاتيح السرية في خزنة داخلية (secret_*)
-- وحجبها تماماً عن المتصفح أو الزوار مع الاحتفاظ بكل الإعدادات بدون أي فقد
-- ==============================================================================

DO $$
DECLARE
  g_val jsonb;
  g_ws jsonb;
  g_secret jsonb;
  rec record;
  ws_id text;
  ws_cfg jsonb;
  ws_supp jsonb;
  ws_secret jsonb;
  vapid_val jsonb;
  subs_val jsonb;
BEGIN
  IF to_regclass('public.platform_settings') IS NULL THEN
    RETURN;
  END IF;

  -- 3.1 نقل توكن تيليجرام ومفتاح CallMeBot من global_platform_config إلى secret_admin_alerts
  SELECT value INTO g_val
  FROM public.platform_settings
  WHERE key = 'global_platform_config'
  LIMIT 1;

  IF g_val IS NOT NULL AND jsonb_typeof(g_val) = 'object' THEN
    g_ws := g_val #> '{marketBuilder,whatsappSupport}';
    IF g_ws IS NOT NULL AND jsonb_typeof(g_ws) = 'object' THEN
      IF COALESCE(g_ws ->> 'telegramBotToken', '') <> ''
         OR COALESCE(g_ws ->> 'callMeBotApiKey', '') <> ''
         OR COALESCE(g_ws ->> 'callmebotApiKey', '') <> ''
      THEN
        SELECT COALESCE(value, '{}'::jsonb) INTO g_secret
        FROM public.platform_settings
        WHERE key = 'secret_admin_alerts'
        LIMIT 1;

        g_secret := COALESCE(g_secret, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
          'telegramBotToken', NULLIF(COALESCE(g_ws ->> 'telegramBotToken', ''), ''),
          'telegramChatId', NULLIF(COALESCE(g_ws ->> 'telegramChatId', ''), ''),
          'callMeBotApiKey', NULLIF(COALESCE(g_ws ->> 'callMeBotApiKey', g_ws ->> 'callmebotApiKey', ''), ''),
          'migratedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        ));

        INSERT INTO public.platform_settings (key, value, updated_at)
        VALUES ('secret_admin_alerts', g_secret, now())
        ON CONFLICT (key) DO UPDATE
          SET value = COALESCE(public.platform_settings.value, '{}'::jsonb) || EXCLUDED.value,
              updated_at = now();

        -- مسح المفاتيح السرية فقط من النسخة العامة المقروءة للمتصفح
        UPDATE public.platform_settings
        SET value = jsonb_set(
              g_val,
              '{marketBuilder,whatsappSupport}',
              (g_ws - 'telegramBotToken' - 'callMeBotApiKey' - 'callmebotApiKey'),
              true
            ),
            updated_at = now()
        WHERE key = 'global_platform_config';
      END IF;
    END IF;
  END IF;

  -- 3.2 نقل توكنات الورش من workshop_store_config:* إلى secret_workshop_alerts:*
  FOR rec IN
    SELECT key, value
    FROM public.platform_settings
    WHERE key LIKE 'workshop_store_config:%'
  LOOP
    ws_id := substring(rec.key FROM length('workshop_store_config:') + 1);
    ws_cfg := rec.value;
    IF ws_id <> '' AND ws_cfg IS NOT NULL AND jsonb_typeof(ws_cfg) = 'object' THEN
      ws_supp := ws_cfg -> 'whatsappSupport';
      IF ws_supp IS NOT NULL AND jsonb_typeof(ws_supp) = 'object' THEN
        IF COALESCE(ws_supp ->> 'telegramBotToken', '') <> ''
           OR COALESCE(ws_supp ->> 'callMeBotApiKey', '') <> ''
           OR COALESCE(ws_supp ->> 'callmebotApiKey', '') <> ''
        THEN
          ws_secret := jsonb_strip_nulls(jsonb_build_object(
            'telegramBotToken', NULLIF(COALESCE(ws_supp ->> 'telegramBotToken', ''), ''),
            'telegramChatId', NULLIF(COALESCE(ws_supp ->> 'telegramChatId', ''), ''),
            'callMeBotApiKey', NULLIF(COALESCE(ws_supp ->> 'callMeBotApiKey', ws_supp ->> 'callmebotApiKey', ''), ''),
            'migratedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          ));

          INSERT INTO public.platform_settings (key, value, updated_at)
          VALUES ('secret_workshop_alerts:' || ws_id, ws_secret, now())
          ON CONFLICT (key) DO UPDATE
            SET value = COALESCE(public.platform_settings.value, '{}'::jsonb) || EXCLUDED.value,
                updated_at = now();

          UPDATE public.platform_settings
          SET value = jsonb_set(
                ws_cfg,
                '{whatsappSupport}',
                (ws_supp - 'telegramBotToken' - 'callMeBotApiKey' - 'callmebotApiKey'),
                true
              ),
              updated_at = now()
          WHERE key = rec.key;
        END IF;
      END IF;
    END IF;
  END LOOP;

  -- 3.3 نقل أي توكنات قديمة موجودة داخل workshops.store_config إلى secret_workshop_alerts:*
  IF to_regclass('public.workshops') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'workshops' AND column_name = 'store_config'
     )
  THEN
    FOR rec IN
      SELECT id::text AS wid, store_config
      FROM public.workshops
      WHERE store_config IS NOT NULL
        AND jsonb_typeof(store_config) = 'object'
        AND store_config ? 'whatsappSupport'
    LOOP
      ws_supp := rec.store_config -> 'whatsappSupport';
      IF ws_supp IS NOT NULL AND jsonb_typeof(ws_supp) = 'object' THEN
        IF COALESCE(ws_supp ->> 'telegramBotToken', '') <> ''
           OR COALESCE(ws_supp ->> 'callMeBotApiKey', '') <> ''
           OR COALESCE(ws_supp ->> 'callmebotApiKey', '') <> ''
        THEN
          ws_secret := jsonb_strip_nulls(jsonb_build_object(
            'telegramBotToken', NULLIF(COALESCE(ws_supp ->> 'telegramBotToken', ''), ''),
            'telegramChatId', NULLIF(COALESCE(ws_supp ->> 'telegramChatId', ''), ''),
            'callMeBotApiKey', NULLIF(COALESCE(ws_supp ->> 'callMeBotApiKey', ws_supp ->> 'callmebotApiKey', ''), ''),
            'migratedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          ));

          INSERT INTO public.platform_settings (key, value, updated_at)
          VALUES ('secret_workshop_alerts:' || rec.wid, ws_secret, now())
          ON CONFLICT (key) DO UPDATE
            SET value = COALESCE(public.platform_settings.value, '{}'::jsonb) || EXCLUDED.value,
                updated_at = now();

          UPDATE public.workshops
          SET store_config = jsonb_set(
                rec.store_config,
                '{whatsappSupport}',
                (ws_supp - 'telegramBotToken' - 'callMeBotApiKey' - 'callmebotApiKey'),
                true
              )
          WHERE id::text = rec.wid;
        END IF;
      END IF;
    END LOOP;
  END IF;

  -- 3.4 نقل مفاتيح إشعارات المتصفح (Web Push VAPID & Subscriptions) لمفاتيح secret_*
  SELECT value INTO vapid_val FROM public.platform_settings WHERE key = 'web_push_vapid_keys_v1' LIMIT 1;
  IF vapid_val IS NOT NULL THEN
    INSERT INTO public.platform_settings (key, value, updated_at)
    VALUES ('secret_web_push_vapid_keys_v1', vapid_val, now())
    ON CONFLICT (key) DO NOTHING;

    IF EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'secret_web_push_vapid_keys_v1') THEN
      DELETE FROM public.platform_settings WHERE key = 'web_push_vapid_keys_v1';
    END IF;
  END IF;

  SELECT value INTO subs_val FROM public.platform_settings WHERE key = 'web_push_subscriptions_v1' LIMIT 1;
  IF subs_val IS NOT NULL THEN
    INSERT INTO public.platform_settings (key, value, updated_at)
    VALUES ('secret_web_push_subscriptions_v1', subs_val, now())
    ON CONFLICT (key) DO NOTHING;

    IF EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'secret_web_push_subscriptions_v1') THEN
      DELETE FROM public.platform_settings WHERE key = 'web_push_subscriptions_v1';
    END IF;
  END IF;
END $$;

-- 3.5 قفل القراءة العامة لجدول platform_settings بحيث يسمح بقراءة الإعداد العام فقط (global_platform_config)
-- وبالتالي يستحيل قراءة أي secret_* أو إعدادات ورش خاصة مباشرة من المتصفح
DO $$
BEGIN
  IF to_regclass('public.platform_settings') IS NOT NULL THEN
    ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "platform_settings_public_read" ON public.platform_settings;
    DROP POLICY IF EXISTS platform_settings_public_read ON public.platform_settings;
    CREATE POLICY "platform_settings_public_read"
      ON public.platform_settings
      FOR SELECT
      TO anon, authenticated
      USING (key = 'global_platform_config');

    DROP POLICY IF EXISTS "platform_settings_admin_read" ON public.platform_settings;
    CREATE POLICY "platform_settings_admin_read"
      ON public.platform_settings
      FOR SELECT
      TO authenticated
      USING (public.is_super_admin());

    DROP POLICY IF EXISTS "platform_settings_admin_write" ON public.platform_settings;
    CREATE POLICY "platform_settings_admin_write"
      ON public.platform_settings
      FOR ALL
      TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;
END $$;


-- ==============================================================================
-- القسم 4: إغلاق السياسات القديمة المفتوحة للجميع (allow_all_*)
-- وربط كل جدول بصاحب الورشة أو السوبر أدمن فقط
-- ==============================================================================

DO $$
DECLARE
  tbl text;
  pol record;
BEGIN
  -- 4.1 الجداول المالية والتشغيلية الخاصة بكل ورشة
  FOREACH tbl IN ARRAY ARRAY[
    'employees',
    'orders',
    'treasury_categories',
    'safe_transactions',
    'expenses',
    'custodies',
    'invoices',
    'supplier_invoices',
    'workshop_messages_receipts'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "allow_all_%s" ON public.%I', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "strict_owner_or_admin_%s" ON public.%I', tbl, tbl);

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'workshop_id'
      ) THEN
        EXECUTE format(
          'CREATE POLICY "strict_owner_or_admin_%s" ON public.%I FOR ALL TO authenticated
           USING (public.is_workshop_owner(workshop_id::text))
           WITH CHECK (public.is_workshop_owner(workshop_id::text))',
          tbl, tbl
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY "strict_owner_or_admin_%s" ON public.%I FOR ALL TO authenticated
           USING (public.is_super_admin())
           WITH CHECK (public.is_super_admin())',
          tbl, tbl
        );
      END IF;
    END IF;
  END LOOP;

  -- 4.2 جدول إعلانات الإدارة: القراءة للمسجلين، والتعديل للسوبر أدمن فقط
  IF to_regclass('public.admin_announcements') IS NOT NULL THEN
    ALTER TABLE public.admin_announcements ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "allow_all_admin_announcements" ON public.admin_announcements;
    DROP POLICY IF EXISTS "Full Announcements Policy" ON public.admin_announcements;
    DROP POLICY IF EXISTS "admin_announcements_auth_read" ON public.admin_announcements;
    DROP POLICY IF EXISTS "admin_announcements_super_admin_write" ON public.admin_announcements;

    CREATE POLICY "admin_announcements_auth_read"
      ON public.admin_announcements FOR SELECT TO authenticated USING (true);

    CREATE POLICY "admin_announcements_super_admin_write"
      ON public.admin_announcements FOR ALL TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;

  -- 4.3 إزالة السياسات القديمة المفتوحة من products و honor_board و work_orders و workshop_products
  IF to_regclass('public.products') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Full Products Policy" ON public.products;
    DROP POLICY IF EXISTS "allow_all_products" ON public.products;
  END IF;

  IF to_regclass('public.honor_board') IS NOT NULL THEN
    ALTER TABLE public.honor_board ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Full Honors Policy" ON public.honor_board;
    DROP POLICY IF EXISTS "honor_board_public_read" ON public.honor_board;
    DROP POLICY IF EXISTS "honor_board_admin_write" ON public.honor_board;

    CREATE POLICY "honor_board_public_read"
      ON public.honor_board FOR SELECT TO anon, authenticated USING (true);

    CREATE POLICY "honor_board_admin_write"
      ON public.honor_board FOR ALL TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;

  FOREACH tbl IN ARRAY ARRAY['work_orders', 'workshop_products']
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      FOR pol IN
        SELECT policyname FROM pg_policies
        WHERE schemaname = 'public' AND tablename = tbl
          AND (
            policyname ILIKE '%allow_all%'
            OR policyname ILIKE '%public%'
            OR policyname ILIKE '%full%'
          )
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
      END LOOP;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'workshop_id'
      ) THEN
        EXECUTE format('DROP POLICY IF EXISTS "strict_owner_or_admin_%s" ON public.%I', tbl, tbl);
        EXECUTE format(
          'CREATE POLICY "strict_owner_or_admin_%s" ON public.%I FOR ALL TO authenticated
           USING (public.is_workshop_owner(workshop_id::text))
           WITH CHECK (public.is_workshop_owner(workshop_id::text))',
          tbl, tbl
        );
      END IF;
    END IF;
  END LOOP;

  -- 4.4 تأمين جدول ذاكرة شموسة العامة (ai_global_memory): القراءة للنشط، والكتابة للسوبر أدمن فقط
  IF to_regclass('public.ai_global_memory') IS NOT NULL THEN
    ALTER TABLE public.ai_global_memory ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow anon insert ai_global_memory" ON public.ai_global_memory;
    DROP POLICY IF EXISTS "Allow super admin insert ai_global_memory" ON public.ai_global_memory;
    DROP POLICY IF EXISTS "Allow super admin update ai_global_memory" ON public.ai_global_memory;
    DROP POLICY IF EXISTS "Allow super admin delete ai_global_memory" ON public.ai_global_memory;

    CREATE POLICY "Allow super admin insert ai_global_memory"
      ON public.ai_global_memory FOR INSERT TO authenticated
      WITH CHECK (public.is_super_admin());

    CREATE POLICY "Allow super admin update ai_global_memory"
      ON public.ai_global_memory FOR UPDATE TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());

    CREATE POLICY "Allow super admin delete ai_global_memory"
      ON public.ai_global_memory FOR DELETE TO authenticated
      USING (public.is_super_admin());
  END IF;

  -- 4.5 تشديد تعديل تخصيصات الخامات على صاحب الورشة أو السوبر أدمن فقط
  IF to_regclass('public.member_material_customizations') IS NOT NULL THEN
    ALTER TABLE public.member_material_customizations ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "member_custom_all_auth" ON public.member_material_customizations;
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'member_material_customizations' AND column_name = 'workshop_id'
    ) THEN
      DROP POLICY IF EXISTS "member_custom_owner_or_admin" ON public.member_material_customizations;
      CREATE POLICY "member_custom_owner_or_admin"
        ON public.member_material_customizations FOR ALL TO authenticated
        USING (public.is_workshop_owner(workshop_id::text))
        WITH CHECK (public.is_workshop_owner(workshop_id::text));
    END IF;
  END IF;
END $$;


-- ==============================================================================
-- القسم 5: توحيد بيانات أعمدة العملاء (name / full_name و phone / phone_number)
-- بأمان تام بدون حذف أي عمود حتى تظل كل الشاشات تعمل بدون أي كسر
-- ==============================================================================

DO $$
DECLARE
  has_name boolean;
  has_full_name boolean;
  has_phone boolean;
  has_phone_number boolean;
BEGIN
  IF to_regclass('public.customers') IS NULL THEN
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customers' AND column_name = 'name'
  ) INTO has_name;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customers' AND column_name = 'full_name'
  ) INTO has_full_name;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customers' AND column_name = 'phone'
  ) INTO has_phone;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customers' AND column_name = 'phone_number'
  ) INTO has_phone_number;

  IF has_name AND has_full_name THEN
    UPDATE public.customers
    SET name = COALESCE(NULLIF(TRIM(name::text), ''), NULLIF(TRIM(full_name::text), '')),
        full_name = COALESCE(NULLIF(TRIM(full_name::text), ''), NULLIF(TRIM(name::text), ''))
    WHERE COALESCE(NULLIF(TRIM(name::text), ''), '') = ''
       OR COALESCE(NULLIF(TRIM(full_name::text), ''), '') = '';
  END IF;

  IF has_phone AND has_phone_number THEN
    UPDATE public.customers
    SET phone = COALESCE(NULLIF(TRIM(phone::text), ''), NULLIF(TRIM(phone_number::text), '')),
        phone_number = COALESCE(NULLIF(TRIM(phone_number::text), ''), NULLIF(TRIM(phone::text), ''))
    WHERE COALESCE(NULLIF(TRIM(phone::text), ''), '') = ''
       OR COALESCE(NULLIF(TRIM(phone_number::text), ''), '') = '';
  END IF;
END $$;


-- ==============================================================================
-- القسم 6: إصلاح تريجر مزامنة المنتجات إلى السوق (sync_catalog_product_to_marketplace)
-- • يحدّث كل الحقول (السعر، المخزون، الصورة، الوصف، المقاسات، الألوان) فوراً
-- • يحدّث المنتج الموجود مسبقاً في السوق حتى لو تغيّر سعره من الكتالوج أو المتجر
-- • لا يبتلع أي خطأ بصمت أبداً، بل يسجله في sync_failures مع تحذير واضح
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.sync_catalog_product_to_marketplace()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f_sy$
DECLARE
  lr JSONB;
  sp JSONB;
  ws_brand TEXT;
  ws_artist TEXT;
  ws_phone TEXT;
  ws_logo TEXT;
  ws_slug TEXT;
  existing_status TEXT;
  target_status TEXT;
  calc_store_price NUMERIC(14,2);
  calc_stock NUMERIC(14,2);
  wants_store BOOLEAN;
  wants_market BOOLEAN;
  re_submit BOOLEAN;
  already_in_market BOOLEAN;
BEGIN
  lr := public.safe_jsonb(NEW.local_record::text, '{}'::jsonb);
  sp := public.safe_jsonb(NEW.specs::text, '{}'::jsonb);

  wants_store := LOWER(COALESCE(lr ->> 'inStore', 'false')) IN ('true', '1', 'yes')
    AND LOWER(COALESCE(lr ->> 'isPublishedInStore', 'true')) NOT IN ('false', '0', 'no');
  wants_market := LOWER(COALESCE(lr ->> 'inMarket', 'false')) IN ('true', '1', 'yes');
  re_submit := LOWER(COALESCE(lr ->> 'marketStatus', '')) = 'pending_approval';

  SELECT mp.status::text INTO existing_status
  FROM public.marketplace_products mp
  WHERE mp.id::text = NEW.id::text
  LIMIT 1;

  already_in_market := existing_status IS NOT NULL;

  IF COALESCE(NEW.is_active, true) = true AND wants_store AND (wants_market OR already_in_market) THEN
    BEGIN
      SELECT
        COALESCE(NULLIF(w.brand_name::text, ''), lr ->> 'brandName', 'ورشة الشمساوية'),
        COALESCE(NULLIF(w.artist_name::text, ''), lr ->> 'artistName', 'فنان الشمساوية'),
        COALESCE(NULLIF(w.phone_number::text, ''), NULLIF(w.phone::text, ''), ''),
        COALESCE(NULLIF(w.logo_data::text, ''), NULLIF(w.logo_url::text, ''), NULL),
        COALESCE(NULLIF(w.store_slug::text, ''), w.id::text)
      INTO ws_brand, ws_artist, ws_phone, ws_logo, ws_slug
      FROM public.workshops w
      WHERE w.id::text = NEW.workshop_id::text
         OR COALESCE(w.workshop_id::text, '') = NEW.workshop_id::text
      LIMIT 1;

      IF re_submit THEN
        target_status := 'pending_approval';
      ELSIF existing_status = 'approved' THEN
        target_status := 'approved';
      ELSIF COALESCE(lr ->> 'marketStatus', '') IN ('pending_approval', 'approved', 'rejected') THEN
        target_status := lr ->> 'marketStatus';
      ELSIF COALESCE(lr ->> 'marketplaceStatus', '') IN ('pending_approval', 'approved', 'rejected') THEN
        target_status := lr ->> 'marketplaceStatus';
      ELSIF existing_status IS NOT NULL THEN
        target_status := existing_status;
      ELSE
        target_status := 'pending_approval';
      END IF;

      calc_store_price := CASE
        WHEN COALESCE(lr ->> 'storePrice', '') ~ '^[0-9]+(\.[0-9]+)?$' THEN (lr ->> 'storePrice')::numeric
        ELSE COALESCE(NEW.retail_price, 0)
      END;

      calc_stock := CASE
        WHEN COALESCE(lr ->> 'currentStock', '') ~ '^[0-9]+(\.[0-9]+)?$' THEN (lr ->> 'currentStock')::numeric
        ELSE 1
      END;

      INSERT INTO public.marketplace_products (
        id, workshop_id, brand_name, artist_name, phone_number, logo_url, store_slug,
        product_name, category, craft_name, decor_category,
        store_price, retail_price, wholesale_price, cost_price, current_stock,
        image_url, store_description, available_colors, available_sizes, dimensions,
        materials_summary, status, created_at, updated_at
      ) VALUES (
        NEW.id::text,
        NEW.workshop_id::text,
        COALESCE(ws_brand, 'ورشة الشمساوية'),
        COALESCE(ws_artist, 'فنان الشمساوية'),
        COALESCE(ws_phone, ''),
        ws_logo,
        COALESCE(ws_slug, NEW.workshop_id::text),
        COALESCE(NULLIF(NEW.product_name::text, ''), 'مشغولة يدوية'),
        COALESCE(NULLIF(NEW.category::text, ''), 'macrame'),
        COALESCE(NULLIF(NEW.craft_name::text, ''), NULLIF(NEW.category::text, ''), 'المكرمية'),
        COALESCE(lr ->> 'decorCategory', 'all'),
        calc_store_price,
        COALESCE(NEW.retail_price, calc_store_price, 0),
        COALESCE(NEW.wholesale_price, 0),
        COALESCE(NEW.cost_price, 0),
        calc_stock,
        COALESCE(NULLIF(NEW.image_url::text, ''), lr ->> 'imageUrl', '/alshams_falcon_emblem.png'),
        COALESCE(sp ->> 'marketingDescription', sp ->> 'materialsDescription', lr ->> 'storeDescription', ''),
        public.safe_jsonb(NEW.available_colors::text, '[]'::jsonb),
        public.safe_jsonb(NEW.available_sizes::text, '[]'::jsonb),
        public.safe_jsonb(NEW.dimensions::text, '{}'::jsonb),
        COALESCE(sp ->> 'materialsDescription', ''),
        target_status,
        COALESCE(NEW.created_at, now()),
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        brand_name = EXCLUDED.brand_name,
        artist_name = EXCLUDED.artist_name,
        phone_number = COALESCE(NULLIF(EXCLUDED.phone_number, ''), public.marketplace_products.phone_number),
        logo_url = COALESCE(NULLIF(EXCLUDED.logo_url, ''), public.marketplace_products.logo_url),
        store_slug = COALESCE(NULLIF(EXCLUDED.store_slug, ''), public.marketplace_products.store_slug),
        product_name = EXCLUDED.product_name,
        category = EXCLUDED.category,
        craft_name = EXCLUDED.craft_name,
        decor_category = COALESCE(NULLIF(EXCLUDED.decor_category, ''), public.marketplace_products.decor_category),
        store_price = EXCLUDED.store_price,
        retail_price = EXCLUDED.retail_price,
        wholesale_price = EXCLUDED.wholesale_price,
        cost_price = EXCLUDED.cost_price,
        current_stock = EXCLUDED.current_stock,
        image_url = COALESCE(NULLIF(EXCLUDED.image_url, ''), public.marketplace_products.image_url),
        store_description = COALESCE(NULLIF(EXCLUDED.store_description, ''), public.marketplace_products.store_description),
        available_colors = EXCLUDED.available_colors,
        available_sizes = EXCLUDED.available_sizes,
        dimensions = EXCLUDED.dimensions,
        materials_summary = COALESCE(NULLIF(EXCLUDED.materials_summary, ''), public.marketplace_products.materials_summary),
        status = CASE
          WHEN EXCLUDED.status = 'pending_approval' THEN 'pending_approval'
          WHEN public.marketplace_products.status::text = 'approved' THEN 'approved'
          ELSE EXCLUDED.status
        END,
        updated_at = now();
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'sync_catalog_product_to_marketplace failed for product %: %', NEW.id::text, SQLERRM;
      BEGIN
        INSERT INTO public.sync_failures (route, status_code, workshop_id, reason)
        VALUES ('db_trigger:sync_catalog_product_to_marketplace', 500, NEW.workshop_id::text, SQLERRM);
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$f_sy$;

DO $$
BEGIN
  IF to_regclass('public.products') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_sync_catalog_product_to_marketplace ON public.products;
    CREATE TRIGGER trg_sync_catalog_product_to_marketplace
      AFTER INSERT OR UPDATE ON public.products
      FOR EACH ROW EXECUTE FUNCTION public.sync_catalog_product_to_marketplace();
  END IF;
END $$;


-- ==============================================================================
-- القسم 7: تفعيل التحديث الفوري (Supabase Realtime) لجداول ديوان العيلة وسجل المزامنة
-- + إعادة تحميل ذاكرة PostgREST فوراً
-- ==============================================================================

DO $$
DECLARE
  rt_tbl text;
BEGIN
  FOREACH rt_tbl IN ARRAY ARRAY[
    'family_posts',
    'family_comments',
    'family_chat_messages',
    'sync_failures'
  ]
  LOOP
    BEGIN
      IF to_regclass('public.' || rt_tbl) IS NOT NULL THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', rt_tbl);
      END IF;
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_object THEN NULL;
      WHEN OTHERS THEN
        RAISE WARNING 'Skipped adding % to supabase_realtime: %', rt_tbl, SQLERRM;
    END;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
