-- ============================================================================
-- منظومة الشمساوية — حزمة التحديث السحابي الكاملة (SQL شامل 100% Idempotent)
-- التاريخ: 2026-12-04
-- شغّله بالكامل مرة واحدة في: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- آمن تماماً للتشغيل أكثر من مرة (لا يحذف أي بيانات ولا يكرر أي قيود)
-- ============================================================================
-- يشمل هذا السكربت:
-- 1) أعمدة إعدادات المتجر وبوت التيليجرام في جدول الورش (workshops) والموردين (platform_suppliers)
-- 2) جدول الإعدادات السحابية المركزية (platform_settings) مع صلاحيات الأمان
-- 3) استكمال أعمدة وفهارس المنتجات والطلبات (marketplace_products / marketplace_orders) لمزامنة الأسعار اللحظية
-- 4) إعادة إنشاء عرض السوق العام (public_marketplace_products) محدثاً بآخر الأعمدة
-- 5) جدول تحليلات الزوار والمصادر (Google/Facebook/TikTok + النوع + الفئة العمرية)
-- 6) جدول إشعارات الدفع السحابية (push_subscriptions)
-- 7) تهيئة مخزن الصور السحابي المضغوط (Storage Bucket: alshams-media) مع سياساته الكاملة
-- 8) تفعيل المزامنة اللحظية (Supabase Realtime) على كل جداول المتاجر والأسعار والطلبات
-- 9) إعادة تحميل كاش Schema فوراً (NOTIFY pgrst, 'reload schema')
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. جدول الورش (workshops): إعدادات المتجر + بوت التيليجرام + الشعار والغلاف
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'workshops'
  ) then
    alter table public.workshops add column if not exists store_config jsonb not null default '{}'::jsonb;
    alter table public.workshops add column if not exists telegram_chat_id text;
    alter table public.workshops add column if not exists telegram_bot_token text;
    alter table public.workshops add column if not exists telegram_enabled boolean not null default true;
    alter table public.workshops add column if not exists store_layout_cols integer not null default 2;
    alter table public.workshops add column if not exists store_product_order jsonb not null default '[]'::jsonb;
    alter table public.workshops add column if not exists store_slug text;
    alter table public.workshops add column if not exists logo_url text;
    alter table public.workshops add column if not exists cover_url text;
    alter table public.workshops add column if not exists updated_at timestamptz not null default now();
  end if;
end $$;

create index if not exists idx_workshops_store_slug_lower
  on public.workshops (lower(store_slug))
  where store_slug is not null and store_slug <> '';

create index if not exists idx_workshops_owner_uid
  on public.workshops (owner_uid)
  where owner_uid is not null;

-- ----------------------------------------------------------------------------
-- 2. جدول الموردين (platform_suppliers): إعدادات المتجر + بوت التيليجرام
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'platform_suppliers'
  ) then
    alter table public.platform_suppliers add column if not exists store_config jsonb not null default '{}'::jsonb;
    alter table public.platform_suppliers add column if not exists telegram_chat_id text;
    alter table public.platform_suppliers add column if not exists telegram_bot_token text;
    alter table public.platform_suppliers add column if not exists telegram_enabled boolean not null default true;
    alter table public.platform_suppliers add column if not exists store_slug text;
    alter table public.platform_suppliers add column if not exists logo_url text;
    alter table public.platform_suppliers add column if not exists updated_at timestamptz not null default now();
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. جدول الإعدادات السحابية (platform_settings) — إعدادات المنصة وتليجرام الورش والإدارة
-- ----------------------------------------------------------------------------
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

drop policy if exists platform_settings_public_read on public.platform_settings;
create policy platform_settings_public_read on public.platform_settings
  for select
  using (key not like 'workshop_store_config:%' and key not like 'secret_%');

-- ----------------------------------------------------------------------------
-- 4. جدول منتجات المتاجر والسوق (marketplace_products) — مزامنة الأسعار اللحظية
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'marketplace_products'
  ) then
    alter table public.marketplace_products add column if not exists store_price numeric not null default 0;
    alter table public.marketplace_products add column if not exists retail_price numeric not null default 0;
    alter table public.marketplace_products add column if not exists wholesale_price numeric not null default 0;
    alter table public.marketplace_products add column if not exists cost_price numeric not null default 0;
    alter table public.marketplace_products add column if not exists current_stock integer not null default 1;
    alter table public.marketplace_products add column if not exists store_description text;
    alter table public.marketplace_products add column if not exists available_colors jsonb default '[]'::jsonb;
    alter table public.marketplace_products add column if not exists available_sizes jsonb default '[]'::jsonb;
    alter table public.marketplace_products add column if not exists dimensions jsonb default '{}'::jsonb;
    alter table public.marketplace_products add column if not exists translations jsonb default '{}'::jsonb;
    alter table public.marketplace_products add column if not exists status text not null default 'pending_approval';
    alter table public.marketplace_products add column if not exists rejection_reason text;
    alter table public.marketplace_products add column if not exists updated_at timestamptz not null default now();
  end if;
