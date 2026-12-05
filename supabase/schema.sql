-- Fahas Pro · فحص — database schema for Supabase
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run once on a new project. The FIRST person to sign up becomes the manager.

create extension if not exists pgcrypto;

-- ───────────── People & roles ─────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text default '',
  email text,
  role text not null default 'technician' check (role in ('technician','manager')),
  created_at timestamptz default now()
);

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'manager')
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          new.email,
          case when exists (select 1 from profiles) then 'technician' else 'manager' end);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.guard_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and not is_manager() then
    raise exception 'Only managers can change roles';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_role();

-- ───────────── Workshop settings (one row) ─────────────
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  workshop text default 'My Workshop',
  phone text default '',
  cur text default 'AED'
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ───────────── Inspections ─────────────
create table if not exists public.inspections (
  id text primary key,
  rev int not null default 0,
  type text not null check (type in ('minor','major')),
  status text not null default 'draft' check (status in ('draft','submitted')),
  progress int default 0,
  step_name text,
  vehicle jsonb default '{}',
  owner jsonb default '{}',
  items jsonb default '{}',
  notes text default '',
  photo_ids text[] default '{}',
  tech_id uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz default now(),
  submitted_at timestamptz,
  updated_at timestamptz default now()
);

create table if not exists public.photos (
  key text primary key,
  inspection_id text references public.inspections(id) on delete cascade,
  data text not null
);

create table if not exists public.approvals (
  inspection_id text primary key references public.inspections(id) on delete cascade,
  rev int not null,
  decision text check (decision in ('approved','returned')),
  comment text default '',
  est jsonb default '{}',
  parts jsonb default '[]',
  decided_by uuid references public.profiles(id),
  decided_at timestamptz default now(),
  completed_at timestamptz
);

-- ───────────── Inventory ─────────────
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact text default '',
  phone text default '',
  email text default '',
  created_at timestamptz default now()
);

create table if not exists public.parts (
  id uuid primary key default gen_random_uuid(),
  sku text default '',
  name text not null,
  category text default 'part' check (category in ('part','fluid','consumable','tyre','battery')),
  unit text default 'pc',
  qty numeric default 0,
  reserved numeric default 0,
  min_qty numeric default 0,
  default_qty numeric default 1,
  cost numeric default 0,
  price numeric default 0,
  supplier_id uuid references public.suppliers(id) on delete set null,
  links text[] default '{}',
  location text default '',
  created_at timestamptz default now()
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  ref text,
  supplier_id uuid references public.suppliers(id) on delete set null,
  status text default 'draft' check (status in ('draft','ordered','received')),
  lines jsonb default '[]',
  created_by uuid default auth.uid(),
  created_at timestamptz default now(),
  received_at timestamptz
);

create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  part_id uuid references public.parts(id) on delete cascade,
  qty numeric not null,
  kind text check (kind in ('in','out','reserve','release','adjust')),
  ref text default '',
  by uuid default auth.uid(),
  at timestamptz default now()
);

-- ───────────── Row-level security ─────────────
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.inspections enable row level security;
alter table public.photos enable row level security;
alter table public.approvals enable row level security;
alter table public.suppliers enable row level security;
alter table public.parts enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.stock_moves enable row level security;

create policy "profiles read" on public.profiles for select to authenticated using (true);
create policy "profiles update" on public.profiles for update to authenticated using (id = auth.uid() or is_manager());

create policy "settings read" on public.settings for select to authenticated using (true);
create policy "settings write" on public.settings for update to authenticated using (is_manager());

create policy "insp read" on public.inspections for select to authenticated using (tech_id = auth.uid() or is_manager());
create policy "insp insert" on public.inspections for insert to authenticated with check (tech_id = auth.uid());
create policy "insp update" on public.inspections for update to authenticated using (tech_id = auth.uid() or is_manager());
create policy "insp delete" on public.inspections for delete to authenticated using (is_manager());

create policy "photo read" on public.photos for select to authenticated
  using (exists (select 1 from inspections i where i.id = inspection_id));
create policy "photo insert" on public.photos for insert to authenticated
  with check (exists (select 1 from inspections i where i.id = inspection_id and i.tech_id = auth.uid()));
create policy "photo update" on public.photos for update to authenticated
  using (exists (select 1 from inspections i where i.id = inspection_id and i.tech_id = auth.uid()));

create policy "appr read" on public.approvals for select to authenticated
  using (exists (select 1 from inspections i where i.id = inspection_id));

create policy "sup read" on public.suppliers for select to authenticated using (true);
create policy "sup ins" on public.suppliers for insert to authenticated with check (is_manager());
create policy "sup upd" on public.suppliers for update to authenticated using (is_manager());
create policy "sup del" on public.suppliers for delete to authenticated using (is_manager());

