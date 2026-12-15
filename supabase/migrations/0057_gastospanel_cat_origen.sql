-- Panel · Gastos: clase del gasto y de dónde salió el dinero ('' = cuenta del negocio, 'bolsillo' = de Vic)
alter table public."GastosPanel"
  add column if not exists cat text not null default '',
  add column if not exists origen text not null default '';
