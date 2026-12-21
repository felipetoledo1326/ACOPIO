-- Jornada: esquema inicial.
-- Supervisores anotan sus tareas del día; la jefatura las lee.
-- Nada se borra de verdad: borrar marca la tarea y cada cambio queda en tareas_historial.

-- ---------- Perfiles ----------
create table if not exists public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null,
  rol text not null default 'supervisor' check (rol in ('supervisor', 'jefe')),
  creado_en timestamptz not null default now()
);

create or replace function public.es_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'jefe');
$$;

-- ---------- Tareas ----------
create table if not exists public.tareas (
  id uuid primary key,
  supervisor_id uuid not null references public.perfiles (id),
  fecha date not null,
  desde time not null,
  hasta time not null,
  titulo text not null check (length(trim(titulo)) between 1 and 140),
  nota text not null default '' check (length(nota) <= 500),
  creada_en timestamptz not null,          -- hora del teléfono al crearla
  editada_en timestamptz not null,         -- hora del teléfono en el último cambio
  recibida_en timestamptz not null default now(),  -- hora del servidor, no la puede cambiar el teléfono
  borrada boolean not null default false,
  version int not null default 1,
  check (hasta >= desde)
);
create index if not exists tareas_fecha_idx on public.tareas (fecha);
create index if not exists tareas_supervisor_fecha_idx on public.tareas (supervisor_id, fecha);

-- ---------- Historial (solo se agrega) ----------
create table if not exists public.tareas_historial (
  id bigint generated always as identity primary key,
  tarea_id uuid not null references public.tareas (id),
  accion text not null check (accion in ('creada', 'editada', 'borrada', 'restaurada')),
  antes jsonb,
  despues jsonb not null,
  autor uuid default auth.uid(),
  en timestamptz not null default now()
);
create index if not exists tareas_historial_tarea_idx on public.tareas_historial (tarea_id);

create or replace function public.tareas_registrar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.recibida_en := now();
    new.version := 1;
    return new; -- el historial de creación lo escribe tareas_creada (AFTER INSERT), que no corre si el upsert termina en update

  end if;
  -- el teléfono no puede cambiar quién es el dueño ni la hora de recepción
  new.supervisor_id := old.supervisor_id;
  new.recibida_en := old.recibida_en;
  new.creada_en := old.creada_en;
  if (to_jsonb(new) - 'version' - 'editada_en') = (to_jsonb(old) - 'version' - 'editada_en') then
    return old; -- reintento sin cambios: no se ensucia el historial
  end if;
  new.version := old.version + 1;
  insert into tareas_historial (tarea_id, accion, antes, despues)
  values (
    new.id,
    case when new.borrada and not old.borrada then 'borrada'
         when old.borrada and not new.borrada then 'restaurada'
         else 'editada' end,
    to_jsonb(old), to_jsonb(new)
  );
  return new;
end $$;

create or replace function public.tareas_creada() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into tareas_historial (tarea_id, accion, despues) values (new.id, 'creada', to_jsonb(new));
  return null;
end $$;

drop trigger if exists tareas_creada on public.tareas;
create trigger tareas_creada after insert on public.tareas
for each row execute function public.tareas_creada();

drop trigger if exists tareas_registrar on public.tareas;
create trigger tareas_registrar before insert or update on public.tareas
for each row execute function public.tareas_registrar();

-- ---------- Permisos ----------
alter table public.perfiles enable row level security;
alter table public.tareas enable row level security;
alter table public.tareas_historial enable row level security;

drop policy if exists perfiles_leer on public.perfiles;
create policy perfiles_leer on public.perfiles for select
  using (id = auth.uid() or public.es_jefe());

-- Supervisor: ve, crea y edita solo lo suyo. Jefe: solo lee. Nadie borra filas.
drop policy if exists tareas_leer on public.tareas;
create policy tareas_leer on public.tareas for select
  using (supervisor_id = auth.uid() or public.es_jefe());

drop policy if exists tareas_crear on public.tareas;
create policy tareas_crear on public.tareas for insert
  with check (supervisor_id = auth.uid());

drop policy if exists tareas_editar on public.tareas;
create policy tareas_editar on public.tareas for update
  using (supervisor_id = auth.uid()) with check (supervisor_id = auth.uid());

drop policy if exists historial_leer on public.tareas_historial;
create policy historial_leer on public.tareas_historial for select
  using (public.es_jefe());
