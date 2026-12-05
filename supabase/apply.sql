-- =========================================================
--  НОВОЕ ПОВЕРХ schema.sql: задачи, карта, вишлист, лечение, деньги, тренировки
--  Нужен только при установке с нуля, после schema.sql. Если прошлые
--  миграции уже прогнаны — достаточно последнего файла из
--  supabase/migrations. Повторный запуск безопасен.
--  Миграции 002-005 сюда не входят: они уже учтены в schema.sql и
--  повторный прогон для них не рассчитан.
-- =========================================================

-- =========================================================
--  Задачи: общий список дел на двоих
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  emoji       text not null default '📌',
  color       text not null default 'sky',
  note        text,
  done        boolean not null default false,
  done_at     timestamptz,
  done_by     uuid references public.profiles(id) on delete set null,
  due_date    date,
  due_time    time,
  assignee_id uuid references public.profiles(id) on delete set null,  -- null = общая
  priority    int  not null default 0 check (priority in (0, 1)),
  position    int  not null default 0,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists tasks_open_idx on public.tasks (done, due_date, position);

alter table public.tasks enable row level security;

-- список общий: видят и правят оба
drop policy if exists "tasks read"   on public.tasks;
drop policy if exists "tasks insert" on public.tasks;
drop policy if exists "tasks write"  on public.tasks;
create policy "tasks read"   on public.tasks for select to authenticated using (true);
create policy "tasks insert" on public.tasks for insert to authenticated
  with check (created_by = auth.uid());
create policy "tasks write"  on public.tasks for all to authenticated
  using (true) with check (true);

-- напоминания о задачах
alter table public.notification_prefs
  add column if not exists task_reminders boolean not null default true;

do $$
begin
  begin
    alter publication supabase_realtime add table public.tasks;
  exception when duplicate_object then null;
  end;
end $$;

-- =========================================================
--  Карта: места на двоих
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

