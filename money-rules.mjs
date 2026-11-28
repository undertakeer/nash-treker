/* Таблица правил для денег: что откуда берётся и что где считается.
   Каждая строка — одна операция, каждый столбец — куда она влияет.
   Запуск: npm run rules */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSync } from "esbuild";

const tmp = path.join(os.tmpdir(), `nt-rules-${process.pid}.mjs`);
buildSync({ entryPoints: ["src/lib/finance.js"], bundle: true, format: "esm",
            platform: "node", outfile: tmp, logLevel: "silent" });
const F = await import(`file://${tmp}`);
fs.rmSync(tmp, { force: true });

const DAY = "2026-10-24";
const SALARY = "2026-10-22";
const at = (d, h) => `${d}T${String(h).padStart(2, "0")}:00:00Z`;

/** Разбор одного сценария: что получилось по всем показателям */
function evaluate({ goals = [], envelopes = [], ops = [] }) {
  const period = F.periodFor(ops, DAY);
  const plan = F.periodPlan(envelopes, ops, period);
  const g = F.goalsSummary(goals, ops, period, plan.income);
  return {
    "кошелёк": F.walletBalance(ops),
    "приход периода": plan.income,
    "снято за период": plan.spent,
    "ушло с кошелька": plan.outflow,
    "зарезервировано": plan.reserved,
    "не разложено": plan.free,
    "отложено с кошелька": g.earmarked,
    "накоплено всего": g.saved,
    "взнос за период": g.rows.reduce((s, r) => s + r.paid, 0),
    "ещё отложить": g.pending,
    "свободно": F.spendableNow(F.walletBalance(ops), plan.reserved, g.earmarked, g.pending),
  };
}

const income = { kind: "income", id: "i1", day: SALARY, amount: 1000, fee: 0, created_at: at(SALARY, 10) };
const envFixed = { id: "e1", mode: "fixed", plan: 300, position: 1 };
const envFree = { id: "e2", mode: "free", plan: 0, position: 2 };
const goal = { id: "g1", target: 4000, per_mode: "fixed", per_income: 550, opening: 0, position: 1 };

const rows = [];
let bad = 0;

function rule(name, scenario, expected) {
  const got = evaluate(scenario);
  const diff = Object.entries(expected).filter(([k, v]) => got[k] !== v);
  rows.push({ name, got, ok: !diff.length });
  if (diff.length) {
    bad++;
    console.error(`\nНЕ СХОДИТСЯ: ${name}`);
    for (const [k, v] of diff) console.error(`  ${k}: ожидали ${v}, получили ${got[k]}`);
  }
}

// ---------- приход ----------
// Приход сам по себе в копилку ничего не кладёт: «взнос за период» остаётся
// нулём, а цель просит свои 550. Раньше приложение дописывало откладывание
// автоматически, и цель сразу выглядела оплаченной, хотя денег туда не переводили.
rule("приход 1000 — копилка ждёт взноса, а не получает его", {
  envelopes: [envFixed], goals: [goal], ops: [income],
}, {
  "кошелёк": 1000, "приход периода": 1000, "зарезервировано": 300,
  "не разложено": 700, "отложено с кошелька": 0, "взнос за период": 0,
  "ещё отложить": 550, "свободно": 150,
});

// ---------- трата с кошелька ----------
rule("трата 100 с кошелька, комиссия 1", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "expense", day: DAY, amount: 100, fee: 1, envelope_id: "e1", created_at: at(DAY, 9) }],
}, {
  // трата внутри лимита уменьшает и баланс, и резерв — свободные не меняются
  "кошелёк": 899, "снято за период": 101, "ушло с кошелька": 101, "зарезервировано": 199,
  "не разложено": 700, "ещё отложить": 550, "свободно": 150,
});

// ---------- трата мимо кошелька ----------
rule("трата 100 не с кошелька", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "expense", day: DAY, amount: 100, fee: 0, envelope_id: "e1",
                  off_wallet: true, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 1000, "снято за период": 100, "ушло с кошелька": 0, "зарезервировано": 200,
  "ещё отложить": 550, "свободно": 250,
});

// ---------- раздел без лимита ----------
rule("трата 80 в раздел без лимита", {
  envelopes: [envFixed, envFree], goals: [goal],
  ops: [income, { kind: "expense", day: DAY, amount: 80, fee: 0, envelope_id: "e2", created_at: at(DAY, 9) }],
}, {
  "кошелёк": 920, "снято за период": 80, "зарезервировано": 300,
  "не разложено": 700, "ещё отложить": 550, "свободно": 70,
});

