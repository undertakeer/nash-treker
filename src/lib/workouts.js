import { WEEKDAY_SHORT, addDays, diffDays, isoWeekday, plural, todayISO } from "./date";

/** Виды упражнений: от них зависит, что вписывать в подход */
export const EX_KINDS = [
  { id: "weight", label: "С весом", hint: "подходы × повторы × вес", emoji: "🏋️" },
  { id: "reps", label: "На повторы", hint: "подходы × повторы, без веса", emoji: "🤸" },
  { id: "time", label: "На время", hint: "подходы × секунды — планка, вис", emoji: "⏱" },
  { id: "cardio", label: "Кардио", hint: "минуты и километры", emoji: "🏃" },
];

export const kindOf = (id) => EX_KINDS.find((k) => k.id === id) || EX_KINDS[0];

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Половинки блинов нужны, лишние нули — нет: 62.5 → «62,5», 60.0 → «60» */
export function kg(v) {
  const n = Math.round(num(v) * 100) / 100;
  return String(n).replace(".", ",");
}

/**
 * Разбор числа из поля ввода. Поле текстовое: type="number" молча съедает
 * запятую, и «62,5» приходит пустой строкой.
 */
export function parseNum(raw) {
  const s = String(raw ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!s || s === "." || !/^\d*\.?\d*$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** То, что можно оставить в поле во время набора */
export function cleanNumInput(raw) {
  const s = String(raw ?? "").replace(/[^\d.,]/g, "").replace(",", ".");
  const [head, ...rest] = s.split(".");
  return rest.length ? `${head}.${rest.join("").slice(0, 2)}` : head;
}

/** Значение для поля ввода: ноль и пусто выглядят одинаково — пустой строкой */
export const plainNum = (v) => (num(v) ? String(num(v)).replace(".", ",") : "");

/** «45 сек», «1 мин», «1:30», «20 мин» */
export function secLabel(v) {
  const s = Math.round(num(v));
  if (!s) return "—";
  if (s < 60) return `${s} сек`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  if (!rest) return `${m} мин`;
  return `${m}:${String(rest).padStart(2, "0")}`;
}

/** Тренировка стоит в расписании на этот день */
export function isWorkoutDay(w, iso) {
  if (w.status !== "active") return false;
  const days = w.weekdays || [];
  return days.includes(isoWeekday(iso));
}

export function scheduleLabel(w) {
  const d = (w.weekdays || []).slice().sort((a, b) => a - b);
  if (!d.length) return "без расписания";
  if (d.length === 7) return "каждый день";
  return d.map((x) => WEEKDAY_SHORT[x - 1]).join(", ");
}

/** Что написано в плане: «3 × 8 · 60 кг» */
export function targetLabel(ex) {
  const sets = ex.target_sets || 1;
  const reps = ex.target_reps;
  switch (ex.kind) {
    case "reps":
      return reps ? `${sets} × ${reps}` : setsLabel(sets);
    case "time":
      return `${sets} × ${secLabel(ex.target_seconds)}`;
    case "cardio": {
      const parts = [];
      if (num(ex.target_seconds)) parts.push(secLabel(ex.target_seconds));
      if (num(ex.target_distance)) parts.push(`${kg(ex.target_distance)} км`);
      return parts.join(" · ") || "как пойдёт";
    }
    default: {
      const base = reps ? `${sets} × ${reps}` : setsLabel(sets);
      return num(ex.target_weight) ? `${base} · ${kg(ex.target_weight)} кг` : base;
    }
  }
}

/** Что сделано в подходе: «60 × 8», «45 сек», «3,2 км» */
export function setLabel(s, kind = s.kind) {
  switch (kind) {
    case "reps":
      return `${num(s.reps)}`;
    case "time":
      return secLabel(s.seconds);
    case "cardio": {
      const parts = [];
      if (num(s.seconds)) parts.push(secLabel(s.seconds));
      if (num(s.distance)) parts.push(`${kg(s.distance)} км`);
      return parts.join(" · ") || "—";
    }
    default:
      return num(s.weight) ? `${kg(s.weight)} × ${num(s.reps)}` : `${num(s.reps)} раз`;
  }
}

/** По какому числу считаем прогресс и единица для подписи */
export function topOf(s, kind = s.kind) {
  switch (kind) {
    case "reps":
      return num(s.reps);
    case "time":
      return num(s.seconds);
    case "cardio":
      return num(s.distance) || num(s.seconds);
    default:
      return num(s.weight);
  }
}

export function unitOf(kind) {
  switch (kind) {
    case "reps":
      return "раз";
    case "time":
      return "сек";
    case "cardio":
      return "км";
    default:
      return "кг";
  }
}

/** Оценка максимума на один раз по Эпли: 60 кг × 8 ≈ 76 кг */
export function oneRepMax(weight, reps) {
  const w = num(weight);
  const r = num(reps);
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

/** Лучший подход: сначала по главному числу, при равном — по повторам */
export function bestSet(sets, kind) {
  let best = null;
  for (const s of sets) {
    const k = kind || s.kind;
    if (!best) { best = s; continue; }
    const a = topOf(s, k);
    const b = topOf(best, k);
    if (a > b || (a === b && num(s.reps) > num(best.reps))) best = s;
  }
  return best;
}

/** Тоннаж: сумма вес × повторы по всем подходам */
export const volume = (sets) =>
  Math.round(sets.reduce((sum, s) => sum + num(s.weight) * num(s.reps), 0) * 10) / 10;

const byDayAsc = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);

/** Подходы, сгруппированные по дням: по точке на тренировку */
export function dayPoints(sets, kind) {
  const map = new Map();
  for (const s of sets) {
    const list = map.get(s.day) || [];
    list.push(s);
    map.set(s.day, list);
  }
  return [...map.entries()]
    .map(([day, list]) => {
      const k = kind || list[0]?.kind;
      const best = bestSet(list, k);
      return {
        day,
        top: topOf(best || {}, k),
        reps: num(best?.reps),
        orm: oneRepMax(best?.weight, best?.reps),
        volume: volume(list),
        sets: list.length,
      };
    })
    .sort(byDayAsc);
}

/**
 * Насколько прибавил за окно дней. Если внутри окна всего одна тренировка,
 * сравнивать нечего — берём последнюю до окна, иначе «прибавка» была бы нулём
 * на любой первой тренировке месяца.
 */
export function exerciseProgress(sets, { days = 30, today = todayISO(), kind } = {}) {
  const points = dayPoints(sets, kind);
  if (!points.length) return null;
  const from = addDays(today, -days + 1);
  const inside = points.filter((p) => p.day >= from);
  const before = points.filter((p) => p.day < from);
  const end = points[points.length - 1];
  const start = inside.length > 1 ? inside[0] : before[before.length - 1] || end;
  const delta = Math.round((end.top - start.top) * 10) / 10;
  const percent = start.top > 0 ? Math.round((delta / start.top) * 100) : 0;
  return {
    points, inside, start, end, delta, percent, days,
    sessions: inside.length,
    best: points.reduce((m, p) => Math.max(m, p.top), 0),
    stale: diffDays(today, end.day),
  };
}

/** «+5 кг за месяц», «пока ровно», «−2,5 кг» */
export function deltaLabel(p, kind) {
  if (!p) return "нет записей";
  if (!p.delta) return "держится";
  const sign = p.delta > 0 ? "+" : "−";
  return `${sign}${kg(Math.abs(p.delta))} ${unitOf(kind)}`;
}

/** Разделы с их упражнениями; упражнения без раздела — отдельной группой в конце */
export function groupByBlock(blocks, exercises) {
  const pos = (a, b) => (a.position || 0) - (b.position || 0);
  const known = new Set(blocks.map((b) => b.id));
  const groups = blocks.slice().sort(pos).map((block) => ({
    block,
    items: exercises.filter((e) => e.block_id === block.id).sort(pos),
  }));
  const loose = exercises.filter((e) => !e.block_id || !known.has(e.block_id)).sort(pos);
  if (loose.length) groups.push({ block: null, items: loose });
  return groups;
}

/** Сколько подходов запланировано и сколько уже сделано */
export function sessionStats(exercises, sets) {
  const planned = exercises.reduce((s, e) => s + (e.target_sets || 1), 0);
  const done = sets.length;
  return {
    planned,
    done,
    percent: planned ? Math.min(100, Math.round((done / planned) * 100)) : done ? 100 : 0,
    volume: volume(sets),
    exercisesDone: new Set(sets.map((s) => s.exercise_id)).size,
  };
}

/** Прошлый раз: подходы того же упражнения из самой свежей другой тренировки */
export function previousSets(sets, exerciseId, exceptSessionId) {
  const mine = sets.filter((s) => s.exercise_id === exerciseId && s.session_id !== exceptSessionId);
  if (!mine.length) return null;
  const last = mine.reduce((m, s) => (s.day > m.day ? s : m), mine[0]);
  const list = mine
    .filter((s) => s.session_id === last.session_id)
    .sort((a, b) => (a.set_no || 0) - (b.set_no || 0));
  return { day: last.day, sets: list };
}

/** Строка «в прошлый раз: 60 × 8, 60 × 8, 62,5 × 6» */
export function previousLabel(prev, kind) {
  if (!prev) return "";
  return prev.sets.map((s) => setLabel(s, kind)).join(", ");
}

/**
 * Что подставить в очередной подход. Порядок такой, чтобы в зале не
 * приходилось набирать одно и то же: уже записанный подход → предыдущий
 * подход этой же тренировки (вес обычно тот же) → тот же номер подхода в
 * прошлый раз → последний подход прошлого раза → рабочий вес из плана.
 */
export function setDraft(ex, { logged, prev, no, done = [] }) {
  const earlier = done
    .filter((s) => (s.set_no || 0) < (no ?? Infinity))
    .sort((a, b) => (a.set_no || 0) - (b.set_no || 0))
    .pop();
  const same = prev?.sets?.find((s) => s.set_no === (logged?.set_no ?? no));
  const fallback = prev?.sets?.[prev.sets.length - 1];
  const from = logged || earlier || same || fallback || null;
  return {
    weight: num(from?.weight) || num(ex.target_weight) || 0,
    reps: num(from?.reps) || num(ex.target_reps) || 0,
    seconds: num(from?.seconds) || num(ex.target_seconds) || 0,
    distance: num(from?.distance) || num(ex.target_distance) || 0,
  };
}

/** Сколько подходов рисуем: план, но не меньше того, что уже отмечено */
export function setRows(ex, logged) {
  const planned = Math.max(1, ex.target_sets || 1);
  const top = logged.reduce((m, s) => Math.max(m, s.set_no || 0), 0);
  const n = Math.max(planned, top);
  return Array.from({ length: n }, (_, i) => {
    const no = i + 1;
    return { no, set: logged.find((s) => s.set_no === no) || null, extra: no > planned };
  });
}

/** Длительность тренировки: «48 мин», «1 ч 12 мин» */
export function durationLabel(session) {
  if (!session?.started_at) return "";
  const end = session.finished_at ? new Date(session.finished_at) : new Date();
  const mins = Math.max(0, Math.round((end - new Date(session.started_at)) / 60000));
  if (mins < 60) return `${plural(mins, "минута", "минуты", "минут")}`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} ч ${m} мин` : `${h} ч`;
}

/** «1 подход», «2 подхода», «15 подходов» */
export const setsLabel = (n) => plural(n, "подход", "подхода", "подходов");

/** «1 тренировка», «2 тренировки», «5 тренировок» */
export const trainingsLabel = (n) => plural(n, "тренировка", "тренировки", "тренировок");

/** «1 раздел», «2 раздела», «5 разделов» */
export const blocksLabel = (n) => plural(n, "раздел", "раздела", "разделов");

/** Нормальные значения отдыха между подходами */
export const REST_PRESETS = [0, 60, 90, 120, 180, 300];
