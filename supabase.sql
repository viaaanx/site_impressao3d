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
-- Catálogo público (/catalogo). Visitante sem login só lê peça publicada de loja aberta, e só as colunas liberadas abaixo.
create table if not exists public.loja (
  slug text primary key check (slug ~ '^[a-z0-9-]{3,40}$'),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  nome text not null check (length(nome) between 1 and 60), frase text not null default '' check (length(frase) <= 160),
  whatsapp text not null default '' check (whatsapp ~ '^[0-9]{0,15}$'), instagram text not null default '' check (instagram ~ '^[A-Za-z0-9._]{0,30}$'),
  aberta boolean not null default true
);
create table if not exists public.vitrine (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  loja text not null references public.loja (slug) on delete cascade,
  nome text not null check (length(nome) between 1 and 60), descricao text not null default '' check (length(descricao) <= 600),
  preco numeric(10, 2) check (preco > 0), categoria text not null default '' check (length(categoria) <= 30), tamanho text not null default '' check (length(tamanho) <= 60),
  cores jsonb not null default '[]' check (jsonb_typeof(cores) = 'array' and length(cores::text) < 3000),
  fotos text[] not null default '{}' check (coalesce(array_length(fotos, 1), 0) <= 6),
  pronta boolean not null default false, pode_vender boolean not null default false, publicado boolean not null default false,
  ordem int not null default 0, criado timestamptz not null default now(),
  check (not publicado or (pode_vender and array_length(fotos, 1) > 0))
);
create index if not exists vitrine_loja on public.vitrine (loja, ordem);
create index if not exists vitrine_dono on public.vitrine (user_id);
alter table public.loja enable row level security;
alter table public.vitrine enable row level security;
revoke all on public.loja, public.vitrine from anon, authenticated;
grant select, insert, update on public.loja to authenticated;
grant select, insert, update, delete on public.vitrine to authenticated;
grant select (slug, nome, frase, whatsapp, instagram, aberta) on public.loja to anon;
grant select (id, loja, nome, descricao, preco, categoria, tamanho, cores, fotos, pronta, publicado, ordem, criado) on public.vitrine to anon;
drop policy if exists "so o dono" on public.loja;
create policy "so o dono" on public.loja for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "visitante" on public.loja;
create policy "visitante" on public.loja for select to anon using (aberta);
drop policy if exists "so o dono" on public.vitrine;
create policy "so o dono" on public.vitrine for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.loja l where l.slug = loja and l.user_id = (select auth.uid())));
drop policy if exists "visitante" on public.vitrine;
create policy "visitante" on public.vitrine for select to anon using (publicado and exists (select 1 from public.loja l where l.slug = loja and l.aberta));
-- Fotos do catálogo: abertas para quem tem o endereço. Só o dono da loja envia, lista e apaga.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('vitrine', 'vitrine', true, 1048576, array['image/jpeg']) on conflict (id) do nothing;
drop policy if exists "fotos do dono" on storage.objects;
create policy "fotos do dono" on storage.objects for all to authenticated
  using (bucket_id = 'vitrine' and exists (select 1 from public.loja l where l.user_id = (select auth.uid()) and l.slug = (storage.foldername(name))[1]))
  with check (bucket_id = 'vitrine' and exists (select 1 from public.loja l where l.user_id = (select auth.uid()) and l.slug = (storage.foldername(name))[1]));