// ---------- трата без раздела ----------
rule("трата 50 без раздела", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "expense", day: DAY, amount: 50, fee: 0, envelope_id: null, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 950, "снято за период": 50, "зарезервировано": 300,
  "ещё отложить": 550, "свободно": 100,
});

// ---------- правка баланса ----------
rule("правка баланса −50", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "adjust", day: DAY, amount: -50, fee: 0, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 950, "приход периода": 1000, "снято за период": 0,
  "ещё отложить": 550, "свободно": 100,
});

// ---------- откладывание операцией ----------
rule("отложено 550 операцией", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "save", goal_id: "g1", day: DAY, amount: 550, fee: 0, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 1000, "приход периода": 1000, "снято за период": 0,
  "отложено с кошелька": 550, "накоплено всего": 550, "взнос за период": 550,
  "ещё отложить": 0, "свободно": 150,
});

// ---------- накопленное до учёта ----------
rule("1040 было до учёта, операций нет", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 1040 }], ops: [income],
}, {
  "кошелёк": 1000, "отложено с кошелька": 0, "накоплено всего": 1040,
  "взнос за период": 0, "ещё отложить": 550, "свободно": 150,
});

// ---------- то и другое вместе ----------
rule("1040 до учёта плюс 550 операцией", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 1040 }],
  ops: [income, { kind: "save", goal_id: "g1", day: DAY, amount: 550, fee: 0, created_at: at(DAY, 9) }],
}, {
  "накоплено всего": 1590, "отложено с кошелька": 550, "взнос за период": 550,
  "ещё отложить": 0, "свободно": 150,
});

// ---------- собранная цель больше ничего не требует ----------
rule("цель собрана — взнос с прихода не нужен", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 4000 }], ops: [income],
}, {
  "накоплено всего": 4000, "ещё отложить": 0, "свободно": 700,
});

rule("до цели осталось 200 — требуется только остаток", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 3800 }], ops: [income],
}, {
  "накоплено всего": 3800, "ещё отложить": 200, "свободно": 500,
});

rule("остаток до цели уже внесён — взнос закрыт", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 3800 }],
  ops: [income, { kind: "save", goal_id: "g1", day: DAY, amount: 200, fee: 0, created_at: at(DAY, 9) }],
}, {
  "накоплено всего": 4000, "отложено с кошелька": 200, "взнос за период": 200,
  "ещё отложить": 0, "свободно": 500,
});

rule("копилка без суммы копится дальше без ограничения", {
  envelopes: [envFixed],
  goals: [{ id: "g1", target: null, per_mode: "fixed", per_income: 550, opening: 10000, position: 1 }],
  ops: [income],
}, {
  "накоплено всего": 10000, "ещё отложить": 550, "свободно": 150,
});

// ---------- откладывание со снятием со счёта ----------
rule("отложено 550 со снятием со счёта", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "save", goal_id: "g1", day: DAY, amount: 550, fee: 0,
                  withdrawn: true, created_at: at(DAY, 9) }],
}, {
  // деньги ушли с кошелька и лежат в копилке — резервировать нечего,
  // но в «ушло с кошелька» снятие попасть обязано
  "кошелёк": 450, "приход периода": 1000, "снято за период": 0, "ушло с кошелька": 550,
  "отложено с кошелька": 0, "накоплено всего": 550, "взнос за период": 550,
  "ещё отложить": 0, "свободно": 150,
});

rule("снятие в копилку с комиссией", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "save", goal_id: "g1", day: DAY, amount: 550, fee: 5.5,
                  withdrawn: true, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 444.5, "отложено с кошелька": 0, "накоплено всего": 550, "свободно": 144.5,
});

rule("две копилки: одна снята, другая помечена", {
  envelopes: [envFixed],
  goals: [goal, { id: "g2", target: null, per_mode: "fixed", per_income: 0, opening: 0, position: 2 }],
  ops: [
    income,
    { kind: "save", goal_id: "g1", day: DAY, amount: 550, fee: 0, withdrawn: true, created_at: at(DAY, 9) },
    { kind: "save", goal_id: "g2", day: DAY, amount: 100, fee: 0, created_at: at(DAY, 10) },
  ],
}, {
  "кошелёк": 450, "отложено с кошелька": 100, "накоплено всего": 650,
  "взнос за период": 650, "ещё отложить": 0, "свободно": 50,
});

// ровно то, что случилось у пользователя: трата и откладывание за одно снятие
rule("трата 820 плюс откладывание тех же 820 — двойной счёт", {
  envelopes: [envFixed],
  goals: [{ ...goal, per_income: 820 }],
  ops: [
    income,
    { kind: "expense", day: DAY, amount: 820, fee: 0, envelope_id: null, created_at: at(DAY, 8) },
    { kind: "save", goal_id: "g1", day: DAY, amount: 820, fee: 0, created_at: at(DAY, 9) },
  ],
}, {
  "кошелёк": 180, "отложено с кошелька": 820, "свободно": -940,
});

