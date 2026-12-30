-- Rode no SQL Editor do Supabase. Pode rodar de novo sem perder dados.
create table if not exists public.dados (
  user_id uuid primary key references auth.users (id) on delete cascade,
  doc jsonb not null
);
create table if not exists public.impressora (
  user_id uuid primary key references auth.users (id) on delete cascade,
  estado jsonb, visto timestamptz not null default now()
);
create table if not exists public.impressoes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null, nome text, inicio timestamptz not null, fim timestamptz, situacao text, pct int,
  primary key (user_id, id)
);
alter table public.impressoes add column if not exists uso jsonb; -- quanto cada rolo participou
alter table public.impressoes add column if not exists arq jsonb; -- peso e tempo lidos do arquivo na impressora
do $$ declare t text; begin
  foreach t in array array['dados', 'impressora', 'impressoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop policy if exists "so o dono" on public.%I', t);
    execute format('create policy "so o dono" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
-- Avisos e aparelhos que recebem notificação. O envio é da função supabase/functions/avisos.
create table if not exists public.avisos (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null, tipo text not null, titulo text not null, texto text not null default '', criado timestamptz not null default now(),
  primary key (user_id, id)
);
create table if not exists public.aparelhos (
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null, p256dh text not null, auth text not null, prefs jsonb not null default '{}', criado timestamptz not null default now(),
  primary key (user_id, endpoint)
);
create table if not exists public.avisos_chave (id int primary key default 1 check (id = 1), publica text not null, privada jsonb not null);
alter table public.avisos_chave enable row level security;
revoke all on public.avisos_chave from anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['avisos', 'aparelhos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "so o dono" on public.%I', t);
    execute format('create policy "so o dono" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
grant select, insert, update, delete on public.avisos, public.aparelhos, public.avisos_chave to service_role;
-- Arquivos .3mf: cada conta só acessa a própria pasta.
insert into storage.buckets (id, name, public) values ('modelos', 'modelos', false) on conflict (id) do nothing;
drop policy if exists "modelos do dono" on storage.objects;
create policy "modelos do dono" on storage.objects for all to authenticated
  using (bucket_id = 'modelos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'modelos' and (storage.foldername(name))[1] = (select auth.uid())::text);
