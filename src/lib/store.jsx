import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from "react";
import { supabase } from "./supabase";
import { readCache, writeCache } from "./cache";
import { todayISO } from "./date";
import { emailToLogin } from "./auth";
import { pathFromPublicUrl, photoVariants } from "./image";
import { dayParts, freezesLeftInWeek, streak } from "./stats";

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const ckKey = (habitId, userId, day) => `${habitId}|${userId}|${day}`;

/** 42P01 = undefined_table: миграция не прогнана */
const NO_TABLE = "Таблица не создана — прогоните supabase/apply.sql в SQL Editor";
const OLD_SCHEMA = "База отстала от приложения — прогоните новые файлы из supabase/migrations";

/**
 * Текст ошибки записи. Отдельно разбираем те, что лечатся прогоном SQL:
 * нет таблицы, нет колонки или значение не прошло проверку — всё это значит,
 * что миграцию ещё не прогнали, а не что запись плохая.
 */
const dbError = (error, fallback) => {
  if (error?.code === "42P01") return NO_TABLE;
  if (error?.code === "42703" || error?.code === "23514") return OLD_SCHEMA;
  return fallback;
};

/** Отступ между плашкой меню и низом окна приложения, в пикселях.
    Ниже нуля не опускаем: за краем окна рисовать нечем, плашка там просто
    обрезается вместе с подписями, а полоса под ней всё равно остаётся. */
export const TAB_GAP_DEFAULT = 10;
export const TAB_GAP_MIN = 0;
export const TAB_GAP_MAX = 44;

/** Баллы за активность */
export const POINTS_PER_CHECKIN = 10;
export const POINTS_PER_BADGE = 100;
/** Сколько заморозок стрика доступно каждой привычке за неделю.
    Считаем по ISO-неделе того дня, который морозим, поэтому запас
    восстанавливается сам каждый понедельник и не копится. */
export const FREEZE_PER_WEEK = 2;

/** Достижения, которые выдаём на клиенте после отметки */
const STREAK_BADGES = [
  { code: "streak_7", days: 7 },
  { code: "streak_30", days: 30 },
  { code: "streak_100", days: 100 },
  { code: "streak_365", days: 365 },
];