rule("то же самое одним откладыванием со снятием — сходится", {
  envelopes: [envFixed],
  goals: [{ ...goal, per_income: 820 }],
  ops: [
    income,
    { kind: "save", goal_id: "g1", day: DAY, amount: 820, fee: 0, withdrawn: true, created_at: at(DAY, 9) },
  ],
}, {
  "кошелёк": 180, "отложено с кошелька": 0, "накоплено всего": 820,
  "взнос за период": 820, "свободно": -120,
});

// ---------- трата из копилки ----------
rule("потратил 200 наличными из копилки", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 1040 }],
  ops: [income, { kind: "unsave", goal_id: "g1", day: DAY, amount: 200, fee: 0,
                  off_wallet: true, created_at: at(DAY, 9) }],
}, {
  // наличные уже были сняты раньше — кошелёк это не трогает
  "кошелёк": 1000, "накоплено всего": 840, "отложено с кошелька": 0,
  "ещё отложить": 550, "свободно": 150,
});

rule("потратил 200 из помеченного на кошельке", {
  envelopes: [envFixed], goals: [goal],
  ops: [
    income,
    { kind: "save", goal_id: "g1", day: DAY, amount: 550, fee: 0, created_at: at(DAY, 9) },
    { kind: "unsave", goal_id: "g1", day: DAY, amount: 200, fee: 0, created_at: at(DAY, 10) },
  ],
}, {
  // деньги лежали на кошельке — теперь их там нет, и резерв освободился
  "кошелёк": 800, "ушло с кошелька": 200, "накоплено всего": 350, "отложено с кошелька": 350,
  "взнос за период": 350, "ещё отложить": 200, "свободно": -50,
});

rule("отложил и тут же забрал — взнос за период не засчитан", {
  envelopes: [envFixed], goals: [goal],
  ops: [
    income,
    { kind: "save", goal_id: "g1", day: DAY, amount: 550, fee: 0, created_at: at(DAY, 9) },
    { kind: "unsave", goal_id: "g1", day: DAY, amount: 550, fee: 0, created_at: at(DAY, 10) },
  ],
}, {
  "кошелёк": 450, "накоплено всего": 0, "отложено с кошелька": 0,
  "взнос за период": 0, "ещё отложить": 550, "свободно": -400,
});

rule("из копилки не вынуть больше, чем в ней есть", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 100 }],
  ops: [income, { kind: "unsave", goal_id: "g1", day: DAY, amount: 300, fee: 0,
                  off_wallet: true, created_at: at(DAY, 9) }],
}, {
  "накоплено всего": 0, "отложено с кошелька": 0, "свободно": 150,
});

// ---------- границы периода ----------
rule("утренняя трата до вечерней зарплаты", {
  envelopes: [envFixed], goals: [goal],
  ops: [
    { kind: "income", id: "i0", day: "2026-09-22", amount: 1000, fee: 0, created_at: at("2026-09-22", 10) },
    { kind: "expense", day: SALARY, amount: 20, fee: 0, envelope_id: "e1", created_at: at(SALARY, 8) },
    income,
  ],
}, {
  "кошелёк": 1980, "приход периода": 1000, "снято за период": 0,
  "зарезервировано": 300, "ещё отложить": 550, "свободно": 1130,
});

rule("взнос прошлого периода не засчитан в текущий", {
  envelopes: [envFixed], goals: [goal],
  ops: [
    { kind: "income", id: "i0", day: "2026-09-22", amount: 1000, fee: 0, created_at: at("2026-09-22", 10) },
    { kind: "save", goal_id: "g1", day: "2026-09-22", amount: 550, fee: 0, created_at: at("2026-09-22", 11) },
    income,
  ],
}, {
  "накоплено всего": 550, "взнос за период": 0, "отложено с кошелька": 550,
  "ещё отложить": 550, "свободно": 600,
});

// ---------- взнос в копилку ----------
const goalPct = { id: "g1", target: 4000, per_mode: "percent", per_income: 24.5, opening: 0, position: 1 };

rule("внесли часть взноса — просит остаток", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "save", goal_id: "g1", day: DAY, amount: 200, fee: 0, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 1000, "отложено с кошелька": 200, "накоплено всего": 200,
  "взнос за период": 200, "ещё отложить": 350, "свободно": 150,
});

rule("внесли больше, чем просили — долга нет", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "save", goal_id: "g1", day: DAY, amount: 700, fee: 0, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 1000, "отложено с кошелька": 700, "взнос за период": 700,
  "ещё отложить": 0, "свободно": 0,
});

