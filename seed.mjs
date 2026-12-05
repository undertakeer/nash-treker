// Тестовые данные для обоих прогонов: jsdom-смоук и браузерный visual.mjs.
// Ключи те же, что пишет приложение, поэтому экраны рисуются на «кэше».
export function authSeed() {
  const out = {};
  const set = (k, v) => { out[k] = v; };

  const uid = "00000000-0000-4000-8000-000000000001";
  const pid = "00000000-0000-4000-8000-000000000002";
  const future = Math.floor(Date.now() / 1000) + 3600 * 24 * 365;
  set("nash-treker-auth", JSON.stringify({
    access_token: "smoke", token_type: "bearer", expires_at: future, expires_in: 31536000,
    refresh_token: "smoke",
    user: { id: uid, email: "izzat@nashtreker.app", aud: "authenticated", role: "authenticated" },
  }));
  const put = (k, v) => set("nt:" + k, JSON.stringify(v));
  put("profiles", [
    { id: uid, display_name: "Иззат", accent: "mint", emoji: "🙂", mood: "fire", mood_at: new Date().toISOString(), timezone: "Asia/Tashkent", fin_currency: "$", fin_fee_percent: 1, tabs: ["home","today","tasks","gym","meds","money","map","together","profile"], created_at: "2026-01-01T00:00:00Z" },
    { id: pid, display_name: "Лера", accent: "pink", emoji: "🥰", mood: "love", mood_text: "жду вечера", mood_at: new Date().toISOString(), timezone: "Asia/Tashkent", created_at: "2026-01-01T00:00:00Z" },
  ]);
  // дату берём по местному времени, как todayISO() в приложении: toISOString()
  // отдаёт UTC, и после полуночи тестовые данные уезжали на день назад
  const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = iso(new Date());
  put("habits", [
    { id: "h1", title: "Ходить в зал", icon: "🏋️", color: "mint", kind: "shared", schedule_type: "daily", target_per_week: 7, weekdays: [1,2,3,4,5,6,7], status: "active", pinned: true, position: 0, goal_days: 30, created_at: "2026-06-01T00:00:00Z" },
    { id: "h2", title: "Читать", icon: "📚", color: "violet", kind: "personal", owner_id: uid, schedule_type: "times_per_week", target_per_week: 5, weekdays: [1,2,3,4,5,6,7], status: "active", position: 1, created_at: "2026-06-01T00:00:00Z" },
    { id: "h4", title: "Чистить зубы", icon: "🪥", color: "sky", kind: "personal", owner_id: uid, schedule_type: "daily", target_per_week: 7, weekdays: [1,2,3,4,5,6,7], parts_per_day: 2, status: "active", position: 3, created_at: "2026-06-01T00:00:00Z" },
    { id: "h3", title: "Йога", icon: "🧘", color: "pink", kind: "personal", owner_id: pid, schedule_type: "daily", target_per_week: 7, weekdays: [1,2,3,4,5,6,7], status: "completed", position: 2, completed_at: "2026-08-01T00:00:00Z", created_at: "2026-05-01T00:00:00Z" },
  ]);
  put("checkins", [
    { habit_id: "h1", user_id: uid, day: today, created_at: new Date().toISOString(), photo_url: "http://x/p.jpg", thumb_url: "http://x/t.jpg", note: "тяжело" },
    { habit_id: "h1", user_id: pid, day: today, created_at: new Date().toISOString() },
    { habit_id: "h2", user_id: uid, day: today, created_at: new Date().toISOString() },
    // утром почистил, вечером ещё нет — день закрыт наполовину
    { habit_id: "h4", user_id: uid, day: today, parts: 1, created_at: new Date().toISOString() },
  ]);
  put("events", [{ id: "e1", type: "checkin", actor_id: pid, habit_id: "h1", payload: { title: "Ходить в зал", icon: "🏋️" }, created_at: new Date().toISOString(), reactions: [] }]);
  put("achievements", [{ id: "a1", user_id: uid, habit_id: "h1", code: "streak_7", earned_at: new Date().toISOString() }]);
  put("freezes", [{ id: "f1", user_id: uid, habit_id: "h1", day: "2026-08-20" }]);
  put("wishes", [{ id: "w1", owner_id: uid, title: "Массаж", emoji: "💆", price: 100, active: true, position: 0 }]);
  put("purchases", [{ id: "pu1", buyer_id: pid, title: "Кино", emoji: "🎬", price: 50, status: "pending", created_at: new Date().toISOString() }]);
  put("goals", [{ id: "g1", title: "30 дней зала", emoji: "🎯", reward: "Ужин", habit_id: "h1", target: 30, created_at: "2026-08-01T00:00:00Z" }]);
  put("prefs", { user_id: uid, reminders: true });
  put("places", [
    { id: "pl1", title: "Скамейка у Ц-1", emoji: "🪑", color: "lime", category: "bench", note: "в тени, спиной к дороге", lat: 41.3162, lng: 69.2797, status: "want", created_by: uid, created_at: new Date().toISOString() },
    { id: "pl2", title: "Чайхана на Навои", emoji: "☕️", color: "sand", category: "cafe", lat: 41.3211, lng: 69.2497, status: "visited", visited_at: today, created_by: pid, created_at: new Date().toISOString() },
  ]);
  put("wishlist", [
    { id: "wl1", owner_id: uid, title: "Кроссовки New Balance 530", emoji: "👟", color: "violet", price: 1200000, currency: "сум", url: "https://asaxiy.uz/product/nb530", note: "размер 42, серые", priority: 1, status: "want", position: 1, created_by: uid, created_at: new Date().toISOString() },
    { id: "wl2", owner_id: pid, title: "Наушники", emoji: "🎧", color: "pink", price: 90, currency: "$", status: "want", position: 2, created_by: pid, created_at: new Date().toISOString() },
  ]);
  const plusDays = (n) => iso(new Date(Date.now() + n * 86400000));
  put("meds", [
    { id: "m1", owner_id: uid, title: "Роаккутан", emoji: "💊", color: "teal", dose: "1 капсула 20 мг после еды", schedule_type: "daily", target_per_week: 7, weekdays: [1,2,3,4,5,6,7], every_n_days: 2, times: ["09:00", "21:00"], start_date: plusDays(-20), end_date: plusDays(100), reminder: true, status: "active", position: 1, created_at: new Date().toISOString() },
    { id: "m2", owner_id: uid, title: "Дифферин", emoji: "🧴", color: "violet", dose: "тонким слоем на ночь", schedule_type: "times_per_week", target_per_week: 4, weekdays: [1,2,3,4,5,6,7], every_n_days: 2, times: ["22:30"], start_date: plusDays(-10), end_date: null, reminder: true, status: "active", position: 2, created_at: new Date().toISOString() },
    { id: "m3", owner_id: uid, title: "Закупка на месяц", emoji: "🛒", color: "amber", schedule_type: "monthly", target_per_week: 7, weekdays: [1,2,3,4,5,6,7], every_n_days: 2, day_of_month: 5, times: ["12:00"], start_date: plusDays(-20), end_date: null, reminder: true, status: "active", position: 3, created_at: new Date().toISOString() },
  ]);
  put("medTakes", [
    { med_id: "m1", user_id: uid, day: today, slot: "09:00", taken_at: new Date().toISOString() },
  ]);
  put("medEvents", [
    { id: "ev1", owner_id: uid, title: "Сдать биохимию крови", emoji: "🧪", kind: "analysis", date: plusDays(38), note: "натощак", done: false, remind_days_before: 3, created_at: new Date().toISOString() },
    { id: "ev2", owner_id: uid, title: "Повторная консультация", emoji: "🩺", kind: "consult", date: plusDays(-2), done: false, remind_days_before: 1, created_at: new Date().toISOString() },
  ]);
  const salaryDay = plusDays(-1);
  put("envelopes", [
    { id: "en1", owner_id: uid, title: "Накопления", emoji: "💰", color: "mint", mode: "percent", plan: 30, show_pace: false, position: 1, archived: false, created_at: new Date().toISOString() },
    { id: "en2", owner_id: uid, title: "Девушке", emoji: "💗", color: "pink", mode: "fixed", plan: 126, show_pace: false, position: 2, archived: false, created_at: new Date().toISOString() },
    { id: "en3", owner_id: uid, title: "На жизнь", emoji: "🍔", color: "amber", mode: "fixed", plan: 742, show_pace: true, position: 3, archived: false, created_at: new Date().toISOString() },
    { id: "en4", owner_id: uid, title: "Клод", emoji: "🤖", color: "violet", mode: "fixed", plan: 112, show_pace: false, position: 4, archived: false, created_at: new Date().toISOString() },
    { id: "en5", owner_id: uid, title: "Здоровье", emoji: "🩹", color: "rose", mode: "free", plan: 0, show_pace: false, position: 5, archived: false, created_at: new Date().toISOString() },
  ]);
  put("finOps", [
    { id: "fo1", owner_id: uid, envelope_id: null, kind: "income", amount: 1822, note: "зарплата", day: salaryDay, fee: 0, created_at: new Date().toISOString() },
    { id: "fo2", owner_id: uid, envelope_id: "en3", kind: "expense", amount: 84.5, note: "продукты", day: today, fee: 0.85, created_at: new Date().toISOString() },
    { id: "fo3", owner_id: uid, envelope_id: "en2", kind: "expense", amount: 126, note: "подарок", day: today, fee: 1.26, created_at: new Date().toISOString() },
    { id: "fo4", owner_id: uid, envelope_id: "en4", kind: "expense", amount: 112, note: "подписка", day: today, fee: 1.12, created_at: new Date().toISOString() },
    { id: "fo5", owner_id: uid, envelope_id: "en5", kind: "expense", amount: 45, note: "таблетки", day: today, fee: 0, off_wallet: false, created_at: new Date().toISOString() },
    { id: "fo7", owner_id: uid, envelope_id: null, goal_id: "g2", kind: "save", amount: 50, note: "С прихода — Подушка", day: salaryDay, fee: 0, created_at: new Date().toISOString() },
    { id: "fo8", owner_id: uid, envelope_id: null, goal_id: "g1", kind: "unsave", amount: 40, note: "билеты", day: today, fee: 0, off_wallet: true, created_at: new Date().toISOString() },
  ]);
  put("finGoals", [
    { id: "g1", owner_id: uid, title: "Копилка", emoji: "🏔", color: "violet", target: 4000, per_mode: "percent", per_income: 30, opening: 1040, position: 1, archived: false, created_at: new Date().toISOString() },
    { id: "g2", owner_id: uid, title: "Подушка", emoji: "🪙", color: "sky", target: null, per_mode: "fixed", per_income: 550, position: 2, archived: false, created_at: new Date().toISOString() },
  ]);
  // тренировки: программа на сегодня, свои разделы и журнал с прибавкой
  const wd = new Date().getDay() || 7;
  put("workouts", [
    { id: "w1", owner_id: uid, title: "Ноги", emoji: "🦵", color: "lime", note: "Приседы в начале, пока свежий", weekdays: [wd, ((wd + 2) % 7) + 1], status: "active", position: 1, created_at: "2026-09-01T00:00:00Z" },
    { id: "w2", owner_id: uid, title: "Руки и плечи", emoji: "💪", color: "violet", weekdays: [], status: "active", position: 2, created_at: "2026-09-01T00:00:00Z" },
  ]);
  put("workoutBlocks", [
    { id: "b1", workout_id: "w1", owner_id: uid, title: "Силовые", emoji: "💪", position: 0 },
    { id: "b2", workout_id: "w1", owner_id: uid, title: "Прыжковые", emoji: "🤸", position: 1 },
    { id: "b3", workout_id: "w1", owner_id: uid, title: "Концовка", emoji: "🔥", position: 2 },
  ]);
  put("workoutExercises", [
    { id: "x1", workout_id: "w1", block_id: "b1", owner_id: uid, title: "Приседания со штангой", kind: "weight", target_sets: 4, target_reps: 8, target_weight: 80, rest_sec: 120, note: "Колени не внутрь", position: 0 },
    { id: "x2", workout_id: "w1", block_id: "b1", owner_id: uid, title: "Жим ногами", kind: "weight", target_sets: 3, target_reps: 12, target_weight: 120, rest_sec: 90, position: 1 },
    { id: "x3", workout_id: "w1", block_id: "b2", owner_id: uid, title: "Прыжки на тумбу", kind: "reps", target_sets: 4, target_reps: 10, rest_sec: 60, position: 2 },
    { id: "x4", workout_id: "w1", block_id: "b3", owner_id: uid, title: "Планка", kind: "time", target_sets: 3, target_seconds: 45, rest_sec: 60, position: 3 },
    { id: "x5", workout_id: "w1", block_id: null, owner_id: uid, title: "Дорожка", kind: "cardio", target_sets: 1, target_seconds: 1200, target_distance: 3, position: 4 },
  ]);
  put("workoutSessions", [
    { id: "s1", owner_id: uid, workout_id: "w1", title: "Ноги", emoji: "🦵", color: "lime", day: today, started_at: new Date(Date.now() - 1800000).toISOString(), finished_at: null, created_at: new Date().toISOString() },
    { id: "s2", owner_id: uid, workout_id: "w1", title: "Ноги", emoji: "🦵", color: "lime", day: plusDays(-7), started_at: new Date(Date.now() - 7 * 86400000).toISOString(), finished_at: new Date(Date.now() - 7 * 86400000 + 3600000).toISOString(), note: "легко пошло", created_at: new Date().toISOString() },
    { id: "s3", owner_id: uid, workout_id: "w1", title: "Ноги", emoji: "🦵", color: "lime", day: plusDays(-30), started_at: new Date(Date.now() - 30 * 86400000).toISOString(), finished_at: new Date(Date.now() - 30 * 86400000 + 3600000).toISOString(), created_at: new Date().toISOString() },
  ]);
  const wset = (id, session, ex, no, extra) => ({
    id, session_id: session, exercise_id: ex, owner_id: uid, title: "", kind: "weight",
    set_no: no, weight: null, reps: null, seconds: null, distance: null,
    day: { s1: today, s2: plusDays(-7), s3: plusDays(-30) }[session],
    created_at: new Date().toISOString(), ...extra,
  });
  put("workoutSets", [
    wset("ws1", "s1", "x1", 1, { weight: 80, reps: 8 }),
    wset("ws2", "s1", "x1", 2, { weight: 80, reps: 8 }),
    wset("ws3", "s2", "x1", 1, { weight: 75, reps: 8 }),
    wset("ws4", "s2", "x1", 2, { weight: 75, reps: 7 }),
    wset("ws5", "s3", "x1", 1, { weight: 70, reps: 8 }),
    wset("ws6", "s2", "x3", 1, { kind: "reps", reps: 10 }),
    wset("ws7", "s2", "x4", 1, { kind: "time", seconds: 45 }),
  ]);
  put("tasks", [
    { id: "t1", title: "Купить корм коту", emoji: "🛒", color: "sky", done: false, due_date: today, due_time: "18:00", assignee_id: null, priority: 1, position: 0, created_at: new Date().toISOString() },
    { id: "t2", title: "Записаться к врачу", emoji: "🏥", color: "rose", done: false, due_date: null, assignee_id: uid, priority: 0, position: 1, created_at: new Date().toISOString() },
    { id: "t3", title: "Оплатить интернет", emoji: "💳", color: "mint", done: true, done_at: new Date().toISOString(), done_by: pid, due_date: today, assignee_id: pid, priority: 0, position: 2, created_at: new Date().toISOString() },
  ]);
  return out;
}