create table if not exists public.places (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  emoji       text not null default '📍',
  color       text not null default 'sky',
  category    text not null default 'other',
  note        text,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  photo_url   text,
  thumb_url   text,
  status      text not null default 'want' check (status in ('want', 'visited')),
  visited_at  date,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists places_status_idx on public.places (status, created_at desc);

alter table public.places enable row level security;

-- карта общая: видят и правят оба
drop policy if exists "places read"   on public.places;
drop policy if exists "places insert" on public.places;
drop policy if exists "places write"  on public.places;
create policy "places read"   on public.places for select to authenticated using (true);
create policy "places insert" on public.places for insert to authenticated
  with check (created_by = auth.uid());
create policy "places write"  on public.places for all to authenticated
  using (true) with check (true);

-- уведомления о новых местах
alter table public.notification_prefs
  add column if not exists places boolean not null default true;

do $$
begin
  begin
    alter publication supabase_realtime add table public.places;
  exception when duplicate_object then null;
  end;
end $$;

-- =========================================================
--  Вишлист: что хочется получить в подарок
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

create table if not exists public.wishlist (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,  -- чья хотелка
  title       text not null,
  emoji       text not null default '🎁',
  color       text not null default 'violet',
  note        text,
  price       numeric(12, 2) check (price is null or price >= 0),
  currency    text not null default 'сум',
  url         text,
  photo_url   text,
  thumb_url   text,
  priority    int  not null default 0 check (priority in (0, 1)),
  status      text not null default 'want' check (status in ('want', 'got')),
  got_at      date,
  got_by      uuid references public.profiles(id) on delete set null,
  position    int  not null default 0,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists wishlist_owner_idx on public.wishlist (owner_id, status, position);

alter table public.wishlist enable row level security;

-- список видят оба: в этом весь смысл — партнёр смотрит, что подарить
drop policy if exists "wishlist read"   on public.wishlist;
drop policy if exists "wishlist insert" on public.wishlist;
drop policy if exists "wishlist write"  on public.wishlist;
create policy "wishlist read"   on public.wishlist for select to authenticated using (true);
create policy "wishlist insert" on public.wishlist for insert to authenticated
  with check (created_by = auth.uid());
create policy "wishlist write"  on public.wishlist for all to authenticated
  using (true) with check (true);

do $$
begin
  begin
    alter publication supabase_realtime add table public.wishlist;
  exception when duplicate_object then null;
  end;
end $$;

-- =========================================================
--  Лечение: препараты с расписанием и события курса
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

create table if not exists public.meds (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  title         text not null,
  emoji         text not null default '💊',
  color         text not null default 'teal',
  dose          text,                       -- «1 таблетка», «тонким слоем»
  note          text,
  schedule_type text not null default 'daily'
                check (schedule_type in ('daily', 'times_per_week', 'weekdays', 'every_n_days', 'monthly')),
  target_per_week int  not null default 7 check (target_per_week between 1 and 7),
  weekdays      int[]  not null default '{1,2,3,4,5,6,7}',
  every_n_days  int    not null default 2 check (every_n_days between 2 and 60),
  day_of_month  int    check (day_of_month is null or day_of_month between 1 and 31),
  times         time[] not null default '{09:00}',   -- приёмы в течение дня
  start_date    date   not null default current_date,
  end_date      date,                       -- null = до отмены
  reminder      boolean not null default true,
  status        text   not null default 'active' check (status in ('active', 'done', 'paused')),
  position      int    not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists meds_owner_idx on public.meds (owner_id, status, position);

-- отметка конкретного приёма: один препарат может быть несколько раз в день
create table if not exists public.med_takes (
  med_id   uuid not null references public.meds(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  day      date not null,
  slot     time not null,
  taken_at timestamptz not null default now(),
  primary key (med_id, user_id, day, slot)
);

create index if not exists med_takes_day_idx on public.med_takes (user_id, day);

-- события курса: анализы, повторная консультация, закупка, «написать врачу»
create table if not exists public.med_events (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  emoji       text not null default '🧪',
  kind        text not null default 'other'
              check (kind in ('analysis', 'consult', 'purchase', 'message', 'other')),
  date        date not null,
  note        text,
  done        boolean not null default false,
  done_at     timestamptz,
  remind_days_before int not null default 1 check (remind_days_before between 0 and 30),
  created_at  timestamptz not null default now()
);

create index if not exists med_events_date_idx on public.med_events (owner_id, done, date);

alter table public.meds       enable row level security;
alter table public.med_takes  enable row level security;
alter table public.med_events enable row level security;

-- видят оба (как личные привычки), отмечает и правит только владелец
drop policy if exists "meds read"   on public.meds;
drop policy if exists "meds write"  on public.meds;
create policy "meds read"  on public.meds for select to authenticated using (true);
create policy "meds write" on public.meds for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "med_takes read"  on public.med_takes;
drop policy if exists "med_takes write" on public.med_takes;
create policy "med_takes read"  on public.med_takes for select to authenticated using (true);
create policy "med_takes write" on public.med_takes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "med_events read"  on public.med_events;
drop policy if exists "med_events write" on public.med_events;
create policy "med_events read"  on public.med_events for select to authenticated using (true);
create policy "med_events write" on public.med_events for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- напоминания о приёмах и событийах
alter table public.notification_prefs
  add column if not exists med_reminders boolean not null default true;

do $$
begin
  begin alter publication supabase_realtime add table public.meds;       exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.med_takes;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.med_events; exception when duplicate_object then null; end;
end $$;

-- =========================================================
--  Деньги: кошелёк, конверты, операции. И выбор вкладок.
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

-- какие вкладки показывать этому человеку (null = набор по умолчанию)
alter table public.profiles add column if not exists tabs text[];
-- валюта раздела «Деньги»
alter table public.profiles add column if not exists fin_currency text not null default '$';

-- конверт: сколько из прихода отводится на это направление
create table if not exists public.fin_envelopes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  emoji      text not null default '💵',
  color      text not null default 'mint',
  mode       text not null default 'fixed' check (mode in ('fixed', 'percent')),
  plan       numeric(12, 2) not null default 0 check (plan >= 0),
  carry      boolean not null default false,   -- переносить остаток на след. месяц
  note       text,
  position   int  not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists fin_envelopes_owner_idx on public.fin_envelopes (owner_id, archived, position);

-- операция: приход на кошелёк или трата из конверта
create table if not exists public.fin_ops (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  envelope_id uuid references public.fin_envelopes(id) on delete set null,
  kind        text not null check (kind in ('income', 'expense')),
  amount      numeric(12, 2) not null check (amount > 0),
  note        text,
  day         date not null default current_date,
  created_at  timestamptz not null default now()
);

create index if not exists fin_ops_owner_day_idx on public.fin_ops (owner_id, day desc);

alter table public.fin_envelopes enable row level security;
alter table public.fin_ops       enable row level security;

-- деньги личные: видит и правит только владелец
drop policy if exists "fin_envelopes own" on public.fin_envelopes;
create policy "fin_envelopes own" on public.fin_envelopes for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "fin_ops own" on public.fin_ops;
create policy "fin_ops own" on public.fin_ops for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

do $$
begin
  begin alter publication supabase_realtime add table public.fin_envelopes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.fin_ops;       exception when duplicate_object then null; end;
end $$;

-- =========================================================
--  Деньги: комиссия за снятие, разовые разделы, дата прихода
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

-- комиссия, удержанная при этом снятии
alter table public.fin_ops
  add column if not exists fee numeric(12, 2) not null default 0 check (fee >= 0);

-- у разовых трат (связь, подписка) дневной темп бессмыслен
alter table public.fin_envelopes
  add column if not exists show_pace boolean not null default true;

-- процент комиссии за снятие, свой у каждого
alter table public.profiles
  add column if not exists fin_fee_percent numeric(5, 2) not null default 1
  check (fin_fee_percent >= 0 and fin_fee_percent <= 100);

-- =========================================================
--  Деньги: траты не с кошелька, правка баланса, выборочная комиссия
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

-- трата записана, но с кошелька ничего не снималось (дали наличкой и т.п.)
alter table public.fin_ops
  add column if not exists off_wallet boolean not null default false;

-- появился третий вид операции: правка баланса, у неё сумма со знаком
alter table public.fin_ops drop constraint if exists fin_ops_kind_check;
alter table public.fin_ops
  add constraint fin_ops_kind_check check (kind in ('income', 'expense', 'adjust'));

alter table public.fin_ops drop constraint if exists fin_ops_amount_check;
alter table public.fin_ops
  add constraint fin_ops_amount_check check (amount <> 0);

-- =========================================================
--  Деньги: разделы без лимита, цели-накопления, запас по сроку зарплаты
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

-- третий вид раздела: без лимита, только учёт (здоровье, разовые нужды)
alter table public.fin_envelopes drop constraint if exists fin_envelopes_mode_check;
alter table public.fin_envelopes
  add constraint fin_envelopes_mode_check check (mode in ('fixed', 'percent', 'free'));

-- цель-накопление: в отличие от раздела не обнуляется с новой зарплатой
create table if not exists public.fin_goals (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  emoji      text not null default '🎯',
  color      text not null default 'violet',
  target     numeric(12, 2) check (target is null or target >= 0),
  per_income numeric(12, 2) not null default 0 check (per_income >= 0),
  note       text,
  position   int  not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists fin_goals_owner_idx on public.fin_goals (owner_id, archived, position);

alter table public.fin_goals enable row level security;
drop policy if exists "fin_goals own" on public.fin_goals;
create policy "fin_goals own" on public.fin_goals for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- операция откладывания: деньги остаются на кошельке, но помечены под цель
alter table public.fin_ops
  add column if not exists goal_id uuid references public.fin_goals(id) on delete set null;

alter table public.fin_ops drop constraint if exists fin_ops_kind_check;
alter table public.fin_ops
  add constraint fin_ops_kind_check check (kind in ('income', 'expense', 'adjust', 'save'));

do $$
begin
  begin alter publication supabase_realtime add table public.fin_goals; exception when duplicate_object then null; end;
end $$;

-- =========================================================
--  Копилки: взнос можно задавать долей от прихода
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

alter table public.fin_goals
  add column if not exists per_mode text not null default 'fixed'
  check (per_mode in ('fixed', 'percent'));

-- =========================================================
--  Копилки: уже накопленное — это не взнос и не деньги с кошелька
--  SQL Editor → New query → вставить → Run.
-- =========================================================

-- то, что лежало в копилке до начала учёта
alter table public.fin_goals
  add column if not exists opening numeric(12, 2) not null default 0 check (opening >= 0);

-- переносим уже записанные «Уже накоплено» из операций в это поле:
-- операцией они ошибочно считались взносом за период и резервом на кошельке
update public.fin_goals g
set opening = g.opening + coalesce((
  select sum(o.amount) from public.fin_ops o
  where o.goal_id = g.id and o.kind = 'save' and o.note = 'Уже накоплено'
), 0)
where exists (
  select 1 from public.fin_ops o
  where o.goal_id = g.id and o.kind = 'save' and o.note = 'Уже накоплено'
);

delete from public.fin_ops where kind = 'save' and note = 'Уже накоплено';

-- =========================================================
--  Копилки: откладывание бывает двух видов — деньги остаются
--  на кошельке или физически снимаются в копилку
--  SQL Editor → New query → вставить → Run.
-- =========================================================

-- true: деньги сняты со счёта и лежат в копилке, на кошельке их больше нет.
-- false (по умолчанию): остаются на кошельке, просто помечены под цель.
alter table public.fin_ops
  add column if not exists withdrawn boolean not null default false;

-- =========================================================
--  Копилки: из них можно не только копить, но и тратить
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

-- пятый вид операции: трата из копилки. Сумма уходит из накопленного,
-- а кошелёк трогается только если деньги лежали на нём (off_wallet = false).
alter table public.fin_ops drop constraint if exists fin_ops_kind_check;
alter table public.fin_ops
  add constraint fin_ops_kind_check
  check (kind in ('income', 'expense', 'adjust', 'save', 'unsave'));

-- =========================================================
--  Тренировки: программы по дням, свои разделы внутри (силовые,
--  прыжковые, концовка), упражнения с рабочим весом и журнал подходов.
--  SQL Editor → New query → вставить → Run. Ничего не удаляет.
-- =========================================================

-- программа одного дня: «Ноги», «Руки и плечи»
create table if not exists public.workouts (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  emoji      text not null default '🏋️',
  color      text not null default 'lime',
  note       text,
  weekdays   int[] not null default '{}',   -- пусто = без привязки к дням, запускается руками
  status     text not null default 'active' check (status in ('active', 'paused', 'archived')),
  position   int  not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists workouts_owner_idx on public.workouts (owner_id, status, position);

-- раздел внутри тренировки: силовые, прыжковые, концовка — названия свои
create table if not exists public.workout_blocks (
  id         uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts(id) on delete cascade,
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  emoji      text not null default '💪',
  position   int  not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists workout_blocks_idx on public.workout_blocks (workout_id, position);

-- упражнение: что делать, сколько подходов и повторов, с каким весом
create table if not exists public.workout_exercises (
  id            uuid primary key default gen_random_uuid(),
  workout_id    uuid not null references public.workouts(id) on delete cascade,
  block_id      uuid references public.workout_blocks(id) on delete set null,
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  title         text not null,
  kind          text not null default 'weight'
                check (kind in ('weight', 'reps', 'time', 'cardio')),
  target_sets     int not null default 3 check (target_sets between 1 and 30),
  target_reps     int check (target_reps is null or target_reps between 1 and 999),
  target_weight   numeric(7, 2) check (target_weight is null or target_weight >= 0),
  target_seconds  int check (target_seconds is null or target_seconds between 1 and 36000),
  target_distance numeric(7, 2) check (target_distance is null or target_distance >= 0),
  rest_sec      int check (rest_sec is null or rest_sec between 0 and 3600),
  note          text,
  position      int  not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists workout_exercises_idx on public.workout_exercises (workout_id, position);

-- проведённая тренировка. Название дублируем: программу могут переименовать,
-- а в истории должно остаться то, что было в тот день.
create table if not exists public.workout_sessions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  workout_id  uuid references public.workouts(id) on delete set null,
  title       text not null default 'Тренировка',
  emoji       text not null default '🏋️',
  color       text not null default 'lime',
  day         date not null default current_date,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  note        text,
  created_at  timestamptz not null default now(),
  -- одна программа — одна тренировка в день: повторный запуск продолжает ту же
  unique (owner_id, workout_id, day)
);

create index if not exists workout_sessions_day_idx on public.workout_sessions (owner_id, day desc);

-- выполненный подход. Упражнение могут удалить, а результат остаётся в истории,
-- поэтому ссылка гасится в null, а название и вид лежат рядом.
create table if not exists public.workout_sets (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid references public.workout_exercises(id) on delete set null,
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  title       text not null default '',
  kind        text not null default 'weight',
  set_no      int  not null default 1 check (set_no between 1 and 99),
  weight      numeric(7, 2) check (weight is null or weight >= 0),
  reps        int check (reps is null or reps between 0 and 999),
  seconds     int check (seconds is null or seconds between 0 and 36000),
  distance    numeric(7, 2) check (distance is null or distance >= 0),
  day         date not null default current_date,
  created_at  timestamptz not null default now(),
  -- номер подхода в упражнении уникален: повторная отметка правит ту же строку
  unique (session_id, exercise_id, set_no)
);

create index if not exists workout_sets_progress_idx
  on public.workout_sets (owner_id, exercise_id, day desc);

alter table public.workouts          enable row level security;
alter table public.workout_blocks    enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sessions  enable row level security;
alter table public.workout_sets      enable row level security;

-- как у лечения: видят оба, пишет и отмечает только владелец
drop policy if exists "workouts read"  on public.workouts;
drop policy if exists "workouts write" on public.workouts;
create policy "workouts read"  on public.workouts for select to authenticated using (true);
create policy "workouts write" on public.workouts for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "workout_blocks read"  on public.workout_blocks;
drop policy if exists "workout_blocks write" on public.workout_blocks;
create policy "workout_blocks read"  on public.workout_blocks for select to authenticated using (true);
create policy "workout_blocks write" on public.workout_blocks for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "workout_exercises read"  on public.workout_exercises;
drop policy if exists "workout_exercises write" on public.workout_exercises;
create policy "workout_exercises read"  on public.workout_exercises for select to authenticated using (true);
create policy "workout_exercises write" on public.workout_exercises for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "workout_sessions read"  on public.workout_sessions;
drop policy if exists "workout_sessions write" on public.workout_sessions;
create policy "workout_sessions read"  on public.workout_sessions for select to authenticated using (true);
create policy "workout_sessions write" on public.workout_sessions for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "workout_sets read"  on public.workout_sets;
drop policy if exists "workout_sets write" on public.workout_sets;
create policy "workout_sets read"  on public.workout_sets for select to authenticated using (true);
create policy "workout_sets write" on public.workout_sets for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

do $$
begin
  begin alter publication supabase_realtime add table public.workouts;          exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.workout_blocks;    exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.workout_exercises; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.workout_sessions;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.workout_sets;      exception when duplicate_object then null; end;
end $$;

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
