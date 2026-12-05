import { JSDOM } from "jsdom";
import fs from "node:fs";
import path from "node:path";
import { authSeed } from "./seed.mjs";

const dist = process.argv[2];
const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const errors = [];

const dom = new JSDOM(html, {
  url: "http://localhost/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const { window } = dom;

// заглушки того, чего в jsdom нет
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
window.scrollTo = () => {};
window.fetch = async () => { throw new Error("offline in smoke test"); };
Object.defineProperty(window.navigator, "serviceWorker", {
  configurable: true,
  value: {
    register: async () => ({ scope: "/" }),
    getRegistration: async () => undefined,
    ready: new Promise(() => {}),
    addEventListener() {},
  },
});
Object.defineProperty(window.navigator, "onLine", { value: false, configurable: true });
window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
window.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
class FakeWS {
  constructor() { this.readyState = 0; }
  send() {} close() {} addEventListener() {} removeEventListener() {}
}
FakeWS.CONNECTING = 0; FakeWS.OPEN = 1; FakeWS.CLOSING = 2; FakeWS.CLOSED = 3;
window.WebSocket = FakeWS;
globalThis.WebSocket = FakeWS;

window.onerror = (msg) => errors.push(String(msg));
window.addEventListener("error", (e) => errors.push(String(e.message || e.error)));
window.addEventListener("unhandledrejection", () => {});

const g = window;
for (const key of ["window", "document", "navigator", "location", "localStorage", "HTMLElement", "Element", "Node", "CustomEvent", "Event", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "MutationObserver", "ResizeObserver", "IntersectionObserver"]) {
  if (g[key] !== undefined) globalThis[key] = g[key];
}
globalThis.self = g;

// режим «внутри приложения»: подкладываем сессию, экраны рисуются на кэше
if (process.argv[3] === "auth") {
  for (const [k, v] of Object.entries(authSeed())) window.localStorage.setItem(k, v);
}

// config.js
const cfg = fs.readFileSync(path.join(dist, "config.js"), "utf8");
new Function("window", cfg)(g);

// точку входа берём из index.html: рядом лежат и другие куски сборки
const entry = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
if (!entry) { console.error("в index.html нет модуля-точки входа"); process.exit(1); }
const code = fs.readFileSync(path.join(dist, entry.replace(/^\.?\//, "")), "utf8");

// jsdom не умеет ES-модули, а бандл содержит import.meta (его тянет maplibre)
const shimmed = code.replace(/\bimport\.meta\b/g, "__importMeta");

try {
  new Function("window", "document", "self", "globalThis", "__importMeta", shimmed)(
    g, g.document, g, globalThis, { url: "http://localhost/" },
  );
} catch (e) {
  errors.push("THROW: " + e.message);
}

await new Promise((r) => setTimeout(r, 900));

const root = g.document.getElementById("root");
const mounted = root && root.innerHTML.trim().length > 0;

// прощёлкиваем экраны и шторки — большинство падений живёт именно там
const steps = [];
if (mounted && process.argv[3] === "auth") {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const click = async (label, { exact = false } = {}) => {
    const nodes = [...g.document.querySelectorAll('button, [role="button"]')];
    const hit = nodes.find((n) => {
      const t = (n.textContent || "").replace(/\s+/g, " ").trim();
      return exact ? t === label : t.includes(label);
    });
    if (!hit) { steps.push(`НЕ НАЙДЕНО: ${label}`); return false; }
    const before = errors.length;
    hit.dispatchEvent(new g.MouseEvent("click", { bubbles: true, cancelable: true }));
    await sleep(450);
    const text = (g.document.getElementById("root").textContent || "").replace(/\s+/g, " ").trim();
    steps.push(`${errors.length > before ? "УПАЛО" : "ок"}: ${label} → ${text.slice(-70)}`);
    return true;
  };

  await click("Сегодня");
  // привычка на два раза в день: половина дня видна прямо в списке
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("Чистить зубы") && t.includes("1 из 2")
        ? "ок: половина дня видна у привычки на два раза"
        : "УПАЛО: привычка по частям не показывает половину"
    );
  }
  await click("Задачи");
  await click("Купить корм");   await click("Отмена");
  // тренировки: журнал подхода, состав программы и прогресс
  await click("Тренировки");
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("Ноги") && t.includes("подходов")
        ? "ок: тренировка на сегодня видна"
        : "УПАЛО: экран тренировок пустой"
    );
  }
  await click("Приседания");
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("по плану") && t.includes("Ещё подход")
        ? "ок: подходы можно записывать"
        : "УПАЛО: шторка подхода не собралась"
    );
  }
  await click("Закрыть");
  await click("Программа");
  await click("Руки и плечи");
  await click("Новый раздел");  await click("Отмена");
  await click("Добавить упражнение"); await click("Отмена");
  await click("×", { exact: true });
  await click("Прогресс");
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("Приседания") ? "ок: прогресс по упражнениям считается" : "УПАЛО: прогресс пустой"
    );
  }
  await click("Приседания");
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("лучший результат") ? "ок: история упражнения открылась" : "УПАЛО: история упражнения пустая"
    );
  }
  await click("Закрыть");

  await click("Лечение");
  await click("Роаккутан");   await click("Отмена");
  await click("Курс");
  await click("События");
  await click("Сдать биохимию"); await click("Отмена");
  await click("Деньги");
  await click("Накопления");  await click("Закрыть");
  await click("История операций"); await click("Закрыть");
  await click("разбор");   await click("Закрыть");
  // копилка со взносом: суммой и списком движений правят прямо в ней
  await click("Подушка");
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("Сколько сейчас в копилке") && t.includes("Движения")
        ? "ок: в копилке есть сумма и список движений"
        : "УПАЛО: копилку нельзя поправить"
    );
  }
  await click("Отмена");
  await click("Потратить");  await click("Отмена");
  // записи, дописанные приходом автоматически, видно и можно убрать кнопкой
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("приложение записало само")
        ? "ок: автозаписи с прихода найдены"
        : "УПАЛО: автозаписи с прихода не замечены"
    );
  }
  await click("Убрать эти записи");
  // «надо внести» — кнопка: открывает откладывание с подставленной суммой
  await click("Надо внести");
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("Пометить на кошельке")
        ? "ок: взнос открывается прямо с карточки цели"
        : "УПАЛО: взнос с карточки цели не открылся"
    );
  }
  await click("Отмена");
  await click("Карта");
  // WebGL в jsdom нет, поэтому карта честно уходит в заглушку — проверяем,
  // что экран показал хоть что-то из двух, а не белое пятно
  {
    const t = (g.document.getElementById("root").textContent || "");
    const okMap = g.document.querySelector(".maplibregl-map");
    const okFallback = t.includes("Карта не открылась");
    steps.push(
      okMap || okFallback
        ? `ок: экран карты (${okMap ? "карта" : "заглушка"})`
        : "УПАЛО: экран карты пустой"
    );
  }
  await click("Список");
  await click("Скамейка у Ц-1");
  await click("Изменить");
  await click("Отмена");
  await click("Мы");
  await click("Галерея");   await click("Закрыть");
  await click("Вишлист");
  await click("Кроссовки");  await click("Отмена");
  await click("Закрыть");
  await click("Магазин");   await click("Закрыть");
  await click("Цели");      await click("Закрыть");
  await click("Итоги");     await click("Закрыть");
  await click("Профиль");
  await click("Сменить пароль"); await click("Отмена");
  await click("Уведомления");    await click("Закрыть");
  await click("Оформление");
  {
    const t = (g.document.getElementById("root").textContent || "");
    steps.push(
      t.includes("По сезону") && t.includes("Новый год")
        ? "ок: оформление выбирается"
        : "УПАЛО: экран оформления не собрался"
    );
  }
  await click("Закрыть");
  await click("Привычки");
  await click("Ходить в зал");
  await click("•••", { exact: true });
  await click("Изменить");
  await click("Свой смайлик");   await click("Ок", { exact: true });
  await click("своё", { exact: true });
  await click("Отмена");
}

console.log("смонтировано:", mounted ? "да" : "НЕТ");
console.log("узлов в #root:", root ? root.querySelectorAll("*").length : 0);
if (mounted) {
  const text = root.textContent.replace(/\s+/g, " ").trim().slice(0, 160);
  console.log("текст на экране:", text || "(пусто)");
}
if (steps.length) {
  console.log("\nПРОХОД ПО ЭКРАНАМ:");
  steps.forEach((x) => console.log("  " + x));
}
if (errors.length) {
  console.log("\nОШИБКИ:");
  errors.slice(0, 6).forEach((e) => console.log(" •", e));
}
process.exit(mounted && !errors.length ? 0 : 1);
