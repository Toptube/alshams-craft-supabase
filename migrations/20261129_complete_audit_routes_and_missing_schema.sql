-- ============================================================================
-- منظومة الشمساوية — حزمة التحديث الشامل لقاعدة البيانات (Audit & Routes Sync)
-- التاريخ: 2026-11-29
-- آمن للتشغيل أكثر من مرة (100% Idempotent) في Supabase Dashboard > SQL Editor
-- ============================================================================
-- يحتوي هذا الملف على:
-- 1) الجداول الأربعة الناقصة في قاعدة البيانات الحية (منظومة شموسة للرعاية واليوميات وبحوث العمليات):
--    - public.daily_journals
--    - public.personal_care_events
--    - public.or_recommendations
--    - public.humanitarian_alerts
--    + دالة RPC لرادار السوبر أدمن get_superadmin_market_radar()
-- 2) أعمدة وفهارس الروابط الفرعية المستقلة لكل عميل وفنان ومورد وتتبع الطلبات:
--    - public.customers.portal_slug (+ توليد تلقائي وتعبئة للعملاء الحاليين)
--    - public.marketplace_orders.tracking_code (+ توليد تلقائي وتعبئة للطلبات الحالية)
--    - ضمان فهارس store_slug الفريدة على workshops و platform_suppliers
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. دوال مساعدة لصلاحيات السوبر أدمن وملكية الورشة
-- ----------------------------------------------------------------------------
create or replace function public.is_shamousa_superadmin()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  jwt_email text;
  is_admin_profile boolean := false;