rule("копилка без доли с прихода ничего не требует", {
  envelopes: [envFixed], goals: [{ ...goal, per_income: 0 }], ops: [income],
}, {
  "взнос за период": 0, "ещё отложить": 0, "свободно": 700,
});

rule("доля от прихода округляется вверх до десятков", {
  envelopes: [envFixed], goals: [goalPct], ops: [income],
}, {
  // 24,5% от 1000 = 245 → 250, как и лимиты разделов
  "приход периода": 1000, "ещё отложить": 250, "свободно": 450,
});

rule("правка баланса не считается приходом для доли", {
  envelopes: [envFixed], goals: [{ ...goalPct, per_income: 30 }],
  ops: [income, { kind: "adjust", day: DAY, amount: 500, fee: 0, created_at: at(DAY, 9) }],
}, {
  "кошелёк": 1500, "приход периода": 1000, "ещё отложить": 300, "свободно": 900,
});

rule("собранную копилку надкусили — снова просит добрать", {
  envelopes: [envFixed], goals: [{ ...goal, opening: 4000 }],
  ops: [income, { kind: "unsave", goal_id: "g1", day: DAY, amount: 500, fee: 0,
                  off_wallet: true, created_at: at(DAY, 9) }],
}, {
  // просит ровно недостачу до цели, а не полный взнос
  "накоплено всего": 3500, "взнос за период": 0, "ещё отложить": 500, "свободно": 200,
});

rule("потратили из копилки прошлого периода — взнос не уходит в минус", {
  envelopes: [envFixed], goals: [goal],
  ops: [
    { kind: "income", id: "i0", day: "2026-09-22", amount: 1000, fee: 0, created_at: at("2026-09-22", 10) },
    { kind: "save", goal_id: "g1", day: "2026-09-22", amount: 550, fee: 0, created_at: at("2026-09-22", 11) },
    income,
    { kind: "unsave", goal_id: "g1", day: DAY, amount: 200, fee: 0, created_at: at(DAY, 9) },
  ],
}, {
  "кошелёк": 1800, "ушло с кошелька": 200, "накоплено всего": 350,
  "отложено с кошелька": 350, "взнос за период": 0, "ещё отложить": 550, "свободно": 600,
});

rule("взнос утром до вечерней зарплаты остался в прошлом периоде", {
  envelopes: [envFixed], goals: [goal],
  ops: [
    { kind: "income", id: "i0", day: "2026-09-22", amount: 1000, fee: 0, created_at: at("2026-09-22", 10) },
    { kind: "save", goal_id: "g1", day: SALARY, amount: 550, fee: 0, created_at: at(SALARY, 8) },
    income,
  ],
}, {
  "кошелёк": 2000, "приход периода": 1000, "накоплено всего": 550,
  "отложено с кошелька": 550, "взнос за период": 0, "ещё отложить": 550, "свободно": 600,
});

// ---------- несколько приходов ----------
rule("две зарплаты в один день — один период, доля от суммы", {
  envelopes: [envFixed], goals: [{ ...goalPct, per_income: 30 }],
  ops: [income, { kind: "income", id: "i2", day: SALARY, amount: 500, fee: 0, created_at: at(SALARY, 14) }],
}, {
  "кошелёк": 1500, "приход периода": 1500, "зарезервировано": 300,
  "не разложено": 1200, "ещё отложить": 450, "свободно": 750,
});

rule("приход задним числом не трогает текущий период", {
  envelopes: [envFixed], goals: [goal],
  ops: [income, { kind: "income", id: "i0", day: "2026-10-01", amount: 500, fee: 0, created_at: at(DAY, 12) }],
}, {
  "кошелёк": 1500, "приход периода": 1000, "зарезервировано": 300,
  "не разложено": 700, "ещё отложить": 550, "свободно": 650,
});

// ---------- таблица ----------
const cols = Object.keys(rows[0].got);
const w = Math.max(...rows.map((r) => r.name.length));
console.log("\n" + "".padEnd(w) + " │ " + cols.map((c) => c.slice(0, 11).padStart(11)).join(" │ "));
console.log("".padEnd(w, "─") + "─┼─" + cols.map(() => "".padEnd(11, "─")).join("─┼─"));
for (const r of rows) {
  console.log(
    (r.ok ? "" : "✗ ") + r.name.padEnd(r.ok ? w : w - 2) + " │ " +
    cols.map((c) => String(r.got[c]).padStart(11)).join(" │ ")
  );
}
console.log(bad ? `\nПРАВИЛА НЕ СХОДЯТСЯ: ${bad}` : `\nвсе ${rows.length} правил сходятся`);
process.exit(bad ? 1 : 0);
