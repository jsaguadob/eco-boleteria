// Esquema de PostgreSQL. Se aplica al arrancar y es idempotente (if not exists / add column if not exists),
// así una base creada con una versión anterior se actualiza sola.
// Los CHECK repiten las reglas de negocio para que la base de datos tampoco acepte datos inválidos.
export const ESQUEMA_SQL = `
create table if not exists operadores (
  usuario     text primary key,
  clave_hash  text not null,
  nombre      text not null
);

create table if not exists eventos (
  id       text primary key,
  artista  text not null,
  titulo   text not null,
  lugar    text not null,
  ciudad   text not null,
  fecha    timestamptz not null,
  precio   integer not null check (precio > 0),
  aforo    integer not null check (aforo > 0),
  paleta   text not null
);

create table if not exists clientes (
  cedula     text primary key check (cedula ~ '^[1-9][0-9]{5,9}$'),
  nombre     text not null,
  apellido   text not null,
  creado_en  timestamptz not null default now()
);

-- Cuenta propia de un cliente: una por cédula.
create table if not exists cuentas (
  usuario     text primary key check (usuario ~ '^[a-z0-9._]{4,20}$'),
  clave_hash  text not null,
  cedula      text not null unique references clientes(cedula),
  creada_en   timestamptz not null default now()
);

-- Reserva de sillas/boletas por 15 minutos mientras se paga.
create table if not exists reservas (
  id         text primary key,
  evento_id  text not null references eventos(id),
  zona       text not null check (zona in ('palco', 'premium', 'preferencial', 'general')),
  cantidad   integer not null constraint reservas_cantidad_check check (cantidad between 1 and 4),
  cedula     text not null references clientes(cedula),
  actor      text not null,
  rol        text not null check (rol in ('operario', 'cliente')),
  estado     text not null default 'activa' check (estado in ('activa', 'confirmada', 'cancelada', 'vencida')),
  creada_en  timestamptz not null default now(),
  expira_en  timestamptz not null
);
-- Palco completo = 4 boletas: se amplía el límite de bases creadas con la versión anterior (1..3).
alter table reservas drop constraint if exists reservas_cantidad_check;
alter table reservas add constraint reservas_cantidad_check check (cantidad between 1 and 4);
create index if not exists reservas_activas_idx on reservas (evento_id, zona) where estado = 'activa';
create index if not exists reservas_cedula_idx on reservas (cedula) where estado = 'activa';

create table if not exists compras (
  id           serial primary key,
  cedula       text not null references clientes(cedula),
  evento_id    text not null references eventos(id),
  cantidad     integer not null constraint compras_cantidad_check check (cantidad between 1 and 4),
  metodo_pago  text not null check (metodo_pago in ('debito', 'credito', 'punto_fisico')),
  total        integer not null,
  operador     text not null,
  creada_en    timestamptz not null default now()
);
alter table compras drop constraint if exists compras_operador_fkey;
alter table compras drop constraint if exists compras_cantidad_check;
alter table compras add constraint compras_cantidad_check check (cantidad between 1 and 4);
alter table compras add column if not exists zona text not null default 'general';
alter table compras add column if not exists canal text not null default 'taquilla';
alter table compras add column if not exists reserva_id text references reservas(id);
create index if not exists compras_cedula_idx on compras (cedula);
create index if not exists compras_evento_idx on compras (evento_id, zona);

-- Silla numerada apartada por una reserva activa o vendida (reserva confirmada).
create table if not exists sillas (
  evento_id   text not null references eventos(id),
  silla       text not null,
  reserva_id  text not null references reservas(id),
  primary key (evento_id, silla)
);

create table if not exists boletas (
  codigo     text primary key,
  compra_id  integer not null references compras(id) on delete cascade
);
alter table boletas add column if not exists silla text;
create index if not exists boletas_compra_idx on boletas (compra_id);
`;
