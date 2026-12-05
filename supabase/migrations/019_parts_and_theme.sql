-- =========================================================
--  Привычки по частям в день (чистить зубы утром и вечером)
--  и оформление приложения темой.
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

-- сколько раз за день нужно сделать привычку. 1 — как было раньше
alter table public.habits
  add column if not exists parts_per_day int not null default 1
  check (parts_per_day between 1 and 6);

-- сколько частей уже сделано в этот день. Строка есть = сделана хотя бы одна
alter table public.checkins
  add column if not exists parts int not null default 1
  check (parts between 1 and 6);

-- оформление: null — по сезону, иначе идентификатор темы из src/lib/themes.js
alter table public.profiles
  add column if not exists theme text;
