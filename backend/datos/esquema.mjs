// Esquema de PostgreSQL. Se aplica al arrancar (idempotente: create ... if not exists).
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

create table if not exists compras (
  id           serial primary key,
  cedula       text not null references clientes(cedula),
  evento_id    text not null references eventos(id),
  cantidad     integer not null check (cantidad between 1 and 3),
  metodo_pago  text not null check (metodo_pago in ('debito', 'credito', 'punto_fisico')),
  total        integer not null,
  operador     text not null references operadores(usuario),
  creada_en    timestamptz not null default now()
);
create index if not exists compras_cedula_idx on compras (cedula);
create index if not exists compras_evento_idx on compras (evento_id);

create table if not exists boletas (
  codigo     text primary key,
  compra_id  integer not null references compras(id) on delete cascade
);
create index if not exists boletas_compra_idx on boletas (compra_id);
`;
