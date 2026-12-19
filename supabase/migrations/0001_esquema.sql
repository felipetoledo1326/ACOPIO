-- Acopio: esquema inicial
-- Ejecutar en Supabase (SQL Editor) o con `supabase db push`.
-- Principio: nada se borra. Los retiros se corrigen con versión + evento en el historial.

create extension if not exists pgcrypto;

-- Perfiles: rol de cada usuario (operador, supervisor, admin)
create table if not exists perfiles (
  id uuid primary key references auth.users on delete cascade,
  nombre text not null default '',
  rol text not null default 'operador' check (rol in ('operador', 'supervisor', 'admin')),
  creado_en timestamptz not null default now()
);

create or replace function es_rol(roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = any(roles));
$$;

-- Crea el perfil automáticamente al crear un usuario
create or replace function nuevo_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, nombre) values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)))
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users for each row execute function nuevo_perfil();

-- Catálogo
create table if not exists puntos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  direccion text not null default '',
  comuna text not null default '',
  materiales text[] not null default '{}',
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

-- Ruta del día: qué puntos visita cada camión y en qué orden
create table if not exists paradas (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  punto_id uuid not null references puntos,
  orden int not null default 0,
  operador text not null default '',
  camion text not null default ''
);
create index if not exists paradas_fecha on paradas (fecha);

-- Retiros e incidencias. El id lo genera el teléfono (permite reintentar sin duplicar).
create table if not exists retiros (
  id uuid primary key,
  punto_id uuid not null references puntos,
  parada_id uuid,
  tipo text not null check (tipo in ('retiro', 'incidencia')),
  material text,
  cantidad numeric(10, 1) check (cantidad is null or cantidad >= 0),
  unidad text not null default 'kg',
  incidencia text,
  nota text,
  operador text not null default '',
  camion text not null default '',
  capturado_en timestamptz not null,              -- hora del teléfono
  recibido_en timestamptz not null default now(), -- hora del servidor (no la fija el cliente)
  estado text not null default 'por_validar' check (estado in ('por_validar', 'validado', 'incidencia')),
  version int not null default 1,
  creado_por uuid default auth.uid() references auth.users,
  constraint retiro_completo check (
    (tipo = 'retiro' and material is not null and cantidad is not null) or
    (tipo = 'incidencia' and incidencia is not null)
  )
);
create index if not exists retiros_capturado on retiros (capturado_en);
create index if not exists retiros_punto on retiros (punto_id, capturado_en);

-- recibido_en y creado_por los decide el servidor, nunca el teléfono
create or replace function proteger_retiro() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.recibido_en := now();
    new.creado_por := auth.uid();
  else
    new.recibido_en := old.recibido_en;
    new.creado_por := old.creado_por;
    new.capturado_en := old.capturado_en;
    if new.version < old.version then
      raise exception 'Versión antigua: el registro ya fue modificado';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists retiros_proteger on retiros;
create trigger retiros_proteger before insert or update on retiros for each row execute function proteger_retiro();

-- Fotos: el archivo vive en Storage (bucket "fotos"); aquí la huella para probar que no cambió
create table if not exists fotos (
  id uuid primary key,
  retiro_id uuid not null references retiros on delete restrict,
  path text not null,
  hash text not null,
  tomada_en timestamptz,
  recibido_en timestamptz not null default now()
);
create index if not exists fotos_retiro on fotos (retiro_id);

-- Historial: solo se agrega
create table if not exists eventos (
  id uuid primary key,
  retiro_id uuid not null references retiros on delete restrict,
  tipo text not null check (tipo in ('creado', 'sincronizado', 'validado', 'corregido', 'incidencia')),
  detalle text not null default '',
  autor text not null default '',
  en timestamptz not null,
  antes jsonb,
  despues jsonb,
  recibido_en timestamptz not null default now(),
  usuario uuid default auth.uid()
);
create index if not exists eventos_retiro on eventos (retiro_id);

-- ---------- Seguridad (Row Level Security) ----------
alter table perfiles enable row level security;
alter table puntos enable row level security;
alter table paradas enable row level security;
alter table retiros enable row level security;
alter table fotos enable row level security;
alter table eventos enable row level security;

-- Todo usuario con sesión lee el catálogo; solo admin lo cambia
create policy "perfil propio" on perfiles for select to authenticated using (id = auth.uid() or es_rol(array['supervisor','admin']));
create policy "leer puntos" on puntos for select to authenticated using (true);
create policy "admin puntos" on puntos for all to authenticated using (es_rol(array['admin'])) with check (es_rol(array['admin']));
create policy "leer paradas" on paradas for select to authenticated using (true);
create policy "admin paradas" on paradas for all to authenticated using (es_rol(array['supervisor','admin'])) with check (es_rol(array['supervisor','admin']));

-- Retiros: todos leen; el operador crea y reintenta los suyos; supervisor valida/corrige. Nadie borra.
create policy "leer retiros" on retiros for select to authenticated using (true);
create policy "crear retiros" on retiros for insert to authenticated with check (true);
create policy "editar retiros" on retiros for update to authenticated
  using (creado_por = auth.uid() or es_rol(array['supervisor','admin']))
  with check (true);

create policy "leer fotos" on fotos for select to authenticated using (true);
create policy "crear fotos" on fotos for insert to authenticated with check (true);
create policy "reintentar fotos" on fotos for update to authenticated using (true) with check (true);

create policy "leer eventos" on eventos for select to authenticated using (true);
create policy "crear eventos" on eventos for insert to authenticated with check (true);
create policy "reintentar eventos" on eventos for update to authenticated using (usuario = auth.uid()) with check (true);
-- (sin políticas de DELETE: borrar está prohibido para todos)

-- ---------- Storage ----------
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false) on conflict (id) do nothing;
create policy "subir fotos" on storage.objects for insert to authenticated with check (bucket_id = 'fotos');
create policy "reintentar fotos" on storage.objects for update to authenticated using (bucket_id = 'fotos' and owner = auth.uid());
create policy "ver fotos" on storage.objects for select to authenticated using (bucket_id = 'fotos');