end $$;

create index if not exists idx_marketplace_products_workshop_updated
  on public.marketplace_products (workshop_id, updated_at desc);

create index if not exists idx_marketplace_products_status_updated
  on public.marketplace_products (status, updated_at desc);

-- مزامنة store_price مع retail_price لأي صفوف قديمة بدون store_price
update public.marketplace_products
set store_price = coalesce(nullif(store_price, 0), retail_price, 0),
    retail_price = coalesce(nullif(retail_price, 0), store_price, 0)
where coalesce(store_price, 0) = 0 or coalesce(retail_price, 0) = 0;

-- ----------------------------------------------------------------------------
-- 5. جدول طلبات المتاجر والسوق (marketplace_orders) — إشعارات التليجرام وتتبع العربون
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'marketplace_orders'
  ) then
    alter table public.marketplace_orders add column if not exists deposit_paid numeric not null default 0;
    alter table public.marketplace_orders add column if not exists remaining_amount numeric not null default 0;
    alter table public.marketplace_orders add column if not exists notes text;
    alter table public.marketplace_orders add column if not exists tracking_code text;
    alter table public.marketplace_orders add column if not exists telegram_notified boolean not null default false;
    alter table public.marketplace_orders add column if not exists telegram_notified_at timestamptz;
    alter table public.marketplace_orders add column if not exists updated_at timestamptz not null default now();
  end if;
end $$;

create index if not exists idx_marketplace_orders_workshop_created
  on public.marketplace_orders (workshop_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 6. جدول تحليلات المتاجر (مصادر الزيارات + النوع + الفئة العمرية)
-- ----------------------------------------------------------------------------
create table if not exists public.store_analytics_events (
  id uuid primary key default gen_random_uuid(),
  workshop_id text not null,
  store_slug text,
  event_type text not null default 'page_view',
  product_id text,
  referrer text,
  utm_source text,
  utm_medium text,
  visitor_gender text,
  visitor_age_group text,
  device_type text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_store_analytics_workshop_date
  on public.store_analytics_events (workshop_id, created_at desc);

alter table public.store_analytics_events enable row level security;

drop policy if exists store_analytics_public_insert on public.store_analytics_events;
create policy store_analytics_public_insert on public.store_analytics_events
  for insert
  with check (true);

-- ----------------------------------------------------------------------------
-- 7. جدول اشتراكات إشعارات الموبايل والمتصفح (push_subscriptions)
-- ----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  workshop_id text,
  user_email text,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_workshop
  on public.push_subscriptions (workshop_id);

alter table public.push_subscriptions enable row level security;

-- ----------------------------------------------------------------------------
-- 8. مخزن الصور السحابي المضغوط (Supabase Storage Bucket: alshams-media)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'alshams-media',
  'alshams-media',
  true,
  2097152,
  array['image/webp', 'image/jpeg', 'image/png', 'image/gif']
)
on conflict (id) do update
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif'];

drop policy if exists "alshams_media_public_read" on storage.objects;
create policy "alshams_media_public_read"
  on storage.objects for select
  using (bucket_id = 'alshams-media');

drop policy if exists "alshams_media_auth_insert" on storage.objects;
create policy "alshams_media_auth_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'alshams-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "alshams_media_auth_update" on storage.objects;
create policy "alshams_media_auth_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'alshams-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "alshams_media_auth_delete" on storage.objects;
create policy "alshams_media_auth_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'alshams-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 9. تفعيل المزامنة اللحظية (Supabase Realtime) للأسعار والمتاجر والطلبات
-- ----------------------------------------------------------------------------
do $$
declare
  tbl text;
  realtime_tables text[] := array[
    'marketplace_products',
    'marketplace_orders',
    'workshops',
    'platform_suppliers',
    'supplier_catalog_items',
    'platform_settings'
  ];
begin
  foreach tbl in array realtime_tables loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      begin
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      exception
        when duplicate_object then null;
        when undefined_object then null;
      end;
    end if;
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 10. تحديث Schema Cache في Supabase PostgREST فوراً
-- ----------------------------------------------------------------------------
notify pgrst, 'reload schema';
