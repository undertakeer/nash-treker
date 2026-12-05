import { diffDays, fromISO, plural, todayISO } from "./date";

/**
 * Оформление приложения. Добавлять новые сюда: экран выбора строится из
 * этого списка сам. `season` — когда тему включать, если выбрано «по сезону».
 */
export const THEMES = [
  {
    id: "none",
    label: "Без оформления",
    emoji: "▫️",
    hint: "Обычный вид в любое время года",
  },
  {
    id: "ny",
    label: "Новый год",
    emoji: "🎄",
    hint: "Снег над экраном, ёлка в шапке и отсчёт до боя курантов",
    // с 1 декабря по 14 января: старый Новый год тоже застаём
    season: { from: "12-01", to: "01-14" },
  },
];

export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

/** Сезонная тема подходит этой дате */
function inSeason(theme, iso) {
  if (!theme.season) return false;
  const md = iso.slice(5);
  const { from, to } = theme.season;
  // промежуток через новый год: 12-01 … 01-14
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}

/**
 * Какая тема сейчас включена. null в профиле — «по сезону»: сама появляется
 * в декабре и уходит в середине января, руками ничего делать не надо.
 */
export function activeTheme(saved, iso = todayISO()) {
  if (saved && saved !== "auto") return themeById(saved);
  const seasonal = THEMES.find((t) => inSeason(t, iso));
  return seasonal || themeById("none");
}

/** Следующее 1 января от этой даты */
function newYearFrom(iso) {
  const d = fromISO(iso);
  const year = d.getMonth() === 0 && d.getDate() === 1 ? d.getFullYear() : d.getFullYear() + 1;
  return `${year}-01-01`;
}

/**
 * Сколько осталось до Нового года. В сам праздник и первые дни января
 * показываем поздравление, а не отсчёт в 365 дней.
 */
export function newYearCountdown(iso = todayISO()) {
  const md = iso.slice(5);
  const year = Number(iso.slice(0, 4));
  if (md === "01-01") return { fresh: true, year, text: `С Новым годом! ${year} 🎉` };
  if (md < "01-08") return { fresh: true, year, text: `${year}-й уже идёт 🎉` };
  const left = diffDays(newYearFrom(iso), iso);
  const nextYear = Number(newYearFrom(iso).slice(0, 4));
  return { fresh: false, year: nextYear, left, text: `до ${nextYear}-го ${plural(left, "день", "дня", "дней")}` };
}