export function StoreProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = ещё проверяем
  const [profiles, setProfiles] = useState(() => readCache("profiles", []));
  const [habits, setHabits] = useState(() => readCache("habits", []));
  const [checkins, setCheckins] = useState(() => readCache("checkins", []));
  const [events, setEvents] = useState(() => readCache("events", []));
  const [achievements, setAchievements] = useState(() => readCache("achievements", []));
  const [prefs, setPrefs] = useState(() => readCache("prefs", null));
  const [freezes, setFreezes] = useState(() => readCache("freezes", []));
  const [wishes, setWishes] = useState(() => readCache("wishes", []));
  const [purchases, setPurchases] = useState(() => readCache("purchases", []));
  const [goals, setGoals] = useState(() => readCache("goals", []));
  const [tasks, setTasks] = useState(() => readCache("tasks", []));
  const [places, setPlaces] = useState(() => readCache("places", []));
  const [wishlist, setWishlist] = useState(() => readCache("wishlist", []));
  const [meds, setMeds] = useState(() => readCache("meds", []));
  const [medTakes, setMedTakes] = useState(() => readCache("medTakes", []));
  const [medEvents, setMedEvents] = useState(() => readCache("medEvents", []));
  const [envelopes, setEnvelopes] = useState(() => readCache("envelopes", []));
  const [finOps, setFinOps] = useState(() => readCache("finOps", []));
  const [finGoals, setFinGoals] = useState(() => readCache("finGoals", []));
  const [workouts, setWorkouts] = useState(() => readCache("workouts", []));
  const [workoutBlocks, setWorkoutBlocks] = useState(() => readCache("workoutBlocks", []));
  const [workoutExercises, setWorkoutExercises] = useState(() => readCache("workoutExercises", []));
  const [workoutSessions, setWorkoutSessions] = useState(() => readCache("workoutSessions", []));
  const [workoutSets, setWorkoutSets] = useState(() => readCache("workoutSets", []));
  // положение нижнего меню: у каждого телефона свой вырез, подгоняется руками
  const [tabGap, setTabGapState] = useState(() => readCache("tabGap", TAB_GAP_DEFAULT));
  // таблицы, которых нет в базе: миграция ещё не прогнана
  const [missing, setMissing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(navigator.onLine);
  const [queue, setQueue] = useState(() => readCache("queue", []));
  const [toast, setToast] = useState(null);

  const uid = session?.user?.id || null;
  const queueRef = useRef(queue);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  // ---------- сессия ----------
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  // ---------- сеть ----------
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  // ---------- кэш ----------
  useEffect(() => writeCache("profiles", profiles), [profiles]);
  useEffect(() => writeCache("habits", habits), [habits]);
  useEffect(() => writeCache("checkins", checkins), [checkins]);
  useEffect(() => writeCache("events", events), [events]);
  useEffect(() => writeCache("achievements", achievements), [achievements]);
  useEffect(() => writeCache("prefs", prefs), [prefs]);
  useEffect(() => writeCache("queue", queue), [queue]);
  useEffect(() => writeCache("freezes", freezes), [freezes]);
  useEffect(() => writeCache("wishes", wishes), [wishes]);
  useEffect(() => writeCache("purchases", purchases), [purchases]);
  useEffect(() => writeCache("goals", goals), [goals]);
  useEffect(() => writeCache("tasks", tasks), [tasks]);
  useEffect(() => writeCache("places", places), [places]);
  useEffect(() => writeCache("wishlist", wishlist), [wishlist]);
  useEffect(() => writeCache("meds", meds), [meds]);
  useEffect(() => writeCache("medTakes", medTakes), [medTakes]);
  useEffect(() => writeCache("medEvents", medEvents), [medEvents]);
  useEffect(() => writeCache("envelopes", envelopes), [envelopes]);
  useEffect(() => writeCache("finOps", finOps), [finOps]);
  useEffect(() => writeCache("finGoals", finGoals), [finGoals]);
  useEffect(() => writeCache("workouts", workouts), [workouts]);
  useEffect(() => writeCache("workoutBlocks", workoutBlocks), [workoutBlocks]);
  useEffect(() => writeCache("workoutExercises", workoutExercises), [workoutExercises]);
  useEffect(() => writeCache("workoutSessions", workoutSessions), [workoutSessions]);
  useEffect(() => writeCache("workoutSets", workoutSets), [workoutSets]);

  // ---------- загрузка ----------
  const loadAll = useCallback(async () => {
    if (!uid) return;
    const [p, h, c, e, a, pr, fz, w, pu, g, t, pl, wl, md, mt, me, fe, fo, fg,
           wo, wb, wx, wss, wst] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at"),
      supabase.from("habits").select("*").order("position").order("created_at"),
      supabase.from("checkins").select("*"),
      supabase.from("events").select("*, reactions(*)").order("created_at", { ascending: false }).limit(80),
      supabase.from("achievements").select("*").order("earned_at", { ascending: false }),
      supabase.from("notification_prefs").select("*").eq("user_id", uid).maybeSingle(),
      supabase.from("freezes").select("*"),
      supabase.from("wishes").select("*").order("position").order("created_at"),
      supabase.from("purchases").select("*").order("created_at", { ascending: false }).limit(60),
      supabase.from("goals").select("*").order("created_at", { ascending: false }),
      supabase.from("tasks").select("*").order("position").order("created_at"),
      supabase.from("places").select("*").order("created_at", { ascending: false }),
      supabase.from("wishlist").select("*").order("position").order("created_at"),
      supabase.from("meds").select("*").order("position").order("created_at"),
      supabase.from("med_takes").select("*"),
      supabase.from("med_events").select("*").order("date"),
      supabase.from("fin_envelopes").select("*").order("position"),
      supabase.from("fin_ops").select("*").order("day", { ascending: false }),
      supabase.from("fin_goals").select("*").order("position"),
      supabase.from("workouts").select("*").order("position").order("created_at"),
      supabase.from("workout_blocks").select("*").order("position"),
      supabase.from("workout_exercises").select("*").order("position"),
      supabase.from("workout_sessions").select("*").order("day", { ascending: false }).limit(300),
      supabase.from("workout_sets").select("*").order("day", { ascending: false }).limit(4000),
    ]);
    // при ошибке сети оставляем то, что уже лежит в кэше
    let people = p.error ? null : p.data || [];

    // строки профиля может не быть, если аккаунт завели в обход триггера
    if (people && !people.some((x) => x.id === uid)) {
      const fallback = emailToLogin(session?.user?.email) || "";
      const { data: created } = await supabase
        .from("profiles")
        .upsert({ id: uid, display_name: fallback }, { onConflict: "id" })
        .select()
        .single();
      if (created) people = [...people, created];
      await supabase
        .from("notification_prefs")
        .upsert({ user_id: uid }, { onConflict: "user_id", ignoreDuplicates: true });
    }
    if (people) setProfiles(people);
    if (!h.error) setHabits(h.data || []);
    if (!c.error) setCheckins(c.data || []);
    if (!e.error) setEvents(e.data || []);
    if (!a.error) setAchievements(a.data || []);
    if (!pr.error && pr.data) setPrefs(pr.data);
    if (!fz.error) setFreezes(fz.data || []);
    if (!w.error) setWishes(w.data || []);
    if (!pu.error) setPurchases(pu.data || []);
    if (!g.error) setGoals(g.data || []);
    if (!t.error) setTasks(t.data || []);
    if (!pl.error) setPlaces(pl.data || []);
    if (!wl.error) setWishlist(wl.data || []);
    if (!md.error) setMeds(md.data || []);
    if (!mt.error) setMedTakes(mt.data || []);
    if (!me.error) setMedEvents(me.data || []);
    if (!fe.error) setEnvelopes(fe.data || []);
    if (!fo.error) setFinOps(fo.data || []);
    if (!fg.error) setFinGoals(fg.data || []);
    if (!wo.error) setWorkouts(wo.data || []);
    if (!wb.error) setWorkoutBlocks(wb.data || []);
    if (!wx.error) setWorkoutExercises(wx.data || []);
    if (!wss.error) setWorkoutSessions(wss.data || []);
    if (!wst.error) setWorkoutSets(wst.data || []);

    // 42P01 = undefined_table: понятная подсказка вместо тихой пустоты
    setMissing(
      [["tasks", t], ["places", pl], ["wishlist", wl], ["meds", md], ["meds", mt], ["meds", me],
         ["fin_envelopes", fe], ["fin_envelopes", fo], ["fin_goals", fg],
         ["workouts", wo], ["workouts", wb], ["workouts", wx],
         ["workouts", wss], ["workouts", wst]]
        .filter(([, res]) => res.error?.code === "42P01")
        .map(([name]) => name)
    );
    setLoading(false);
  }, [uid, session]);

  useEffect(() => {
    if (session === undefined) return;
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    loadAll();
  }, [session, loadAll]);

  // ---------- realtime ----------
  useEffect(() => {
    if (!uid) return;
    const ch = supabase
      .channel("nt-live")
      .on("postgres_changes", { event: "*", schema: "public" }, (payload) => {
        const { table, eventType, new: row, old } = payload;
        const apply = (setter, idKey = "id") => {
          setter((prev) => {
            if (eventType === "DELETE") {
              return prev.filter((x) => x[idKey] !== old[idKey]);
            }
            const i = prev.findIndex((x) => x[idKey] === row[idKey]);
            if (i === -1) return [...prev, row];
            const next = prev.slice();
            next[i] = { ...next[i], ...row };
            return next;
          });
        };
        if (table === "habits") apply(setHabits);
        else if (table === "freezes") apply(setFreezes);
        else if (table === "wishes") apply(setWishes);
        else if (table === "purchases") apply(setPurchases);
        else if (table === "goals") apply(setGoals);
        else if (table === "tasks") apply(setTasks);
        else if (table === "places") apply(setPlaces);
        else if (table === "wishlist") apply(setWishlist);
        else if (table === "meds") apply(setMeds);
        else if (table === "med_events") apply(setMedEvents);
        else if (table === "fin_envelopes") apply(setEnvelopes);
        else if (table === "fin_ops") apply(setFinOps);
        else if (table === "fin_goals") apply(setFinGoals);
        else if (table === "workouts") apply(setWorkouts);
        else if (table === "workout_blocks") apply(setWorkoutBlocks);
        else if (table === "workout_exercises") apply(setWorkoutExercises);
        else if (table === "workout_sessions") apply(setWorkoutSessions);
        else if (table === "workout_sets") apply(setWorkoutSets);
        else if (table === "med_takes") {
          setMedTakes((prev) => {
            const key = (x) => `${x.med_id}|${x.user_id}|${x.day}|${String(x.slot).slice(0, 5)}`;
            if (eventType === "DELETE") return prev.filter((x) => key(x) !== key(old));
            return prev.some((x) => key(x) === key(row)) ? prev : [...prev, row];
          });
        }
        else if (table === "profiles") apply(setProfiles);
        else if (table === "achievements") apply(setAchievements);
        else if (table === "events") {
          setEvents((prev) => {
            if (eventType === "DELETE") return prev.filter((x) => x.id !== old.id);
            if (prev.some((x) => x.id === row.id)) return prev;
            return [{ ...row, reactions: [] }, ...prev].slice(0, 80);
          });
        } else if (table === "checkins") {
          setCheckins((prev) => {
            const key = (x) => ckKey(x.habit_id, x.user_id, x.day);
            if (eventType === "DELETE") return prev.filter((x) => key(x) !== key(old));
            const i = prev.findIndex((x) => key(x) === key(row));
            if (i === -1) return [...prev, row];
            const next = prev.slice();
            next[i] = { ...next[i], ...row };
            return next;
          });
        } else if (table === "reactions") {
          setEvents((prev) =>
            prev.map((ev) => {
              if (eventType === "DELETE") {
                // в событии удаления приходит только первичный ключ,
                // поэтому ищем реакцию по её id во всех записях ленты
                const list = ev.reactions || [];
                return list.some((r) => r.id === old.id)
                  ? { ...ev, reactions: list.filter((r) => r.id !== old.id) }
                  : ev;
              }
              if (ev.id !== row.event_id) return ev;
              if ((ev.reactions || []).some((r) => r.id === row.id)) return ev;
              return { ...ev, reactions: [...(ev.reactions || []), row] };
            })
          );
        }
      })
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [uid]);

  // ---------- очередь офлайн-отметок ----------
  const flushQueue = useCallback(async () => {
    const pending = queueRef.current;
    if (!pending.length || !navigator.onLine || !uid) return;
    const rest = [];
    for (const job of pending) {
      try {
        // подход, записанный в зале без связи: вставляем, а если такой уже
        // появился (отметили с другого телефона) — переписываем его
        if (job.what === "set") {
          const { error } = await supabase.from("workout_sets").insert(job.row);
          if (error && error.code === "23505") {
            const { session_id, exercise_id, set_no, ...fields } = job.row;
            const { error: upd } = await supabase.from("workout_sets").update(fields)
              .match({ session_id, exercise_id, set_no });
            if (upd) throw upd;
          } else if (error) {
            throw error;
          }
        } else if (job.op === "add") {
          const { error } = await supabase
            .from("checkins")
            // в старых заданиях частей нет — это обычная отметка на один раз
            .upsert({ habit_id: job.habit_id, user_id: uid, day: job.day, parts: job.parts || 1 });
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("checkins")
            .delete()
            .match({ habit_id: job.habit_id, user_id: uid, day: job.day });
          if (error) throw error;
        }
      } catch {
        rest.push(job);
      }
    }
    setQueue(rest);
    // подходы, уехавшие из очереди, ждут настоящих id из базы
    if (pending.some((j) => j.what === "set") && rest.length < pending.length) loadAll();
  }, [uid, loadAll]);

  useEffect(() => {
    if (online) flushQueue();
  }, [online, queue.length, flushQueue]);

  // ---------- производные ----------
  const me = useMemo(() => profiles.find((p) => p.id === uid) || null, [profiles, uid]);
  const partner = useMemo(() => profiles.find((p) => p.id !== uid) || null, [profiles, uid]);

  /** Сколько частей дня отмечено: привычка может быть на два раза в день */
  const partsIndex = useMemo(() => {
    const m = new Map();
    checkins.forEach((c) => m.set(ckKey(c.habit_id, c.user_id, c.day), Math.max(1, Number(c.parts) || 1)));
    return m;
  }, [checkins]);

  /** Сколько частей нужно каждой привычке — считаем один раз на все экраны */
  const partsTarget = useMemo(() => {
    const m = new Map();
    habits.forEach((h) => m.set(h.id, dayParts(h)));
    return m;
  }, [habits]);

  const partsOf = useCallback(
    (habitId, userId, day) => partsIndex.get(ckKey(habitId, userId, day)) || 0,
    [partsIndex]
  );

  // день закрыт, только когда сделаны все части: половина зубов — ещё не день
  const doneIndex = useMemo(() => {
    const m = new Set();
    checkins.forEach((c) => {
      const need = partsTarget.get(c.habit_id) || 1;
      if (Math.max(1, Number(c.parts) || 1) >= need) m.add(ckKey(c.habit_id, c.user_id, c.day));
    });
    return m;
  }, [checkins, partsTarget]);

  const doneSetFor = useCallback(
    (habitId, userId) => {
      const need = partsTarget.get(habitId) || 1;
      const s = new Set();
      checkins.forEach((c) => {
        if (c.habit_id === habitId && c.user_id === userId
            && Math.max(1, Number(c.parts) || 1) >= need) s.add(c.day);
      });
      return s;
    },
    [checkins, partsTarget]
  );

  /** Дни, начатые, но не закрытые до конца — рисуем их половинкой */
  const partialSetFor = useCallback(
    (habitId, userId) => {
      const need = partsTarget.get(habitId) || 1;
      const s = new Set();
      if (need < 2) return s;
      checkins.forEach((c) => {
        if (c.habit_id === habitId && c.user_id === userId
            && Math.max(1, Number(c.parts) || 1) < need) s.add(c.day);
      });
      return s;
    },
    [checkins, partsTarget]
  );

  const isDone = useCallback(
    (habitId, userId, day) => doneIndex.has(ckKey(habitId, userId, day)),
    [doneIndex]
  );

  const checkinFor = useCallback(
    (habitId, userId, day) =>
      checkins.find((c) => c.habit_id === habitId && c.user_id === userId && c.day === day) || null,
    [checkins]
  );

  const freezeSetFor = useCallback(
    (habitId, userId) => {
      const s = new Set();
      freezes.forEach((f) => {
        if (f.habit_id === habitId && f.user_id === userId) s.add(f.day);
      });
      return s;
    },
    [freezes]
  );

  /** Сколько заморозок осталось у этой привычки на неделе указанного дня */
  const freezesLeftFor = useCallback(
    (habitId, day = todayISO()) =>
      freezesLeftInWeek(freezes, { userId: uid, habitId, day, limit: FREEZE_PER_WEEK }),
    [freezes, uid]
  );

  const points = useMemo(() => {
    const earned =
      checkins.filter((c) => c.user_id === uid).length * POINTS_PER_CHECKIN +
      achievements.filter((a) => a.user_id === uid).length * POINTS_PER_BADGE;
    const spent = purchases
      .filter((p) => p.buyer_id === uid && p.status !== "cancelled")
      .reduce((sum, p) => sum + (p.price || 0), 0);
    return { earned, spent, balance: earned - spent };
  }, [checkins, achievements, purchases, uid]);

  const photos = useMemo(
    () =>
      checkins
        .filter((c) => c.photo_url)
        .slice()
        .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0)),
    [checkins]
  );

  // ---------- действия ----------
  const showToast = useCallback((text, emoji) => {
    setToast({ text, emoji, id: Math.random().toString(36).slice(2) });
    setTimeout(() => setToast(null), 2600);
  }, []);

  /** Удаляет файлы отметки из хранилища, чтобы они не копились мусором */
  const dropPhotoFiles = useCallback(async (row) => {
    const paths = [
      pathFromPublicUrl(row?.photo_url, "moments"),
      pathFromPublicUrl(row?.thumb_url, "moments"),
    ].filter(Boolean);
    if (paths.length) await supabase.storage.from("moments").remove(paths);
  }, []);

  const awardBadges = useCallback(
    async (habit, day) => {
      // на момент вызова состояние ещё без свежей отметки — добавляем её вручную
      const set = new Set(doneSetFor(habit.id, uid));
      if (day) set.add(day);
      const s = streak(habit, set, freezeSetFor(habit.id, uid));
      const hit = STREAK_BADGES.filter((b) => s === b.days);
      for (const b of hit) {
        const row = { user_id: uid, habit_id: habit.id, code: b.code };
        const { data } = await supabase.from("achievements").upsert(row, {
          onConflict: "user_id,habit_id,code",
          ignoreDuplicates: true,
        }).select();
        if (data && data.length) showToast(`${b.days} дней подряд — «${habit.title}»`, "🏅");
      }
    },
    [doneSetFor, freezeSetFor, uid, showToast]
  );

  const notifyPartner = useCallback((habit) => {
    supabase.functions
      .invoke("notify", { body: { kind: "partner_checkin", habit_id: habit.id } })
      .catch(() => {});
  }, []);

  /**
   * Отмечает следующую часть дня и возвращает, сколько их стало. У обычной
   * привычки это переключатель «сделал / не сделал», у привычки на два раза
   * в день нажатия идут по кругу: 0 → 1 → 2 → 0.
   */
  const toggleCheckin = useCallback(
    async (habit, day = todayISO()) => {
      if (!uid) return 0;
      const total = dayParts(habit);
      const key = ckKey(habit.id, uid, day);
      const current = partsIndex.get(key) || 0;
      const next = current + 1 > total ? 0 : current + 1;
      const existing = checkins.find(
        (c) => c.habit_id === habit.id && c.user_id === uid && c.day === day
      );

      // оптимистично
      setCheckins((prev) => {
        if (next === 0) return prev.filter((c) => ckKey(c.habit_id, c.user_id, c.day) !== key);
        if (current === 0) {
          return [...prev, {
            habit_id: habit.id, user_id: uid, day, parts: next,
            created_at: new Date().toISOString(),
          }];
        }
        return prev.map((c) =>
          ckKey(c.habit_id, c.user_id, c.day) === key ? { ...c, parts: next } : c);
      });

      const remember = () => setQueue((q) => [
        ...q.filter((j) => !(j.habit_id === habit.id && j.day === day)),
        { op: next === 0 ? "del" : "add", habit_id: habit.id, day, parts: next },
      ]);

      if (!navigator.onLine) {
        remember();
        return next;
      }

      try {
        if (next === 0) {
          const { error } = await supabase.from("checkins")
            .delete().match({ habit_id: habit.id, user_id: uid, day });
          if (error) throw error;
          if (existing?.photo_url) dropPhotoFiles(existing);
        } else {
          // ошибку записи раньше молча глотали: отметка оставалась на экране,
          // а в базе её не было — до следующего обновления приложения
          const { error } = await supabase.from("checkins")
            .upsert({ habit_id: habit.id, user_id: uid, day, parts: next });
          if (error) throw error;
          // лента, подталкивание и бейджи — только когда день закрыт целиком
          if (next === total) {
            if (day === todayISO()) {
              supabase.from("events").insert({
                type: "checkin", actor_id: uid, habit_id: habit.id,
                payload: { title: habit.title, icon: habit.icon, day },
              }).then(() => {});
              notifyPartner(habit);
            }
            awardBadges(habit, day);
          }
        }
      } catch (error) {
        remember();
        // пропущенная миграция сама не пройдёт — об этом надо сказать вслух
        if (["42P01", "42703", "23514"].includes(error?.code)) {
          showToast(dbError(error, "Не удалось отметить"), "⚠️");
        }
      }
      return next;
    },
    [uid, partsIndex, awardBadges, checkins, dropPhotoFiles, notifyPartner, showToast]
  );

  const nudge = useCallback(
    async (habit, targetId) => {
      if (!uid || !targetId) return;
      await supabase.from("events").insert({
        type: "nudge", actor_id: uid, target_id: targetId, habit_id: habit.id,
        payload: { title: habit.title, icon: habit.icon },
      });
      supabase.functions
        .invoke("notify", { body: { kind: "nudge", habit_id: habit.id, target_id: targetId } })
        .catch(() => {});
      showToast("Подтолкнули", "👋");
    },
    [uid, showToast]
  );

  const createHabit = useCallback(
    async (draft) => {
      const maxPos = habits.reduce((m, h) => Math.max(m, h.position || 0), 0);
      const row = { ...draft, created_by: uid, position: maxPos + 1 };
      if (row.kind === "personal") row.owner_id = uid;
      else row.owner_id = null;
      const { data, error } = await supabase.from("habits").insert(row).select().single();
      if (error) throw error;
      setHabits((prev) => (prev.some((h) => h.id === data.id) ? prev : [...prev, data]));
      showToast("Привычка создана", data.icon);
      return data;
    },
    [habits, uid, showToast]
  );

  const updateHabit = useCallback(
    async (id, patch) => {
      const before = habits.find((h) => h.id === id);
      setHabits((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));
      const { error } = await supabase.from("habits").update(patch).eq("id", id);
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        loadAll();
        return;
      }

      // Частей в дне стало больше. Прошлые отметки делались по старому
      // правилу и были полными днями — дотягиваем их, иначе задним числом
      // порвётся стрик и половина календаря станет наполовину закрашенной.
      const grew = Number(patch.parts_per_day) > dayParts(before);
      if (grew) {
        const parts = Number(patch.parts_per_day);
        setCheckins((prev) => prev.map((c) =>
          c.habit_id === id && c.user_id === uid && (Number(c.parts) || 1) < parts
            ? { ...c, parts }
            : c));
        // правами доступа запрос сам ограничится своими отметками
        await supabase.from("checkins").update({ parts })
          .eq("habit_id", id).lt("parts", parts);
      }
    },
    [habits, uid, showToast, loadAll]
  );

  const deleteHabit = useCallback(
    async (id) => {
      const own = checkins.filter((c) => c.habit_id === id && c.user_id === uid && c.photo_url);
      setHabits((prev) => prev.filter((h) => h.id !== id));
      setCheckins((prev) => prev.filter((c) => c.habit_id !== id));
      await supabase.from("habits").delete().eq("id", id);
      for (const row of own) await dropPhotoFiles(row);
      showToast("Привычка удалена", "🗑");
    },
    [checkins, uid, dropPhotoFiles, showToast]
  );

  const completeHabit = useCallback(
    async (habit) => {
      await updateHabit(habit.id, { status: "completed", completed_at: new Date().toISOString() });
      await supabase.from("events").insert({
        type: "completed", actor_id: uid, habit_id: habit.id,
        payload: { title: habit.title, icon: habit.icon },
      });
      showToast(`«${habit.title}» завершена`, "🏆");
    },
    [updateHabit, uid, showToast]
  );

  const archiveHabit = useCallback(
    async (habit) => {
      await updateHabit(habit.id, { status: "archived", archived_at: new Date().toISOString() });
      showToast("В архиве", "📦");
    },
    [updateHabit, showToast]
  );

  const restoreHabit = useCallback(
    async (habit) => {
      await updateHabit(habit.id, { status: "active", archived_at: null, completed_at: null });
      showToast("Снова активна", "▶️");
    },
    [updateHabit, showToast]
  );

  const reorderHabits = useCallback(
    async (orderedIds) => {
      setHabits((prev) => {
        const pos = new Map(orderedIds.map((id, i) => [id, i]));
        return prev.map((h) => (pos.has(h.id) ? { ...h, position: pos.get(h.id) } : h));
      });
      await Promise.all(
        orderedIds.map((id, i) => supabase.from("habits").update({ position: i }).eq("id", id))
      );
    },
    []
  );

  const updateProfile = useCallback(
    async (patch) => {
      const current = profiles.find((p) => p.id === uid);
      // запоминаем только те поля, которые меняем
      const was = Object.fromEntries(Object.keys(patch).map((k) => [k, current?.[k] ?? null]));
      setProfiles((prev) =>
        prev.some((p) => p.id === uid)
          ? prev.map((p) => (p.id === uid ? { ...p, ...patch } : p))
          : [...prev, { id: uid, ...patch }]
      );
      const { data, error } = await supabase
        .from("profiles")
        .upsert({ id: uid, ...patch }, { onConflict: "id" })
        .select()
        .single();
      if (error) {
        // откатываем: иначе экран показывает новое имя или тему,
        // а в базе остаётся старое — до следующего запуска
        setProfiles((prev) => prev.map((p) => (p.id === uid ? { ...p, ...was } : p)));
        showToast(dbError(error, "Не удалось сохранить профиль"), "⚠️");
        return false;
      }
      if (data) setProfiles((prev) => prev.map((p) => (p.id === uid ? { ...p, ...data } : p)));
      return true;
    },
    [uid, profiles, showToast]
  );

  const updatePrefs = useCallback(
    async (patch) => {
      const was = prefs;
      setPrefs((p) => ({ ...(p || {}), ...patch }));
      const { error } = await supabase
        .from("notification_prefs").upsert({ user_id: uid, ...(prefs || {}), ...patch });
      // молча проглоченная ошибка здесь дорого стоит: настройка выглядит
      // включённой, а на сервере её нет — и напоминания не приходят
      if (error) {
        setPrefs(was);
        showToast(dbError(error, "Не удалось сохранить настройку уведомлений"), "⚠️");
      }
    },
    [uid, prefs, showToast]
  );

  const react = useCallback(
    async (eventId, emoji) => {
      const mine = events
        .find((e) => e.id === eventId)
        ?.reactions?.find((r) => r.user_id === uid && r.emoji === emoji);
      if (mine) {
        setEvents((prev) => prev.map((e) => e.id === eventId
          ? { ...e, reactions: e.reactions.filter((r) => r.id !== mine.id) } : e));
        await supabase.from("reactions").delete().eq("id", mine.id);
      } else {
        await supabase.from("reactions").insert({ event_id: eventId, user_id: uid, emoji });
      }
    },
    [events, uid]
  );

  // ---------- фотоотчёты и заметки ----------
  const attachPhoto = useCallback(
    async (habit, day, file) => {
      if (!uid) return;
      const prev = checkins.find(
        (c) => c.habit_id === habit.id && c.user_id === uid && c.day === day
      );
      const { full, thumb, type, ext } = await photoVariants(file);
      const stamp = Date.now();
      const base = `${uid}/${habit.id}/${day}-${stamp}`;

      const [up1, up2] = await Promise.all([
        supabase.storage.from("moments").upload(`${base}.${ext}`, full, { contentType: type, upsert: true }),
        supabase.storage.from("moments").upload(`${base}-s.${ext}`, thumb, { contentType: type, upsert: true }),
      ]);
      if (up1.error) throw up1.error;
      if (up2.error) throw up2.error;

      const photoUrl = supabase.storage.from("moments").getPublicUrl(`${base}.${ext}`).data.publicUrl;
      const thumbUrl = supabase.storage.from("moments").getPublicUrl(`${base}-s.${ext}`).data.publicUrl;

      const { data: row, error } = await supabase
        .from("checkins")
        .upsert({ habit_id: habit.id, user_id: uid, day, photo_url: photoUrl, thumb_url: thumbUrl })
        .select()
        .single();
      if (error) throw error;

      // старый снимок этого дня больше не нужен
      if (prev?.photo_url) dropPhotoFiles(prev);

      setCheckins((prev) => {
        const key = ckKey(habit.id, uid, day);
        const i = prev.findIndex((c) => ckKey(c.habit_id, c.user_id, c.day) === key);
        if (i === -1) return [...prev, row];
        const next = prev.slice();
        next[i] = { ...next[i], ...row };
        return next;
      });
      showToast("Фото добавлено", "📸");
      return row;
    },
    [uid, checkins, dropPhotoFiles, showToast]
  );

  const removePhoto = useCallback(
    async (habit, day) => {
      const row = checkins.find(
        (c) => c.habit_id === habit.id && c.user_id === uid && c.day === day
      );
      await supabase
        .from("checkins")
        .update({ photo_url: null, thumb_url: null })
        .match({ habit_id: habit.id, user_id: uid, day });
      setCheckins((prev) =>
        prev.map((c) =>
          c.habit_id === habit.id && c.user_id === uid && c.day === day
            ? { ...c, photo_url: null, thumb_url: null }
            : c
        )
      );
      dropPhotoFiles(row);
      showToast("Фото удалено", "🗑");
    },
    [uid, checkins, dropPhotoFiles, showToast]
  );

  /** Заметка только дополняет уже сделанную отметку и никогда её не создаёт:
      иначе печать в поле молча закрывала бы день. */
  const setNote = useCallback(
    async (habit, day, note) => {
      const value = note?.trim() || null;
      const key = ckKey(habit.id, uid, day);
      if (!checkins.some((c) => ckKey(c.habit_id, c.user_id, c.day) === key)) return false;
      setCheckins((prev) =>
        prev.map((c) =>
          ckKey(c.habit_id, c.user_id, c.day) === key ? { ...c, note: value } : c
        )
      );
      await supabase
        .from("checkins")
        .update({ note: value })
        .match({ habit_id: habit.id, user_id: uid, day });
      return true;
    },
    [uid, checkins]
  );

  // ---------- заморозка стрика ----------
  const freezeDay = useCallback(
    async (habit, day, reason) => {
      if (freezesLeftFor(habit.id, day) <= 0) {
        showToast(`На этой неделе заморозки для «${habit.title}» кончились`, "🧊");
        return false;
      }
      const row = { user_id: uid, habit_id: habit.id, day, reason: reason || null };
      const { data, error } = await supabase.from("freezes").insert(row).select().single();
      if (error) {
        showToast("Не удалось заморозить", "⚠️");
        return false;
      }
      setFreezes((prev) => (prev.some((f) => f.id === data.id) ? prev : [...prev, data]));
      showToast("День заморожен — стрик цел", "🧊");
      return true;
    },
    [uid, freezesLeftFor, showToast]
  );

  const unfreezeDay = useCallback(
    async (habit, day) => {
      setFreezes((prev) =>
        prev.filter((f) => !(f.habit_id === habit.id && f.user_id === uid && f.day === day))
      );
      await supabase.from("freezes").delete().match({ habit_id: habit.id, user_id: uid, day });
    },
    [uid]
  );

  // ---------- желания и баллы ----------
  const createWish = useCallback(
    async (draft) => {
      const maxPos = wishes.reduce((m, w) => Math.max(m, w.position || 0), 0);
      const { data, error } = await supabase
        .from("wishes")
        .insert({ ...draft, owner_id: uid, position: maxPos + 1 })
        .select()
        .single();
      if (error) throw error;
      setWishes((prev) => (prev.some((w) => w.id === data.id) ? prev : [...prev, data]));
      showToast("Желание добавлено", draft.emoji || "🎁");
    },
    [wishes, uid, showToast]
  );

  const updateWish = useCallback(async (id, patch) => {
    setWishes((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    await supabase.from("wishes").update(patch).eq("id", id);
  }, []);

  const deleteWish = useCallback(
    async (id) => {
      setWishes((prev) => prev.filter((w) => w.id !== id));
      await supabase.from("wishes").delete().eq("id", id);
      showToast("Желание удалено", "🗑");
    },
    [showToast]
  );

  const buyWish = useCallback(
    async (wish) => {
      if (points.balance < wish.price) {
        showToast("Не хватает баллов", "🪙");
        return false;
      }
      const row = {
        wish_id: wish.id,
        buyer_id: uid,
        title: wish.title,
        emoji: wish.emoji,
        price: wish.price,
      };
      const { data, error } = await supabase.from("purchases").insert(row).select().single();
      if (error) {
        showToast("Не удалось купить", "⚠️");
        return false;
      }
      setPurchases((prev) => [data, ...prev]);
      supabase.functions
        .invoke("notify", { body: { kind: "purchase", purchase_id: data.id } })
        .catch(() => {});
      showToast(`Куплено: ${wish.title}`, "🎉");
      return true;
    },
    [points.balance, uid, showToast]
  );

  const markPurchaseDone = useCallback(
    async (purchase) => {
      const patch = { status: "done", done_at: new Date().toISOString(), done_by: uid };
      setPurchases((prev) => prev.map((p) => (p.id === purchase.id ? { ...p, ...patch } : p)));
      await supabase.from("purchases").update(patch).eq("id", purchase.id);
      showToast("Исполнено", "✅");
    },
    [uid, showToast]
  );

  const cancelPurchase = useCallback(
    async (purchase) => {
      const patch = { status: "cancelled" };
      setPurchases((prev) => prev.map((p) => (p.id === purchase.id ? { ...p, ...patch } : p)));
      await supabase.from("purchases").update(patch).eq("id", purchase.id);
      showToast("Отменено, баллы вернулись", "↩️");
    },
    [showToast]
  );

  // ---------- совместные цели ----------
  const createGoal = useCallback(
    async (draft) => {
      const { data, error } = await supabase
        .from("goals")
        .insert({ ...draft, created_by: uid })
        .select()
        .single();
      if (error) throw error;
      setGoals((prev) => (prev.some((g) => g.id === data.id) ? prev : [data, ...prev]));
      showToast("Цель поставлена", draft.emoji || "🎯");
    },
    [uid, showToast]
  );

  const completeGoal = useCallback(
    async (goal) => {
      const patch = { completed_at: new Date().toISOString() };
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, ...patch } : g)));
      await supabase.from("goals").update(patch).eq("id", goal.id);
      showToast("Цель достигнута", "🏆");
    },
    [showToast]
  );

  const deleteGoal = useCallback(async (id) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
    await supabase.from("goals").delete().eq("id", id);
  }, []);

  const loadStorageUsage = useCallback(async () => {
    const { data, error } = await supabase.rpc("storage_usage");
    if (error) return null;
    const total = (data || []).reduce(
      (acc, r) => ({ bytes: acc.bytes + Number(r.bytes || 0), files: acc.files + Number(r.files || 0) }),
      { bytes: 0, files: 0 }
    );
    return { ...total, byBucket: data || [] };
  }, []);

  // ---------- задачи ----------
  const createTask = useCallback(
    async (draft) => {
      const maxPos = tasks.reduce((m, t) => Math.max(m, t.position || 0), 0);
      const row = { emoji: "📌", color: "sky", ...draft, created_by: uid, position: maxPos + 1 };
      const { data, error } = await supabase.from("tasks").insert(row).select().single();
      if (error) {
        showToast("Не удалось создать задачу", "⚠️");
        return null;
      }
      setTasks((prev) => (prev.some((t) => t.id === data.id) ? prev : [...prev, data]));
      return data;
    },
    [tasks, uid, showToast]
  );

  const updateTask = useCallback(
    async (id, patch) => {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      const { error } = await supabase.from("tasks").update(patch).eq("id", id);
      if (error) showToast(dbError(error, "Не удалось сохранить"), "⚠️");
    },
    [showToast]
  );

  const toggleTask = useCallback(
    async (task) => {
      const next = !task.done;
      const patch = {
        done: next,
        done_at: next ? new Date().toISOString() : null,
        done_by: next ? uid : null,
      };
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...patch } : t)));
      await supabase.from("tasks").update(patch).eq("id", task.id);
      return next;
    },
    [uid]
  );

  const deleteTask = useCallback(
    async (id) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      await supabase.from("tasks").delete().eq("id", id);
      showToast("Задача удалена", "🗑");
    },
    [showToast]
  );

  const clearDoneTasks = useCallback(async () => {
    const ids = tasks.filter((t) => t.done).map((t) => t.id);
    if (!ids.length) return;
    setTasks((prev) => prev.filter((t) => !t.done));
    await supabase.from("tasks").delete().in("id", ids);
    showToast(`Убрано ${ids.length}`, "🧹");
  }, [tasks, showToast]);

  // ---------- места на карте ----------
  /** Кладёт снимок места в хранилище и возвращает пару ссылок */
  const uploadPhotoFile = useCallback(
    async (file) => {
      const { full, thumb, type, ext } = await photoVariants(file);
      const base = `${uid}/places/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const [up1, up2] = await Promise.all([
        supabase.storage.from("moments").upload(`${base}.${ext}`, full, { contentType: type, upsert: true }),
        supabase.storage.from("moments").upload(`${base}-s.${ext}`, thumb, { contentType: type, upsert: true }),
      ]);
      if (up1.error) throw up1.error;
      if (up2.error) throw up2.error;
      return {
        photo_url: supabase.storage.from("moments").getPublicUrl(`${base}.${ext}`).data.publicUrl,
        thumb_url: supabase.storage.from("moments").getPublicUrl(`${base}-s.${ext}`).data.publicUrl,
      };
    },
    [uid]
  );

  const createPlace = useCallback(
    async (fields, file) => {
      if (!uid) return null;
      let shot = {};
      if (file) {
        try {
          shot = await uploadPhotoFile(file);
        } catch {
          showToast("Фото не загрузилось, место сохранили без него", "⚠️");
        }
      }
      const { data, error } = await supabase
        .from("places")
        .insert({ ...fields, ...shot, created_by: uid })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить место"), "⚠️");
        return null;
      }
      setPlaces((prev) => (prev.some((x) => x.id === data.id) ? prev : [data, ...prev]));
      supabase.functions
        .invoke("notify", { body: { kind: "place", place_id: data.id } })
        .catch(() => {});
      showToast("Место на карте", data.emoji || "📍");
      return data;
    },
    [uid, uploadPhotoFile, showToast]
  );

  const updatePlace = useCallback(
    async (id, patch, file) => {
      const before = places.find((x) => x.id === id);
      let shot = {};
      if (file) {
        try {
          shot = await uploadPhotoFile(file);
        } catch {
          showToast("Фото не загрузилось", "⚠️");
        }
      }
      const next = { ...patch, ...shot };
      setPlaces((prev) => prev.map((x) => (x.id === id ? { ...x, ...next } : x)));
      const { error } = await supabase.from("places").update(next).eq("id", id);
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return;
      }
      // старый снимок больше не нужен — иначе он навсегда останется в хранилище
      if (shot.photo_url && before?.photo_url) dropPhotoFiles(before);
    },
    [places, uploadPhotoFile, dropPhotoFiles, showToast]
  );

  const togglePlaceVisited = useCallback(
    async (place) => {
      const visited = place.status === "visited";
      const patch = visited
        ? { status: "want", visited_at: null }
        : { status: "visited", visited_at: todayISO() };
      setPlaces((prev) => prev.map((x) => (x.id === place.id ? { ...x, ...patch } : x)));
      await supabase.from("places").update(patch).eq("id", place.id);
      if (!visited) showToast("Отмечено: были", "✅");
    },
    [showToast]
  );

  const deletePlace = useCallback(
    async (id) => {
      const row = places.find((x) => x.id === id);
      setPlaces((prev) => prev.filter((x) => x.id !== id));
      await supabase.from("places").delete().eq("id", id);
      if (row) dropPhotoFiles(row);
      showToast("Место удалено", "🗑");
    },
    [places, dropPhotoFiles, showToast]
  );

  const attachPlacePhoto = useCallback(
    (place, file) => updatePlace(place.id, {}, file),
    [updatePlace]
  );

  // ---------- вишлист ----------
  const createWishItem = useCallback(
    async (fields, file) => {
      if (!uid) return null;
      let shot = {};
      if (file) {
        try {
          shot = await uploadPhotoFile(file);
        } catch {
          showToast("Фото не загрузилось, сохранили без него", "⚠️");
        }
      }
      const maxPos = wishlist.reduce((m, w) => Math.max(m, w.position || 0), 0);
      const { data, error } = await supabase
        .from("wishlist")
        .insert({ owner_id: uid, ...fields, ...shot, position: maxPos + 1, created_by: uid })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setWishlist((prev) => (prev.some((w) => w.id === data.id) ? prev : [...prev, data]));
      showToast("Добавлено в вишлист", data.emoji || "🎁");
      return data;
    },
    [uid, wishlist, uploadPhotoFile, showToast]
  );

  const updateWishItem = useCallback(
    async (id, patch, file) => {
      const before = wishlist.find((w) => w.id === id);
      let shot = {};
      if (file) {
        try {
          shot = await uploadPhotoFile(file);
        } catch {
          showToast("Фото не загрузилось", "⚠️");
        }
      }
      const next = { ...patch, ...shot };
      setWishlist((prev) => prev.map((w) => (w.id === id ? { ...w, ...next } : w)));
      const { error } = await supabase.from("wishlist").update(next).eq("id", id);
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return;
      }
      if (shot.photo_url && before?.photo_url) dropPhotoFiles(before);
    },
    [wishlist, uploadPhotoFile, dropPhotoFiles, showToast]
  );

  const toggleWishItemGot = useCallback(
    async (item) => {
      const got = item.status === "got";
      const patch = got
        ? { status: "want", got_at: null, got_by: null }
        : { status: "got", got_at: todayISO(), got_by: uid };
      setWishlist((prev) => prev.map((w) => (w.id === item.id ? { ...w, ...patch } : w)));
      await supabase.from("wishlist").update(patch).eq("id", item.id);
      if (!got) showToast("Подарено 🎉", item.emoji || "🎁");
    },
    [uid, showToast]
  );

  const deleteWishItem = useCallback(
    async (id) => {
      const row = wishlist.find((w) => w.id === id);
      setWishlist((prev) => prev.filter((w) => w.id !== id));
      await supabase.from("wishlist").delete().eq("id", id);
      if (row) dropPhotoFiles(row);
      showToast("Удалено", "🗑");
    },
    [wishlist, dropPhotoFiles, showToast]
  );

  // ---------- лечение ----------
  /** Быстрая проверка «этот приём отмечен»: med_id|day|slot */
  const takenKeys = useMemo(
    () => new Set(medTakes.map((t) => `${t.med_id}|${t.day}|${String(t.slot).slice(0, 5)}`)),
    [medTakes]
  );

  const createMed = useCallback(
    async (fields) => {
      if (!uid) return null;
      const maxPos = meds.reduce((m, x) => Math.max(m, x.position || 0), 0);
      const { data, error } = await supabase
        .from("meds")
        .insert({ ...fields, owner_id: uid, position: maxPos + 1 })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setMeds((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
      showToast("Добавлено в лечение", data.emoji || "💊");
      return data;
    },
    [uid, meds, showToast]
  );

  const updateMed = useCallback(
    async (id, patch) => {
      setMeds((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { error } = await supabase.from("meds").update(patch).eq("id", id);
      if (error) showToast(dbError(error, "Не удалось сохранить"), "⚠️");
    },
    [showToast]
  );

  const deleteMed = useCallback(
    async (id) => {
      setMeds((prev) => prev.filter((x) => x.id !== id));
      setMedTakes((prev) => prev.filter((t) => t.med_id !== id));
      await supabase.from("meds").delete().eq("id", id);
      showToast("Удалено", "🗑");
    },
    [showToast]
  );

  /** Отметить или снять конкретный приём */
  const toggleDose = useCallback(
    async (med, day, slot) => {
      if (!uid) return;
      const time = String(slot).slice(0, 5);
      const has = takenKeys.has(`${med.id}|${day}|${time}`);
      const same = (t) =>
        t.med_id === med.id && t.user_id === uid && t.day === day && String(t.slot).slice(0, 5) === time;

      if (has) {
        setMedTakes((prev) => prev.filter((t) => !same(t)));
        await supabase.from("med_takes").delete()
          .match({ med_id: med.id, user_id: uid, day, slot: time });
        return false;
      }
      setMedTakes((prev) => [...prev, {
        med_id: med.id, user_id: uid, day, slot: time, taken_at: new Date().toISOString(),
      }]);
      const { error } = await supabase.from("med_takes")
        .upsert({ med_id: med.id, user_id: uid, day, slot: time },
                { onConflict: "med_id,user_id,day,slot", ignoreDuplicates: true });
      if (error) {
        setMedTakes((prev) => prev.filter((t) => !same(t)));
        showToast(dbError(error, "Не удалось отметить"), "⚠️");
        return false;
      }
      return true;
    },
    [uid, takenKeys, showToast]
  );

  const createMedEvent = useCallback(
    async (fields) => {
      if (!uid) return null;
      const { data, error } = await supabase
        .from("med_events").insert({ ...fields, owner_id: uid }).select().single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setMedEvents((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
      showToast("Событие добавлено", data.emoji || "🧪");
      return data;
    },
    [uid, showToast]
  );

  const updateMedEvent = useCallback(
    async (id, patch) => {
      setMedEvents((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { error } = await supabase.from("med_events").update(patch).eq("id", id);
      if (error) showToast(dbError(error, "Не удалось сохранить"), "⚠️");
    },
    [showToast]
  );

  const toggleMedEvent = useCallback(
    async (item) => {
      const patch = item.done
        ? { done: false, done_at: null }
        : { done: true, done_at: new Date().toISOString() };
      setMedEvents((prev) => prev.map((x) => (x.id === item.id ? { ...x, ...patch } : x)));
      await supabase.from("med_events").update(patch).eq("id", item.id);
      if (!patch.done) return;
      showToast("Готово", "✅");
    },
    [showToast]
  );

  const deleteMedEvent = useCallback(
    async (id) => {
      setMedEvents((prev) => prev.filter((x) => x.id !== id));
      await supabase.from("med_events").delete().eq("id", id);
      showToast("Удалено", "🗑");
    },
    [showToast]
  );

  // ---------- деньги ----------
  const createEnvelope = useCallback(
    async (fields) => {
      if (!uid) return null;
      const maxPos = envelopes.reduce((m, x) => Math.max(m, x.position || 0), 0);
      const { data, error } = await supabase
        .from("fin_envelopes")
        .insert({ ...fields, owner_id: uid, position: maxPos + 1 })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setEnvelopes((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
      return data;
    },
    [uid, envelopes, showToast]
  );

  const updateEnvelope = useCallback(
    async (id, patch) => {
      setEnvelopes((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { error } = await supabase.from("fin_envelopes").update(patch).eq("id", id);
      if (error) showToast(dbError(error, "Не удалось сохранить"), "⚠️");
    },
    [showToast]
  );

  const deleteEnvelope = useCallback(
    async (id) => {
      setEnvelopes((prev) => prev.filter((x) => x.id !== id));
      // операции не трогаем: они останутся в истории кошелька без конверта
      setFinOps((prev) => prev.map((o) => (o.envelope_id === id ? { ...o, envelope_id: null } : o)));
      await supabase.from("fin_envelopes").delete().eq("id", id);
      showToast("Раздел удалён", "🗑");
    },
    [showToast]
  );

  const addFinOp = useCallback(
    async (fields) => {
      if (!uid) return null;
      // комиссию считает экран: она бывает не на каждом снятии, а хранится
      // рядом с операцией — процент могли поменять, история должна остаться
      const { data, error } = await supabase
        .from("fin_ops").insert({ fee: 0, ...fields, owner_id: uid }).select().single();
      if (error) {
        showToast(dbError(error, "Не удалось записать"), "⚠️");
        return null;
      }
      setFinOps((prev) => (prev.some((x) => x.id === data.id) ? prev : [data, ...prev]));
      return data;
    },
    [uid, showToast]
  );

  // правку показываем сразу, но если база отказала — возвращаем как было:
  // иначе на экране деньги посчитаны по одному, а в базе лежит другое
  const updateFinOp = useCallback(
    async (id, patch) => {
      let before = null;
      setFinOps((prev) => prev.map((o) => {
        if (o.id !== id) return o;
        before = o;
        return { ...o, ...patch };
      }));
      const { error } = await supabase.from("fin_ops").update(patch).eq("id", id);
      if (error) {
        if (before) setFinOps((prev) => prev.map((o) => (o.id === id ? before : o)));
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return false;
      }
      return true;
    },
    [showToast]
  );

  const deleteFinOp = useCallback(
    async (id) => {
      let before = null;
      setFinOps((prev) => {
        before = prev.find((x) => x.id === id) || null;
        return prev.filter((x) => x.id !== id);
      });
      const { error } = await supabase.from("fin_ops").delete().eq("id", id);
      if (error) {
        if (before) setFinOps((prev) => (prev.some((x) => x.id === id) ? prev : [before, ...prev]));
        showToast(dbError(error, "Не удалось удалить"), "⚠️");
        return false;
      }
      showToast("Запись удалена", "🗑");
      return true;
    },
    [showToast]
  );

  // ---------- цели-накопления ----------
  const createGoalSaving = useCallback(
    async (fields) => {
      if (!uid) return null;
      const maxPos = finGoals.reduce((m, g) => Math.max(m, g.position || 0), 0);
      const { data, error } = await supabase
        .from("fin_goals")
        .insert({ ...fields, owner_id: uid, position: maxPos + 1 })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setFinGoals((prev) => (prev.some((g) => g.id === data.id) ? prev : [...prev, data]));
      return data;
    },
    [uid, finGoals, showToast]
  );

  const updateGoalSaving = useCallback(
    async (id, patch) => {
      let before = null;
      setFinGoals((prev) => prev.map((g) => {
        if (g.id !== id) return g;
        before = g;
        return { ...g, ...patch };
      }));
      const { error } = await supabase.from("fin_goals").update(patch).eq("id", id);
      if (error) {
        if (before) setFinGoals((prev) => prev.map((g) => (g.id === id ? before : g)));
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return false;
      }
      return true;
    },
    [showToast]
  );

  const deleteGoalSaving = useCallback(
    async (id) => {
      setFinGoals((prev) => prev.filter((g) => g.id !== id));
      // откладывания оставляем в истории, просто без привязки
      setFinOps((prev) => prev.map((o) => (o.goal_id === id ? { ...o, goal_id: null } : o)));
      await supabase.from("fin_goals").delete().eq("id", id);
      showToast("Цель удалена", "🗑");
    },
    [showToast]
  );

  // ---------- тренировки ----------
  const nextPos = (list) => list.reduce((m, x) => Math.max(m, x.position || 0), 0) + 1;

  const createWorkout = useCallback(
    async (fields) => {
      if (!uid) return null;
      const { data, error } = await supabase
        .from("workouts")
        .insert({ ...fields, owner_id: uid, position: nextPos(workouts) })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setWorkouts((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
      showToast("Тренировка добавлена", data.emoji || "🏋️");
      return data;
    },
    [uid, workouts, showToast]
  );

  const updateWorkout = useCallback(
    async (id, patch) => {
      const before = workouts.find((x) => x.id === id);
      setWorkouts((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { error } = await supabase.from("workouts").update(patch).eq("id", id);
      if (error) {
        if (before) setWorkouts((prev) => prev.map((x) => (x.id === id ? before : x)));
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return false;
      }
      return true;
    },
    [workouts, showToast]
  );

  /** Программу удаляем, а проведённые тренировки остаются в истории */
  const deleteWorkout = useCallback(
    async (id) => {
      setWorkouts((prev) => prev.filter((x) => x.id !== id));
      setWorkoutBlocks((prev) => prev.filter((x) => x.workout_id !== id));
      setWorkoutExercises((prev) => prev.filter((x) => x.workout_id !== id));
      setWorkoutSessions((prev) =>
        prev.map((s) => (s.workout_id === id ? { ...s, workout_id: null } : s))
      );
      const { error } = await supabase.from("workouts").delete().eq("id", id);
      showToast(error ? dbError(error, "Не удалось удалить") : "Удалено", error ? "⚠️" : "🗑");
    },
    [showToast]
  );

  const createBlock = useCallback(
    async (workoutId, fields) => {
      if (!uid) return null;
      const mine = workoutBlocks.filter((b) => b.workout_id === workoutId);
      const { data, error } = await supabase
        .from("workout_blocks")
        .insert({ ...fields, workout_id: workoutId, owner_id: uid, position: nextPos(mine) })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setWorkoutBlocks((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
      return data;
    },
    [uid, workoutBlocks, showToast]
  );

  const updateBlock = useCallback(
    async (id, patch) => {
      const before = workoutBlocks.find((x) => x.id === id);
      setWorkoutBlocks((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { error } = await supabase.from("workout_blocks").update(patch).eq("id", id);
      if (error) {
        if (before) setWorkoutBlocks((prev) => prev.map((x) => (x.id === id ? before : x)));
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return false;
      }
      return true;
    },
    [workoutBlocks, showToast]
  );

  /** Раздел убираем, упражнения из него не теряем — они просто остаются без раздела */
  const deleteBlock = useCallback(
    async (id) => {
      setWorkoutBlocks((prev) => prev.filter((x) => x.id !== id));
      setWorkoutExercises((prev) =>
        prev.map((e) => (e.block_id === id ? { ...e, block_id: null } : e))
      );
      const { error } = await supabase.from("workout_blocks").delete().eq("id", id);
      if (error) showToast(dbError(error, "Не удалось удалить"), "⚠️");
    },
    [showToast]
  );

  const reorderBlocks = useCallback(async (orderedIds) => {
    setWorkoutBlocks((prev) => {
      const pos = new Map(orderedIds.map((id, i) => [id, i]));
      return prev.map((b) => (pos.has(b.id) ? { ...b, position: pos.get(b.id) } : b));
    });
    await Promise.all(
      orderedIds.map((id, i) => supabase.from("workout_blocks").update({ position: i }).eq("id", id))
    );
  }, []);

  const createExercise = useCallback(
    async (workoutId, fields) => {
      if (!uid) return null;
      const mine = workoutExercises.filter((e) => e.workout_id === workoutId);
      const { data, error } = await supabase
        .from("workout_exercises")
        .insert({ ...fields, workout_id: workoutId, owner_id: uid, position: nextPos(mine) })
        .select()
        .single();
      if (error) {
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return null;
      }
      setWorkoutExercises((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
      return data;
    },
    [uid, workoutExercises, showToast]
  );

  const updateExercise = useCallback(
    async (id, patch) => {
      const before = workoutExercises.find((x) => x.id === id);
      setWorkoutExercises((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { error } = await supabase.from("workout_exercises").update(patch).eq("id", id);
      if (error) {
        if (before) setWorkoutExercises((prev) => prev.map((x) => (x.id === id ? before : x)));
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return false;
      }
      return true;
    },
    [workoutExercises, showToast]
  );

  /** Упражнение убрано из плана, но записанные подходы остаются в истории */
  const deleteExercise = useCallback(
    async (id) => {
      setWorkoutExercises((prev) => prev.filter((x) => x.id !== id));
      setWorkoutSets((prev) =>
        prev.map((s) => (s.exercise_id === id ? { ...s, exercise_id: null } : s))
      );
      const { error } = await supabase.from("workout_exercises").delete().eq("id", id);
      if (error) showToast(dbError(error, "Не удалось удалить"), "⚠️");
    },
    [showToast]
  );

  const reorderExercises = useCallback(async (orderedIds) => {
    setWorkoutExercises((prev) => {
      const pos = new Map(orderedIds.map((id, i) => [id, i]));
      return prev.map((e) => (pos.has(e.id) ? { ...e, position: pos.get(e.id) } : e));
    });
    await Promise.all(
      orderedIds.map((id, i) =>
        supabase.from("workout_exercises").update({ position: i }).eq("id", id)
      )
    );
  }, []);

  /**
   * Открывает тренировку этого дня. Повторный запуск той же программы в тот
   * же день продолжает начатую, а не плодит вторую: в зале легко нажать дважды.
   */
  const startSession = useCallback(
    async (workout, day = todayISO()) => {
      if (!uid) return null;
      const local = workoutSessions.find(
        (s) => s.owner_id === uid && s.workout_id === workout.id && s.day === day
      );
      if (local) return local;
      const row = {
        owner_id: uid,
        workout_id: workout.id,
        title: workout.title,
        emoji: workout.emoji || "🏋️",
        color: workout.color || "lime",
        day,
      };
      const { data, error } = await supabase.from("workout_sessions").insert(row).select().single();
      if (error) {
        // 23505 = уже есть такая строка: тренировку начали с другого устройства
        if (error.code === "23505") {
          const { data: found } = await supabase
            .from("workout_sessions")
            .select("*")
            .match({ owner_id: uid, workout_id: workout.id, day })
            .maybeSingle();
          if (found) {
            setWorkoutSessions((prev) =>
              prev.some((x) => x.id === found.id) ? prev : [found, ...prev]
            );
            return found;
          }
        }
        showToast(dbError(error, "Не удалось начать тренировку"), "⚠️");
        return null;
      }
      setWorkoutSessions((prev) => (prev.some((x) => x.id === data.id) ? prev : [data, ...prev]));
      return data;
    },
    [uid, workoutSessions, showToast]
  );

  const updateSession = useCallback(
    async (id, patch) => {
      const before = workoutSessions.find((x) => x.id === id);
      setWorkoutSessions((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      const { error } = await supabase.from("workout_sessions").update(patch).eq("id", id);
      if (error) {
        if (before) setWorkoutSessions((prev) => prev.map((x) => (x.id === id ? before : x)));
        showToast(dbError(error, "Не удалось сохранить"), "⚠️");
        return false;
      }
      return true;
    },
    [workoutSessions, showToast]
  );

  const finishSession = useCallback(
    async (session) => {
      const patch = session.finished_at
        ? { finished_at: null }
        : { finished_at: new Date().toISOString() };
      const ok = await updateSession(session.id, patch);
      if (ok && patch.finished_at) showToast("Тренировка закрыта", "💪");
      return ok;
    },
    [updateSession, showToast]
  );

  const deleteSession = useCallback(
    async (id) => {
      setWorkoutSessions((prev) => prev.filter((x) => x.id !== id));
      setWorkoutSets((prev) => prev.filter((x) => x.session_id !== id));
      const { error } = await supabase.from("workout_sessions").delete().eq("id", id);
      showToast(error ? dbError(error, "Не удалось удалить") : "Тренировка удалена", error ? "⚠️" : "🗑");
    },
    [showToast]
  );

  /**
   * Записывает подход. Повторная запись того же номера правит строку, а не
   * добавляет новую: в зале подход переписывают, если ошиблись с весом.
   */
  const logSet = useCallback(
    async (session, ex, setNo, values) => {
      if (!uid || !session) return false;
      const existing = workoutSets.find(
        (s) => s.session_id === session.id && s.exercise_id === ex.id && s.set_no === setNo
      );
      const fields = {
        weight: values.weight ?? null,
        reps: values.reps ?? null,
        seconds: values.seconds ?? null,
        distance: values.distance ?? null,
      };

      if (existing) {
        setWorkoutSets((prev) =>
          prev.map((s) => (s.id === existing.id ? { ...s, ...fields } : s))
        );
        // запись ещё не доехала до базы — правим само задание в очереди
        if (String(existing.id).startsWith("tmp-")) {
          setQueue((q) => q.map((j) =>
            j.what === "set" && j.row.session_id === session.id
              && j.row.exercise_id === ex.id && j.row.set_no === setNo
              ? { ...j, row: { ...j.row, ...fields } }
              : j));
          return true;
        }
        const { error } = await supabase.from("workout_sets").update(fields).eq("id", existing.id);
        if (error) {
          setWorkoutSets((prev) => prev.map((s) => (s.id === existing.id ? existing : s)));
          showToast(dbError(error, "Не удалось записать подход"), "⚠️");
          return false;
        }
        return true;
      }

      const row = {
        ...fields,
        session_id: session.id,
        exercise_id: ex.id,
        owner_id: uid,
        title: ex.title,
        kind: ex.kind || "weight",
        set_no: setNo,
        day: session.day,
      };
      const temp = { ...row, id: `tmp-${session.id}-${ex.id}-${setNo}` };
      setWorkoutSets((prev) => [...prev, temp]);

      // в зале связи обычно нет: подход не теряем, а кладём в очередь
      if (!navigator.onLine) {
        setQueue((q) => [
          ...q.filter((j) => !(j.what === "set" && j.row.session_id === session.id
            && j.row.exercise_id === ex.id && j.row.set_no === setNo)),
          { what: "set", row },
        ]);
        return true;
      }

      const { data, error } = await supabase.from("workout_sets").insert(row).select().single();
      if (!error) {
        setWorkoutSets((prev) => prev.map((s) => (s.id === temp.id ? data : s)));
        return true;
      }

      // 23505 = такой подход уже есть. Бывает от двойного нажатия и когда
      // подход записали с другого телефона: тогда не ругаемся, а правим
      // существующую строку — иначе отметка просто не проходила.
      if (error.code === "23505") {
        const { data: found } = await supabase
          .from("workout_sets")
          .select("*")
          .match({ session_id: session.id, exercise_id: ex.id, set_no: setNo })
          .maybeSingle();
        if (found) {
          const { data: fixed } = await supabase
            .from("workout_sets").update(fields).eq("id", found.id).select().single();
          const saved = fixed || { ...found, ...fields };
          setWorkoutSets((prev) => {
            const rest = prev.filter((s) => s.id !== temp.id && s.id !== saved.id);
            return [...rest, saved];
          });
          return true;
        }
      }

      setWorkoutSets((prev) => prev.filter((s) => s.id !== temp.id));
      showToast(dbError(error, "Не удалось записать подход"), "⚠️");
      return false;
    },
    [uid, workoutSets, showToast]
  );

  const deleteSet = useCallback(
    async (id) => {
      const before = workoutSets.find((s) => s.id === id);
      setWorkoutSets((prev) => prev.filter((s) => s.id !== id));
      // подход, который ещё не доехал до базы, достаточно убрать из очереди
      if (String(id).startsWith("tmp-")) {
        setQueue((q) => q.filter((j) => !(j.what === "set" && before
          && j.row.session_id === before.session_id
          && j.row.exercise_id === before.exercise_id
          && j.row.set_no === before.set_no)));
        return true;
      }
      const { error } = await supabase.from("workout_sets").delete().eq("id", id);
      if (error && before) {
        setWorkoutSets((prev) => [...prev, before]);
        showToast(dbError(error, "Не удалось убрать подход"), "⚠️");
        return false;
      }
      return true;
    },
    [workoutSets, showToast]
  );

  // ---------- набор вкладок ----------
  const setTabGap = useCallback((v) => {
    const clamped = Math.max(TAB_GAP_MIN, Math.min(TAB_GAP_MAX, Math.round(v)));
    setTabGapState(clamped);
    writeCache("tabGap", clamped);
  }, []);

  const theme = useMemo(() => me?.theme ?? null, [me]);
  const setTheme = useCallback((id) => updateProfile({ theme: id }), [updateProfile]);

  const tabs = useMemo(() => me?.tabs ?? null, [me]);
  const setTabs = useCallback((next) => updateProfile({ tabs: next }), [updateProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setHabits([]); setCheckins([]); setEvents([]); setAchievements([]); setProfiles([]);
    setFreezes([]); setWishes([]); setPurchases([]); setGoals([]); setTasks([]); setPlaces([]); setWishlist([]);
    setMeds([]); setMedTakes([]); setMedEvents([]); setEnvelopes([]); setFinOps([]); setFinGoals([]);
    setWorkouts([]); setWorkoutBlocks([]); setWorkoutExercises([]);
    setWorkoutSessions([]); setWorkoutSets([]);
  }, []);

  const value = {
    session, uid, me, partner, profiles,
    habits, checkins, events, achievements, prefs,
    freezes, wishes, purchases, goals, tasks, places, wishlist, points, photos, freezesLeftFor,
    meds, medTakes, medEvents, takenKeys,
    envelopes, finOps, finGoals, tabs, tabGap, theme,
    workouts, workoutBlocks, workoutExercises, workoutSessions, workoutSets,
    missing,
    loading, online, pendingCount: queue.length, toast,
    isDone, doneSetFor, partialSetFor, partsOf, freezeSetFor, checkinFor,
    toggleCheckin, nudge, react,
    createHabit, updateHabit, deleteHabit, completeHabit, archiveHabit, restoreHabit, reorderHabits,
    attachPhoto, removePhoto, setNote, loadStorageUsage,
    freezeDay, unfreezeDay,
    createWish, updateWish, deleteWish, buyWish, markPurchaseDone, cancelPurchase,
    createGoal, completeGoal, deleteGoal,
    createTask, updateTask, toggleTask, deleteTask, clearDoneTasks,
    createPlace, updatePlace, togglePlaceVisited, deletePlace, attachPlacePhoto,
    createWishItem, updateWishItem, toggleWishItemGot, deleteWishItem,
    createMed, updateMed, deleteMed, toggleDose,
    createMedEvent, updateMedEvent, toggleMedEvent, deleteMedEvent,
    createEnvelope, updateEnvelope, deleteEnvelope,
    addFinOp, updateFinOp, deleteFinOp, setTabs, setTabGap,
    createGoalSaving, updateGoalSaving, deleteGoalSaving,
    createWorkout, updateWorkout, deleteWorkout,
    createBlock, updateBlock, deleteBlock, reorderBlocks,
    createExercise, updateExercise, deleteExercise, reorderExercises,
    startSession, updateSession, finishSession, deleteSession,
    logSet, deleteSet,
    updateProfile, updatePrefs, setTheme, signOut, reload: loadAll, showToast,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