create policy "parts read" on public.parts for select to authenticated using (true);
create policy "parts ins" on public.parts for insert to authenticated with check (is_manager());
create policy "parts upd" on public.parts for update to authenticated using (is_manager());
create policy "parts del" on public.parts for delete to authenticated using (is_manager());

create policy "po read" on public.purchase_orders for select to authenticated using (true);
create policy "po ins" on public.purchase_orders for insert to authenticated with check (is_manager());
create policy "po upd" on public.purchase_orders for update to authenticated using (is_manager());
create policy "po del" on public.purchase_orders for delete to authenticated using (is_manager());

create policy "moves read" on public.stock_moves for select to authenticated using (true);

-- ───────────── Business actions (run as one transaction each) ─────────────
create or replace function public.decide_inspection(p_id text, p_rev int, p_decision text, p_comment text, p_est jsonb, p_parts jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare l jsonb; q numeric;
begin
  if not is_manager() then raise exception 'Only managers can approve'; end if;
  if p_decision not in ('approved','returned') then raise exception 'Unknown decision'; end if;
  if exists (select 1 from approvals where inspection_id = p_id and decision = 'approved') then
    raise exception 'This inspection is already approved';
  end if;
  insert into approvals (inspection_id, rev, decision, comment, est, parts, decided_by, decided_at)
  values (p_id, p_rev, p_decision, coalesce(p_comment,''), coalesce(p_est,'{}'),
          case when p_decision = 'approved' then coalesce(p_parts,'[]') else '[]' end, auth.uid(), now())
  on conflict (inspection_id) do update set rev = excluded.rev, decision = excluded.decision, comment = excluded.comment,
    est = excluded.est, parts = excluded.parts, decided_by = excluded.decided_by, decided_at = now(), completed_at = null;
  if p_decision = 'approved' then
    for l in select * from jsonb_array_elements(coalesce(p_parts,'[]')) loop
      q := (l->>'qty')::numeric;
      update parts set reserved = reserved + q where id = (l->>'part_id')::uuid;
      insert into stock_moves (part_id, qty, kind, ref) values ((l->>'part_id')::uuid, q, 'reserve', p_id);
    end loop;
  end if;
end $$;

create or replace function public.complete_job(p_id text)
returns void language plpgsql security definer set search_path = public as $$
declare a approvals; l jsonb; q numeric;
begin
  if not is_manager() then raise exception 'Only managers can complete jobs'; end if;
  select * into a from approvals where inspection_id = p_id for update;
  if not found or a.decision <> 'approved' then raise exception 'Inspection is not approved'; end if;
  if a.completed_at is not null then raise exception 'Job already completed'; end if;
  for l in select * from jsonb_array_elements(a.parts) loop
    q := (l->>'qty')::numeric;
    update parts set reserved = greatest(0, reserved - q), qty = qty - q where id = (l->>'part_id')::uuid;
    insert into stock_moves (part_id, qty, kind, ref) values ((l->>'part_id')::uuid, q, 'out', p_id);
  end loop;
  update approvals set completed_at = now() where inspection_id = p_id;
end $$;

create or replace function public.receive_po(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare po purchase_orders; l jsonb;
begin
  if not is_manager() then raise exception 'Only managers can receive stock'; end if;
  select * into po from purchase_orders where id = p_id for update;
  if not found or po.status = 'received' then raise exception 'Order not found or already received'; end if;
  for l in select * from jsonb_array_elements(po.lines) loop
    update parts set qty = qty + (l->>'qty')::numeric,
                     cost = coalesce(nullif(l->>'cost','')::numeric, cost)
    where id = (l->>'part_id')::uuid;
    insert into stock_moves (part_id, qty, kind, ref) values ((l->>'part_id')::uuid, (l->>'qty')::numeric, 'in', coalesce(po.ref, p_id::text));
  end loop;
  update purchase_orders set status = 'received', received_at = now() where id = p_id;
end $$;

create or replace function public.adjust_stock(p_part uuid, p_delta numeric, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_manager() then raise exception 'Only managers can adjust stock'; end if;
  update parts set qty = qty + p_delta where id = p_part;
  insert into stock_moves (part_id, qty, kind, ref) values (p_part, p_delta, 'adjust', coalesce(p_note,''));
end $$;

-- ───────────── Live updates for the manager dashboard ─────────────
alter publication supabase_realtime add table public.inspections, public.approvals, public.profiles,
  public.parts, public.suppliers, public.purchase_orders, public.stock_moves, public.settings;