begin
  jwt_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  if jwt_email in ('hmb.top.tube@gmail.com', 'hmb.top.tupe@gmail.com') then
    return true;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'profiles'
  ) then
    execute 'select exists(select 1 from public.profiles where id = auth.uid() and lower(coalesce(role, '''')) in (''admin'', ''superadmin''))'
      into is_admin_profile;
    if is_admin_profile then
      return true;
    end if;
  end if;

  return false;
end;
$$;

create or replace function public.owns_shamousa_tenant(target_tenant text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid_text text;
  owns_ws boolean := false;
begin
  if auth.uid() is null or target_tenant is null then
    return false;
  end if;
  uid_text := auth.uid()::text;
  if target_tenant = uid_text then
    return true;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'workshops'
  ) then
    execute 'select exists(select 1 from public.workshops where id::text = $1 and (owner_uid::text = $2 or id::text = $2))'
      into owns_ws using target_tenant, uid_text;
    if owns_ws then
      return true;
    end if;
  end if;

  return false;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. استكمال أعمدة profiles و workshops المطلوبة لمنظومة الرعاية والفضفضة
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='profiles') then
    alter table public.profiles add column if not exists last_active_at timestamptz default now();
    alter table public.profiles add column if not exists fadfada_time time default '21:00:00';
    alter table public.profiles add column if not exists weekly_review_day text default 'friday';
    alter table public.profiles add column if not exists protection_mode boolean not null default false;
  end if;

  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='workshops') then
    alter table public.workshops add column if not exists last_active_at timestamptz default now();
    alter table public.workshops add column if not exists fadfada_time time default '21:00:00';
    alter table public.workshops add column if not exists weekly_review_day text default 'friday';
    alter table public.workshops add column if not exists protection_mode boolean not null default false;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. الجداول الأربعة الناقصة في Supabase الحية
-- ----------------------------------------------------------------------------
create table if not exists public.daily_journals (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  mood_color text not null default 'blue_calm'
    check (mood_color in ('blue_calm', 'green_flow', 'gold_solution', 'coral_friction', 'purple_care')),
  mood_score integer not null default 70 check (mood_score between 1 and 100),
  raw_text text not null,
  extracted_tags text[] not null default '{}',
  challenges text[] not null default '{}',
  sales_note text,
  ai_reply text,
  created_at timestamptz not null default now()
);

create index if not exists idx_daily_journals_tenant_date
  on public.daily_journals (tenant_id, created_at desc);

alter table public.daily_journals enable row level security;

drop policy if exists daily_journals_owner_select on public.daily_journals;
create policy daily_journals_owner_select on public.daily_journals
  for select using (public.owns_shamousa_tenant(tenant_id));

drop policy if exists daily_journals_owner_insert on public.daily_journals;
create policy daily_journals_owner_insert on public.daily_journals
  for insert with check (public.owns_shamousa_tenant(tenant_id));

drop policy if exists daily_journals_owner_update on public.daily_journals;
create policy daily_journals_owner_update on public.daily_journals
  for update using (public.owns_shamousa_tenant(tenant_id))
  with check (public.owns_shamousa_tenant(tenant_id));

drop policy if exists daily_journals_owner_delete on public.daily_journals;
create policy daily_journals_owner_delete on public.daily_journals
  for delete using (public.owns_shamousa_tenant(tenant_id));

create table if not exists public.personal_care_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  person_name text not null,
  event_type text not null default 'health_visit',
  event_time timestamptz not null,
  reminder_sent boolean not null default false,
  followup_sent boolean not null default false,
  notes text,
  status text not null default 'upcoming' check (status in ('upcoming', 'reminded', 'followed_up', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_personal_care_tenant_time
  on public.personal_care_events (tenant_id, event_time asc);

alter table public.personal_care_events enable row level security;

drop policy if exists personal_care_owner_all on public.personal_care_events;
create policy personal_care_owner_all on public.personal_care_events
  for all using (public.owns_shamousa_tenant(tenant_id))
  with check (public.owns_shamousa_tenant(tenant_id));

create table if not exists public.or_recommendations (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  recommendation_type text not null
    check (recommendation_type in ('operational', 'marketing', 'crm_retarget', 'churn_diagnosis')),
  title text not null,
  description text not null,
  action_payload jsonb not null default '{}'::jsonb,
  target_customer_name text,
  target_customer_phone text,
  suggested_whatsapp_msg text,
  impact_score integer not null default 75 check (impact_score between 1 and 100),
  status text not null default 'pending' check (status in ('pending', 'applied', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_or_recommendations_tenant_type
  on public.or_recommendations (tenant_id, recommendation_type, status, created_at desc);

alter table public.or_recommendations enable row level security;

drop policy if exists or_recommendations_owner_all on public.or_recommendations;
create policy or_recommendations_owner_all on public.or_recommendations
  for all using (public.owns_shamousa_tenant(tenant_id))
  with check (public.owns_shamousa_tenant(tenant_id));

create table if not exists public.humanitarian_alerts (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  user_name text not null,
  workshop_name text,
  phone text,
  alert_summary text not null,
  severity text not null default 'high' check (severity in ('medium', 'high', 'critical')),
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_humanitarian_alerts_status_date
  on public.humanitarian_alerts (status, created_at desc);

alter table public.humanitarian_alerts enable row level security;

drop policy if exists humanitarian_alerts_silent_insert on public.humanitarian_alerts;
create policy humanitarian_alerts_silent_insert on public.humanitarian_alerts
  for insert with check (public.owns_shamousa_tenant(tenant_id));

drop policy if exists humanitarian_alerts_superadmin_select on public.humanitarian_alerts;
create policy humanitarian_alerts_superadmin_select on public.humanitarian_alerts
  for select using (public.is_shamousa_superadmin());

drop policy if exists humanitarian_alerts_superadmin_update on public.humanitarian_alerts;
create policy humanitarian_alerts_superadmin_update on public.humanitarian_alerts
  for update using (public.is_shamousa_superadmin())
  with check (public.is_shamousa_superadmin());

-- دالة رادار السوق المجهول للسوبر أدمن
create or replace function public.get_superadmin_market_radar()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  mood_distribution jsonb := '[]'::jsonb;
  top_challenges jsonb := '[]'::jsonb;
  churn_causes jsonb := '[]'::jsonb;
  total_journals integer := 0;
  total_recs integer := 0;
begin
  if not public.is_shamousa_superadmin() then
    raise exception 'Unauthorized: Super Admin access required';
  end if;

  select count(*) into total_journals from public.daily_journals;
  select count(*) into total_recs from public.or_recommendations;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into mood_distribution
  from (
    select mood_color, count(*)::int as total_entries, round(avg(mood_score))::int as avg_score
    from public.daily_journals
    where created_at >= now() - interval '30 days'
    group by mood_color
    order by total_entries desc
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into top_challenges
  from (
    select tag as challenge, count(*)::int as mentions
    from public.daily_journals, unnest(extracted_tags) as tag
    where created_at >= now() - interval '30 days'
    group by tag
    order by mentions desc
    limit 8
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into churn_causes
  from (
    select coalesce(action_payload ->> 'axis', recommendation_type) as axis,
           count(*)::int as cases_count,
           round(avg(impact_score))::int as avg_impact
    from public.or_recommendations
    where created_at >= now() - interval '45 days'
    group by 1
    order by cases_count desc
    limit 6
  ) t;

  return jsonb_build_object(
    'anonymized', true,
    'generated_at', now(),
    'summary', jsonb_build_object('journals_30d', total_journals, 'or_recommendations_total', total_recs),
    'mood_distribution', mood_distribution,
    'top_challenges', top_challenges,
    'churn_causes', churn_causes
  );
end;
$$;

grant execute on function public.get_superadmin_market_radar() to authenticated;

-- ----------------------------------------------------------------------------
-- 4. الروابط الفرعية الخاصة لكل عميل (/c/:slug) وتتبع الطلبات (tracking_code)
-- ----------------------------------------------------------------------------
alter table public.customers
  add column if not exists portal_slug text;

create unique index if not exists uidx_customers_portal_slug
  on public.customers (lower(portal_slug))
  where portal_slug is not null and portal_slug <> '';

create or replace function public.ensure_customer_portal_slug()
returns trigger
language plpgsql
as $$
declare
  base_slug text;
  short_suffix text;
begin
  if new.portal_slug is null or btrim(new.portal_slug) = '' then
    base_slug := lower(regexp_replace(coalesce(new.name, 'client'), '[^a-zA-Z0-9\u0621-\u064A]+', '-', 'g'));
    base_slug := btrim(base_slug, '-');
    if base_slug = '' then
      base_slug := 'client';
    end if;
    short_suffix := lower(substr(replace(coalesce(new.id::text, gen_random_uuid()::text), '-', ''), 1, 6));
    new.portal_slug := base_slug || '-' || short_suffix;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_customers_portal_slug on public.customers;
create trigger trg_customers_portal_slug
  before insert or update on public.customers
  for each row execute function public.ensure_customer_portal_slug();

-- تعبئة الروابط الفرعية تلقائياً لكل العملاء المسجلين مسبقاً
update public.customers
set portal_slug =
  coalesce(
    nullif(btrim(lower(regexp_replace(coalesce(name, 'client'), '[^a-zA-Z0-9\u0621-\u064A]+', '-', 'g')), '-'), ''),
    'client'
  ) || '-' || lower(substr(replace(id::text, '-', ''), 1, 6))
where portal_slug is null or btrim(portal_slug) = '';

-- عمود كود تتبع الطلبات في marketplace_orders
alter table public.marketplace_orders
  add column if not exists tracking_code text;

create unique index if not exists uidx_marketplace_orders_tracking_code
  on public.marketplace_orders (upper(tracking_code))
  where tracking_code is not null and tracking_code <> '';

create or replace function public.ensure_marketplace_order_tracking_code()
returns trigger
language plpgsql
as $$
begin
  if new.tracking_code is null or btrim(new.tracking_code) = '' then
    new.tracking_code := 'SHM-' || upper(substr(replace(coalesce(new.id::text, gen_random_uuid()::text), '-', ''), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists trg_marketplace_orders_tracking_code on public.marketplace_orders;
create trigger trg_marketplace_orders_tracking_code
  before insert or update on public.marketplace_orders
  for each row execute function public.ensure_marketplace_order_tracking_code();

update public.marketplace_orders
set tracking_code = 'SHM-' || upper(substr(replace(id::text, '-', ''), 1, 8))
where tracking_code is null or btrim(tracking_code) = '';

-- ضمان فهارس سريعة لروابط الورش والموردين
create index if not exists idx_workshops_store_slug_lower
  on public.workshops (lower(store_slug))
  where store_slug is not null;

create index if not exists idx_platform_suppliers_store_slug_lower
  on public.platform_suppliers (lower(store_slug))
  where store_slug is not null;
