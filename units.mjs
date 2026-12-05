/* Модульные проверки арифметики дат: на глаз такие ошибки не видны, а
   расписание лечения на них держится. Собираем модуль через esbuild,
   потому что в браузерном коде импорты без расширений. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSync } from "esbuild";

const tmp = path.join(os.tmpdir(), `nt-units-${process.pid}.mjs`);
buildSync({
  entryPoints: ["units.entry.js"],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: tmp,
  logLevel: "silent",
});
const M = await import(`file://${tmp}`);
fs.rmSync(tmp, { force: true });

const day = (n) => new Date(Date.UTC(2026, 8, 12) + n * 86400000).toISOString().slice(0, 10);
const T = day(0); // 2026-09-12, суббота
let passed = 0;
const check = (name, fn) => {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`УПАЛО: ${name}\n  ${e.message}`);
    process.exitCode = 1;
  }
};

check("untilLabel: сегодня, завтра, вчера", () => {
  assert.equal(M.untilLabel(T, T), "сегодня");
  assert.equal(M.untilLabel(day(1), T), "завтра");
  assert.equal(M.untilLabel(day(-1), T), "было вчера");
});

check("untilLabel: будущее без удвоенного числа", () => {
  assert.equal(M.untilLabel(day(2), T), "через 2 дня");
  assert.equal(M.untilLabel(day(5), T), "через 5 дней");
  assert.equal(M.untilLabel(day(21), T), "через 3 недели");
  assert.equal(M.untilLabel(day(120), T), "через 4 месяца");
});

check("untilLabel: прошлое — просрочено, а не «через»", () => {
  assert.equal(M.untilLabel(day(-2), T), "просрочено на 2 дня");
  assert.equal(M.untilLabel(day(-11), T), "просрочено на 11 дней");
});

check("scheduleLabel без удвоенных чисел", () => {
  assert.equal(M.scheduleLabel({ schedule_type: "daily" }), "каждый день");
  assert.equal(M.scheduleLabel({ schedule_type: "times_per_week", target_per_week: 4 }), "4 раза в неделю");
  assert.equal(M.scheduleLabel({ schedule_type: "times_per_week", target_per_week: 1 }), "1 раз в неделю");
  assert.equal(M.scheduleLabel({ schedule_type: "every_n_days", every_n_days: 2 }), "через день");
  assert.equal(M.scheduleLabel({ schedule_type: "every_n_days", every_n_days: 3 }), "каждые 3 дня");
  assert.equal(M.scheduleLabel({ schedule_type: "monthly", day_of_month: 5 }), "5-го числа");
  assert.equal(M.scheduleLabel({ schedule_type: "weekdays", weekdays: [1, 3, 5] }), "Пн, Ср, Пт");
});

check("isMedDay: каждый день и окно курса", () => {
  const med = { status: "active", schedule_type: "daily", start_date: day(-5), end_date: day(5) };
  assert.equal(M.isMedDay(med, T), true);
  assert.equal(M.isMedDay(med, day(-6)), false, "до начала курса");
  assert.equal(M.isMedDay(med, day(6)), false, "после конца курса");
  assert.equal(M.isMedDay({ ...med, status: "paused" }, T), false, "на паузе");
});

check("isMedDay: через N дней считается от начала", () => {
  const med = { status: "active", schedule_type: "every_n_days", every_n_days: 3, start_date: day(0) };
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map((n) => M.isMedDay(med, day(n))),
    [true, false, false, true, false, false, true],
  );
});

check("isMedDay: раз в месяц, включая короткий месяц", () => {
  const med = { status: "active", schedule_type: "monthly", day_of_month: 31, start_date: "2026-01-01" };
  assert.equal(M.isMedDay(med, "2026-01-31"), true);
  assert.equal(M.isMedDay(med, "2026-02-28"), true, "31-е в феврале — последний день");
  assert.equal(M.isMedDay(med, "2026-02-27"), false);
});

check("isMedDay: по дням недели", () => {
  const med = { status: "active", schedule_type: "weekdays", weekdays: [6], start_date: day(-30) };
  assert.equal(M.isMedDay(med, T), true, "2026-09-12 — суббота");
  assert.equal(M.isMedDay(med, day(1)), false);
});

check("courseProgress: день N из M", () => {
  const p = M.courseProgress({ start_date: day(-9), end_date: day(20) }, T);
  assert.equal(p.passed, 10);
  assert.equal(p.total, 30);
  assert.equal(M.courseProgress({ start_date: day(-2), end_date: null }, T).total, null);
});

check("dosesFor: несколько приёмов в день, по времени", () => {
  const meds = [
    { id: "a", status: "active", schedule_type: "daily", start_date: day(-1), times: ["21:00", "09:00"] },
    { id: "b", status: "active", schedule_type: "daily", start_date: day(-1), times: ["13:00"] },
    { id: "c", status: "active", schedule_type: "daily", start_date: day(3), times: ["08:00"] },
  ];
  assert.deepEqual(M.dosesFor(meds, T).map((d) => `${d.med.id}@${d.slot}`), ["a@09:00", "b@13:00", "a@21:00"]);
});

check("offsetToISO: месяцы и короткий месяц", () => {
  assert.equal(M.offsetToISO({ months: 4 }, "2026-09-12"), "2027-01-12");
  assert.equal(M.offsetToISO({ days: 14 }, "2026-09-12"), "2026-09-26");
  assert.equal(M.offsetToISO({ months: 1 }, "2026-01-31"), "2026-02-28");
});

check("freezesLeftInWeek: 2 на привычку в неделю", () => {
  const f = (habit, d) => ({ user_id: "u1", habit_id: habit, day: d });
  const args = { userId: "u1", habitId: "h1", day: T, limit: 2 };
  assert.equal(M.freezesLeftInWeek([], args), 2, "ничего не заморожено");
  // 2026-09-12 — пятница, её неделя: Пн 07.09 — Вс 13.09
  assert.equal(M.freezesLeftInWeek([f("h1", day(-1))], args), 1);
  assert.equal(M.freezesLeftInWeek([f("h1", day(-1)), f("h1", day(-2))], args), 0);
  assert.equal(M.freezesLeftInWeek([f("h1", day(-1)), f("h1", day(-2)), f("h1", day(-3))], args), 0,
    "ниже нуля не уходим");
});

check("freezesLeftInWeek: у каждой привычки свой запас", () => {
  const f = (habit, d) => ({ user_id: "u1", habit_id: habit, day: d });
  const rows = [f("h1", day(-1)), f("h1", day(-2)), f("h2", day(-1))];
  assert.equal(M.freezesLeftInWeek(rows, { userId: "u1", habitId: "h1", day: T, limit: 2 }), 0);
  assert.equal(M.freezesLeftInWeek(rows, { userId: "u1", habitId: "h2", day: T, limit: 2 }), 1);
  assert.equal(M.freezesLeftInWeek(rows, { userId: "u2", habitId: "h1", day: T, limit: 2 }), 2,
    "чужие заморозки не считаются");
});

check("freezesLeftInWeek: запас обновляется в понедельник", () => {
  const f = (d) => ({ user_id: "u1", habit_id: "h1", day: d });
  const args = (d) => ({ userId: "u1", habitId: "h1", day: d, limit: 2 });
  // T = пятница 12.09, её понедельник — 07.09
  const spent = [f("2026-09-07"), f("2026-09-08")];
  assert.equal(M.freezesLeftInWeek(spent, args(T)), 0, "на этой неделе кончились");
  assert.equal(M.freezesLeftInWeek(spent, args("2026-09-14")), 2, "в понедельник снова две");
  assert.equal(M.freezesLeftInWeek(spent, args("2026-09-06")), 2, "прошлая неделя не тронута");
});

check("dayPartOf: раскладка по частям дня", () => {
  assert.equal(M.dayPartOf("07:30").id, "morning");
  assert.equal(M.dayPartOf("13:00").id, "day");
  assert.equal(M.dayPartOf("21:00").id, "evening");
  assert.equal(M.dayPartOf("23:15").id, "night");
});

// ---------- деньги ----------
const F = M.fin;
const inc = (day, amount, created_at, id) => ({ kind: "income", day, amount, created_at, id });
const exp = (day, amount, envelope_id = null, fee = 0, created_at) =>
  ({ kind: "expense", day, amount, envelope_id, fee, created_at });

check("округление: доля вверх до десятков, остальное вниз до доллара", () => {
  assert.equal(F.roundAllocation(546.6), 550);
  assert.equal(F.roundAllocation(540), 540, "ровное не раздуваем");
  assert.equal(F.roundAllocation(540.01), 550);
  assert.equal(F.roundDown(1445.56), 1445);
  assert.equal(F.money(1445.56), "$1445");
  assert.equal(F.moneyExact(1445.56), "$1445.56", "в истории копейки нужны");
});

check("сумма читается и с запятой, и с точкой", () => {
  assert.equal(F.parseAmount("0,80"), 0.8, "запятая — основная причина жалобы");
  assert.equal(F.parseAmount("0.80"), 0.8);
  assert.equal(F.parseAmount(" 1 234,5 "), 1234.5, "пробелы выкидываем");
  assert.equal(F.parseAmount("12"), 12);
  assert.equal(F.parseAmount("0"), 0);
  for (const bad of ["", ",", ".", "abc", "1.2.3", null, undefined]) {
    assert.equal(F.parseAmount(bad), null, `${JSON.stringify(bad)} — не сумма`);
  }
});

check("поле ввода чистится, но не мешает набирать", () => {
  assert.equal(F.cleanAmountInput("0,8"), "0.8");
  assert.equal(F.cleanAmountInput("0."), "0.", "точку в конце оставляем — человек ещё набирает");
  assert.equal(F.cleanAmountInput("12abc"), "12");
  assert.equal(F.cleanAmountInput("1.2.3"), "1.23", "второй разделитель не плодим");
  assert.equal(F.cleanAmountInput("1.239"), "1.23", "больше двух знаков не нужно");
});

check("сумма для поля ввода: без валюты, ноль — пустая строка", () => {
  assert.equal(F.plainAmount(1040), "1040");
  assert.equal(F.plainAmount("1040.00"), "1040", "лишние нули в поле мешают");
  assert.equal(F.plainAmount(0.8), "0.8");
  assert.equal(F.plainAmount(0), "", "ноль в поле выглядит как уже введённое");
  assert.equal(F.plainAmount(null), "");
});

check("минус у суммы стоит перед валютой", () => {
  assert.equal(F.money(-855), "−$855", "$-855 читается как цена со скидкой");
  assert.equal(F.moneyExact(-0.85), "−$0.85");
  assert.equal(F.money(-855, "сум"), "−855 сум");
  assert.equal(F.money(855), "$855", "положительные не трогаем");
});

check("сумма меньше доллара не превращается в ноль", () => {
  assert.equal(F.money(0.8), "$0.80", "иначе введённые 80 центов выглядят как ничего");
  assert.equal(F.money(0), "$0");
  assert.equal(F.money(1.99), "$1", "а вот тут копейки уже отбрасываем");
});

check("комиссия 1% добавляется к снятию", () => {
  assert.equal(F.feeFor(100, 1), 1);
  assert.equal(F.feeFor(84.5, 1), 0.85);
  assert.equal(F.withFee({ amount: 100, fee: 1 }), 101);
  assert.equal(F.walletBalance([inc("2026-09-25", 1000), exp("2026-09-26", 100, null, 1)]), 899);
});

check("траты не с кошелька: лимит съедают, баланс не трогают", () => {
  const offWallet = { kind: "expense", day: "2026-09-26", amount: 50, fee: 0, envelope_id: "b", off_wallet: true };
  const ops = [inc("2026-09-25", 1000), exp("2026-09-26", 100, "b", 1), offWallet];
  assert.equal(F.walletBalance(ops), 899, "снялось только то, что шло с кошелька");
  const envelopes = [{ id: "b", mode: "fixed", plan: 250, position: 1 }];
  const plan = F.periodPlan(envelopes, ops, F.periodFor(ops, "2026-09-26"));
  assert.equal(plan.rows[0].spent, 151, "а лимит раздела съеден весь");
  assert.equal(plan.rows[0].left, 99);
});

check("правка баланса: считаем разницу и не путаем с приходом", () => {
  const ops = [inc("2026-09-25", 1000), exp("2026-09-26", 100, "b", 1)];
  assert.equal(F.walletBalance(ops), 899);
  assert.equal(F.adjustmentFor(ops, 850), -49, "фактически меньше — минус");
  assert.equal(F.adjustmentFor(ops, 900), 1, "фактически больше — плюс");

  const fixed = [...ops, { kind: "adjust", day: "2026-09-27", amount: -49, fee: 0 }];
  assert.equal(F.walletBalance(fixed), 850, "после правки баланс сходится");
  const plan = F.periodPlan([], fixed, F.periodFor(fixed, "2026-09-27"));
  assert.equal(plan.income, 1000, "правка не попала в приход");
});

check("период считается от прихода, плюс запас на задержку зарплаты", () => {
  const ops = [inc("2026-09-25", 1600)];
  const p = F.periodFor(ops, "2026-09-26");
  assert.equal(p.from, "2026-09-25");
  assert.equal(p.to, "2026-10-27", "месяц плюс три дня запаса");
  assert.equal(F.daysLeftIn(p, "2026-09-26"), 32, "а не 5 дней до конца месяца");
});

check("раздел без лимита только считает потраченное", () => {
  const envelopes = [
    { id: "h", mode: "free", plan: 0, position: 1 },
    { id: "f", mode: "fixed", plan: 250, position: 2 },
  ];
  const ops = [inc("2026-09-25", 1000), exp("2026-09-26", 80, "h"), exp("2026-09-26", 50, "f")];
  const plan = F.periodPlan(envelopes, ops, F.periodFor(ops, "2026-09-26"));
  const [free, fixed] = plan.rows;
  assert.equal(free.unlimited, true);
  assert.equal(free.spent, 80);
  assert.equal(free.left, null, "остатка у него нет по смыслу");
  assert.equal(free.allocated, 0, "и лимит он не резервирует");
  assert.equal(plan.free, 1000 - 250, "в «не разложено» попал только фиксированный раздел");
  assert.equal(plan.reserved, 200, "зарезервировано только по разделам с лимитом");
  assert.equal(fixed.left, 200);
});

check("свободные деньги: баланс минус лимиты и минус отложенное", () => {
  assert.equal(F.spendableNow(1000, 300, 200), 500);
  assert.equal(F.spendableNow(400, 300, 200), -100, "минус значит денег уже не хватает");
});

check("цели копятся и не обнуляются с новой зарплатой", () => {
  const goals = [
    { id: "g1", title: "Горы", target: 500, per_income: 100, position: 1 },
    { id: "g2", title: "Без суммы", target: null, per_income: 50, position: 2 },
  ];
  const save = (goal_id, day, amount) => ({ kind: "save", goal_id, day, amount, fee: 0 });
  const ops = [
    inc("2026-09-25", 1000), save("g1", "2026-09-25", 100),
    inc("2026-10-25", 1000), save("g1", "2026-10-25", 100), save("g2", "2026-10-25", 50),
  ];
  const sum = F.goalsSummary(goals, ops);
  assert.equal(sum.rows[0].saved, 200, "две зарплаты подряд, период не сбросил");
  assert.equal(sum.rows[0].left, 300);
  assert.equal(sum.rows[0].percent, 40);
  assert.equal(sum.rows[0].done, false);
  assert.equal(sum.rows[1].target, null);
  assert.equal(sum.rows[1].percent, null, "без цели процента нет");
  assert.equal(sum.saved, 250, "всего отложено");
});

check("двойной счёт находится точным совпадением сумм", () => {
  const ops = [
    inc("2026-10-23", 1899, "2026-10-23T10:00:00Z", "i1"),
    exp("2026-10-24", 820, null, 8.2, "2026-10-24T20:00:00Z"),
    { kind: "save", goal_id: "g1", day: "2026-10-24", amount: 150, fee: 0 },
    { kind: "save", goal_id: "g2", day: "2026-10-24", amount: 570, fee: 0 },
    { kind: "save", goal_id: "g3", day: "2026-10-24", amount: 100, fee: 0 },
  ];
  const period = F.periodFor(ops, "2026-10-25");
  const hint = F.doubleSpendHint(ops, period);
  assert.ok(hint, "150 + 570 + 100 = 820, это та же трата");
  assert.equal(hint.amount, 820);
  assert.equal(hint.saves.length, 3);
  assert.equal(Number(hint.expense.fee), 8.2, "комиссию переносим на пометку");

  // помеченное снятым уже не двоится
  const fixed = ops.map((o) => (o.kind === "save" ? { ...o, withdrawn: true } : o));
  assert.equal(F.doubleSpendHint(fixed, period), null);

  // не совпало по сумме — молчим, догадок не строим
  const other = ops.map((o) => (o.kind === "expense" ? { ...o, amount: 300 } : o));
  assert.equal(F.doubleSpendHint(other, period), null);

  // трата не с кошелька деньги не уводила, двойного счёта нет
  const offWallet = ops.map((o) => (o.kind === "expense" ? { ...o, off_wallet: true } : o));
  assert.equal(F.doubleSpendHint(offWallet, period), null);
});

check("уже накопленное не взнос и не резерв на кошельке", () => {
  const goals = [{ id: "g1", target: 4000, per_mode: "percent", per_income: 30, opening: 1040, position: 1 }];
  const ops = [inc("2026-10-22", 1822, "2026-10-22T10:00:00Z", "i1")];
  const period = F.periodFor(ops, "2026-10-24");
  const sum = F.goalsSummary(goals, ops, period, 1822);
  const r = sum.rows[0];

  assert.equal(r.opening, 1040);
  assert.equal(r.saved, 1040, "в прогресс входит");
  assert.equal(r.earmarked, 0, "но с кошелька ничего не отложено");
  assert.equal(r.paid, 0, "и взносом за период это не считается");
  assert.equal(r.pending, 550, "взнос за период всё ещё нужен");
  assert.equal(r.settled, false);
  assert.equal(sum.earmarked, 0);
  assert.equal(sum.saved, 1040);

  // именно это и загоняло баланс в минус
  assert.equal(F.spendableNow(1451, 1206, sum.earmarked), 245, "а не минус");
});

check("отложенное с кошелька складывается с прежними накоплениями", () => {
  const goals = [{ id: "g1", target: 4000, per_mode: "fixed", per_income: 550, opening: 1040, position: 1 }];
  const ops = [
    inc("2026-10-22", 1822, "2026-10-22T10:00:00Z", "i1"),
    { kind: "save", goal_id: "g1", day: "2026-10-24", amount: 550, fee: 0, created_at: "2026-10-24T09:00:00Z" },
  ];
  const r = F.goalsSummary(goals, ops, F.periodFor(ops, "2026-10-24"), 1822).rows[0];
  assert.equal(r.opening, 1040);
  assert.equal(r.earmarked, 550, "вот это уже лежит на кошельке под целью");
  assert.equal(r.saved, 1590);
  assert.equal(r.paid, 550);
  assert.equal(r.settled, true);
  assert.equal(r.percent, Math.round((1590 / 4000) * 100));
});

check("копилка без прежних накоплений работает как раньше", () => {
  const goals = [{ id: "g1", target: 500, per_mode: "fixed", per_income: 0, position: 1 }];
  const ops = [{ kind: "save", goal_id: "g1", day: "2026-09-25", amount: 140, fee: 0 }];
  const r = F.goalsSummary(goals, ops).rows[0];
  assert.equal(r.opening, 0, "поля может не быть вовсе");
  assert.equal(r.saved, 140);
  assert.equal(r.earmarked, 140);
});

check("взнос копилки долей от прихода", () => {
  const goals = [{ id: "g1", target: 4000, per_mode: "percent", per_income: 30, position: 1 }];
  const ops = [inc("2026-10-22", 1822, "2026-10-22T10:00:00Z", "i1")];
  const period = F.periodFor(ops, "2026-10-23");
  let sum = F.goalsSummary(goals, ops, period, 1822);
  assert.equal(sum.rows[0].due, 550, "30% от 1822 округлено вверх до десятков");
  assert.equal(sum.rows[0].paid, 0);
  assert.equal(sum.rows[0].pending, 550);
  assert.equal(sum.rows[0].settled, false, "ещё не внесено");

  const paid = [...ops, { kind: "save", goal_id: "g1", day: "2026-10-23", amount: 550, fee: 0, created_at: "2026-10-23T09:00:00Z" }];
  sum = F.goalsSummary(goals, paid, F.periodFor(paid, "2026-10-23"), 1822);
  assert.equal(sum.rows[0].paid, 550);
  assert.equal(sum.rows[0].pending, 0);
  assert.equal(sum.rows[0].settled, true, "взнос за период закрыт");
  assert.equal(sum.rows[0].saved, 550);
});

check("взнос фиксированной суммой и частичный взнос", () => {
  const goals = [{ id: "g1", target: null, per_mode: "fixed", per_income: 550, position: 1 }];
  const ops = [
    inc("2026-10-22", 1000, "2026-10-22T10:00:00Z", "i1"),
    { kind: "save", goal_id: "g1", day: "2026-10-23", amount: 200, fee: 0, created_at: "2026-10-23T09:00:00Z" },
  ];
  const r = F.goalsSummary(goals, ops, F.periodFor(ops, "2026-10-23"), 1000).rows[0];
  assert.equal(r.due, 550);
  assert.equal(r.paid, 200);
  assert.equal(r.pending, 350, "осталось донести");
  assert.equal(r.settled, false);
});

check("взносы прошлого периода не засчитываются в текущий", () => {
  const goals = [{ id: "g1", target: null, per_mode: "fixed", per_income: 550, position: 1 }];
  const ops = [
    inc("2026-09-22", 1000, "2026-09-22T10:00:00Z", "i1"),
    { kind: "save", goal_id: "g1", day: "2026-09-22", amount: 550, fee: 0, created_at: "2026-09-22T11:00:00Z" },
    inc("2026-10-22", 1000, "2026-10-22T10:00:00Z", "i2"),
  ];
  const r = F.goalsSummary(goals, ops, F.periodFor(ops, "2026-10-23"), 1000).rows[0];
  assert.equal(r.saved, 550, "накопленное считается за всё время");
  assert.equal(r.paid, 0, "а взнос за этот период ещё не сделан");
  assert.equal(r.pending, 550);
});

check("цель считается достигнутой и не уходит выше 100%", () => {
  const goals = [{ id: "g1", target: 100, per_income: 0, position: 1 }];
  const ops = [{ kind: "save", goal_id: "g1", day: "2026-09-25", amount: 140, fee: 0 }];
  const r = F.goalsSummary(goals, ops).rows[0];
  assert.equal(r.done, true);
  assert.equal(r.percent, 100);
  assert.equal(r.left, 0, "ниже нуля не уходим");
});

check("откладывание не трогает кошелёк", () => {
  const ops = [inc("2026-09-25", 1000), { kind: "save", goal_id: "g1", day: "2026-09-25", amount: 100, fee: 0 }];
  assert.equal(F.walletBalance(ops), 1000, "деньги лежат там же, просто помечены");
  assert.equal(F.periodPlan([], ops, F.periodFor(ops, "2026-09-26")).income, 1000,
    "и приходом откладывание не считается");
});

check("утренняя трата не съедает лимит вечерней зарплаты", () => {
  const envelopes = [{ id: "f", mode: "fixed", plan: 250, position: 1 }];
  const ops = [
    inc("2026-09-25", 1000, "2026-09-25T10:00:00Z", "i1"),
    exp("2026-10-23", 20, "f", 0, "2026-10-23T08:00:00Z"),   // утром, из старых денег
    inc("2026-10-23", 1000, "2026-10-23T20:00:00Z", "i2"),   // вечером зарплата
    exp("2026-10-23", 30, "f", 0, "2026-10-23T21:00:00Z"),   // вечером, уже из новых
  ];
  const periods = F.periodsOf(ops, "2026-10-23");
  const fresh = F.periodPlan(envelopes, ops, periods[1]);
  assert.equal(fresh.rows[0].spent, 30, "в новом периоде только вечерняя трата");
  assert.equal(fresh.rows[0].left, 220);
  assert.equal(fresh.income, 1000, "и ровно одна зарплата");

  const old = F.periodPlan(envelopes, ops, periods[0]);
  assert.equal(old.rows[0].spent, 20, "утренние 20 остались в старом периоде, не пропали");
});

check("без времени записи судим по дате, как раньше", () => {
  const envelopes = [{ id: "f", mode: "fixed", plan: 250, position: 1 }];
  const ops = [
    { kind: "expense", day: "2026-10-23", amount: 20, envelope_id: "f", fee: 0 },
    { kind: "income", day: "2026-10-23", amount: 1000, id: "i1" },
  ];
  const plan = F.periodPlan(envelopes, ops, F.periodFor(ops, "2026-10-23"));
  assert.equal(plan.rows[0].spent, 20);
});

check("самый первый период забирает всё, что было до него", () => {
  const envelopes = [{ id: "f", mode: "fixed", plan: 250, position: 1 }];
  const ops = [
    exp("2026-09-01", 15, "f", 0, "2026-09-01T09:00:00Z"),
    inc("2026-09-25", 1000, "2026-09-25T10:00:00Z", "i1"),
  ];
  const plan = F.periodPlan(envelopes, ops, F.periodsOf(ops, "2026-09-26")[0]);
  assert.equal(plan.rows[0].spent, 15, "иначе запись пропала бы со всех экранов");
});

check("следующий приход закрывает прошлый период", () => {
  const ops = [inc("2026-09-25", 1600, "2026-09-25T10:00:00Z", "i1"),
               inc("2026-10-20", 1600, "2026-10-20T10:00:00Z", "i2")];
  const [first, second] = F.periodsOf(ops, "2026-10-21");
  assert.equal(first.to, "2026-10-19");
  assert.equal(second.from, "2026-10-20");
  assert.equal(F.periodFor(ops, "2026-10-21").from, "2026-10-20");
  assert.equal(F.periodFor(ops, "2026-10-01").from, "2026-09-25", "старый день — старый период");
});

check("без прихода показываем календарный месяц", () => {
  const p = F.periodFor([], "2026-09-26");
  assert.equal(p.from, "2026-09-01");
  assert.equal(p.to, "2026-09-30");
});

check("раскладка периода: доли, фиксированные суммы и комиссии", () => {
  const envelopes = [
    { id: "a", mode: "percent", plan: 30, position: 1 },
    { id: "b", mode: "fixed", plan: 250, position: 2 },
  ];
  const ops = [
    inc("2026-09-25", 1822),                 // 30% = 546.60 → 550
    exp("2026-09-26", 100, "b", 1),          // со снятия удержан доллар
    exp("2026-09-26", 50, null, 0.5),        // трата без раздела
  ];
  const plan = F.periodPlan(envelopes, ops, F.periodFor(ops, "2026-09-26"));
  assert.equal(plan.rows[0].allocated, 550, "доля округлена вверх");
  assert.equal(plan.rows[1].spent, 101, "комиссия входит в трату раздела");
  assert.equal(plan.rows[1].left, 149);
  assert.equal(plan.looseSpent, 50.5);
  assert.equal(plan.fees, 1.5);
  assert.equal(plan.free, 1822 - 550 - 250);
});

check("траты из прошлого периода не липнут к текущему", () => {
  const envelopes = [{ id: "b", mode: "fixed", plan: 250, position: 1 }];
  const ops = [inc("2026-08-25", 1000), exp("2026-09-01", 200, "b"), inc("2026-09-25", 1000)];
  const plan = F.periodPlan(envelopes, ops, F.periodFor(ops, "2026-09-26"));
  assert.equal(plan.rows[0].spent, 0, "августовская трата осталась в августе");
  assert.equal(plan.rows[0].left, 250);
});

/* ----------------------------- тренировки ----------------------------- */

const W = M.wo;
const wex = (extra = {}) => ({
  id: "x1", title: "Присед", kind: "weight", target_sets: 4, target_reps: 8,
  target_weight: 80, rest_sec: 120, position: 0, ...extra,
});
const wset = (session, day, no, extra = {}) => ({
  id: `${session}-${no}`, session_id: session, exercise_id: "x1", day,
  set_no: no, kind: "weight", ...extra,
});

check("день тренировки: по расписанию, но не на паузе", () => {
  const jsDay = new Date(`${T}T00:00:00`).getDay();
  const wd = jsDay === 0 ? 7 : jsDay;
  const w = { status: "active", weekdays: [wd] };
  assert.equal(W.isWorkoutDay(w, T), true);
  assert.equal(W.isWorkoutDay({ ...w, status: "paused" }, T), false);
  assert.equal(W.isWorkoutDay({ ...w, weekdays: [] }, T), false, "без дней — только вручную");
  assert.equal(W.isWorkoutDay(w, day(1)), false);
});

check("расписание читается словами", () => {
  assert.equal(W.scheduleLabel({ weekdays: [1, 4] }), "Пн, Чт");
  assert.equal(W.scheduleLabel({ weekdays: [4, 1] }), "Пн, Чт", "порядок не важен");
  assert.equal(W.scheduleLabel({ weekdays: [] }), "без расписания");
  assert.equal(W.scheduleLabel({ weekdays: [1, 2, 3, 4, 5, 6, 7] }), "каждый день");
});

check("план упражнения для всех видов", () => {
  assert.equal(W.targetLabel(wex()), "4 × 8 · 80 кг");
  assert.equal(W.targetLabel(wex({ target_weight: null })), "4 × 8", "без веса — без хвоста");
  assert.equal(W.targetLabel(wex({ kind: "reps", target_sets: 4, target_reps: 10 })), "4 × 10");
  assert.equal(W.targetLabel(wex({ kind: "time", target_sets: 3, target_seconds: 45 })), "3 × 45 сек");
  assert.equal(
    W.targetLabel(wex({ kind: "cardio", target_seconds: 1200, target_distance: 3 })),
    "20 мин · 3 км"
  );
});

check("время читается по-человечески", () => {
  assert.equal(W.secLabel(45), "45 сек");
  assert.equal(W.secLabel(60), "1 мин");
  assert.equal(W.secLabel(90), "1:30");
  assert.equal(W.secLabel(1200), "20 мин");
});

check("вес принимает запятую и печатается без лишних нулей", () => {
  assert.equal(W.parseNum("62,5"), 62.5);
  assert.equal(W.parseNum("62.5"), 62.5);
  assert.equal(W.parseNum(" 60 "), 60);
  assert.equal(W.parseNum(""), null);
  assert.equal(W.parseNum("abc"), null);
  assert.equal(W.kg(62.5), "62,5");
  assert.equal(W.kg(60), "60");
  assert.equal(W.plainNum(0), "", "ноль в поле — пусто");
});

check("подход печатается по виду упражнения", () => {
  assert.equal(W.setLabel({ weight: 60, reps: 8 }, "weight"), "60 × 8");
  assert.equal(W.setLabel({ weight: 0, reps: 12 }, "weight"), "12 раз", "свой вес");
  assert.equal(W.setLabel({ reps: 10 }, "reps"), "10");
  assert.equal(W.setLabel({ seconds: 45 }, "time"), "45 сек");
  assert.equal(W.setLabel({ seconds: 1200, distance: 3 }, "cardio"), "20 мин · 3 км");
});

check("разовый максимум по Эпли", () => {
  assert.equal(W.oneRepMax(60, 1), 60);
  assert.equal(W.oneRepMax(60, 8), 76);
  assert.equal(W.oneRepMax(0, 8), 0);
  assert.equal(W.oneRepMax(60, 0), 0, "подход без повторов не считается");
});

check("лучший подход и тоннаж", () => {
  const list = [
    { weight: 60, reps: 8, kind: "weight" },
    { weight: 65, reps: 5, kind: "weight" },
    { weight: 65, reps: 6, kind: "weight" },
  ];
  const best = W.bestSet(list, "weight");
  assert.equal(best.weight, 65);
  assert.equal(best.reps, 6, "при равном весе берём больше повторов");
  assert.equal(W.volume(list), 60 * 8 + 65 * 5 + 65 * 6);
});

check("прибавка за месяц считается от первой тренировки в окне", () => {
  const sets = [
    wset("s3", day(-30), 1, { weight: 70, reps: 8 }),
    wset("s2", day(-7), 1, { weight: 75, reps: 8 }),
    wset("s1", day(0), 1, { weight: 80, reps: 8 }),
  ];
  const month = W.exerciseProgress(sets, { days: 30, today: T, kind: "weight" });
  assert.equal(month.delta, 5, "в окно попали только две последние");
  assert.equal(month.sessions, 2);
  assert.equal(month.best, 80);
  const quarter = W.exerciseProgress(sets, { days: 60, today: T, kind: "weight" });
  assert.equal(quarter.delta, 10, "за два месяца видно всю прибавку");
});

check("одна тренировка в окне сравнивается с прошлой, а не сама с собой", () => {
  const sets = [
    wset("s2", day(-7), 1, { weight: 75, reps: 8 }),
    wset("s1", day(0), 1, { weight: 80, reps: 8 }),
  ];
  const p = W.exerciseProgress(sets, { days: 3, today: T, kind: "weight" });
  assert.equal(p.delta, 5);
  assert.equal(W.deltaLabel(p, "weight"), "+5 кг");
  assert.equal(W.deltaLabel({ delta: 0 }, "weight"), "держится");
  assert.equal(W.deltaLabel({ delta: -2.5 }, "weight"), "−2,5 кг");
});

check("прогресс по видам без веса", () => {
  const sets = [
    { day: day(-7), set_no: 1, kind: "time", seconds: 40 },
    { day: day(0), set_no: 1, kind: "time", seconds: 55 },
  ];
  const p = W.exerciseProgress(sets, { days: 30, today: T, kind: "time" });
  assert.equal(p.delta, 15);
  assert.equal(W.unitOf("time"), "сек");
  assert.equal(W.unitOf("cardio"), "км");
});

check("разделы: свои сверху по порядку, без раздела — в конце", () => {
  const blocks = [
    { id: "b2", title: "Прыжковые", position: 1 },
    { id: "b1", title: "Силовые", position: 0 },
  ];
  const ex = [
    { id: "e3", block_id: null, position: 5 },
    { id: "e2", block_id: "b1", position: 1 },
    { id: "e1", block_id: "b1", position: 0 },
    { id: "e4", block_id: "удалён", position: 9 },
  ];
  const g = W.groupByBlock(blocks, ex);
  assert.deepEqual(g.map((x) => x.block?.title || "—"), ["Силовые", "Прыжковые", "—"]);
  assert.deepEqual(g[0].items.map((x) => x.id), ["e1", "e2"]);
  assert.deepEqual(g[1].items, []);
  assert.deepEqual(g[2].items.map((x) => x.id), ["e3", "e4"], "осиротевший раздел не прячет упражнение");
});

check("счёт подходов за тренировку", () => {
  const ex = [wex({ id: "x1", target_sets: 4 }), wex({ id: "x2", target_sets: 3 })];
  const sets = [
    { exercise_id: "x1", weight: 80, reps: 8 },
    { exercise_id: "x1", weight: 80, reps: 8 },
    { exercise_id: "x2", weight: 100, reps: 10 },
  ];
  const st = W.sessionStats(ex, sets);
  assert.equal(st.planned, 7);
  assert.equal(st.done, 3);
  assert.equal(st.percent, 43);
  assert.equal(st.exercisesDone, 2);
  assert.equal(st.volume, 80 * 8 + 80 * 8 + 100 * 10);
});

check("прошлый раз: самая свежая другая тренировка, по порядку подходов", () => {
  const sets = [
    wset("s3", day(-30), 1, { weight: 70, reps: 8 }),
    wset("s2", day(-7), 2, { weight: 75, reps: 7 }),
    wset("s2", day(-7), 1, { weight: 75, reps: 8 }),
    wset("s1", day(0), 1, { weight: 80, reps: 8 }),
  ];
  const prev = W.previousSets(sets, "x1", "s1");
  assert.equal(prev.day, day(-7));
  assert.deepEqual(prev.sets.map((x) => x.set_no), [1, 2]);
  assert.equal(W.previousLabel(prev, "weight"), "75 × 8, 75 × 7");
  assert.equal(W.previousSets(sets, "x1", "s3") !== null, true);
  assert.equal(W.previousSets([], "x1", "s1"), null);
});

check("строки подходов: план плюс всё, что отметили сверх него", () => {
  const logged = [
    { set_no: 1, weight: 80, reps: 8 },
    { set_no: 5, weight: 85, reps: 5 },
  ];
  const rows = W.setRows(wex({ target_sets: 3 }), logged);
  assert.deepEqual(rows.map((r) => r.no), [1, 2, 3, 4, 5]);
  assert.equal(rows[0].set.weight, 80);
  assert.equal(rows[1].set, null);
  assert.equal(rows[4].extra, true, "пятый подход — сверх плана");
});

check("подстановка в подход: сперва запись, потом прошлый раз, потом план", () => {
  const prev = { day: day(-7), sets: [
    { set_no: 1, weight: 75, reps: 8 },
    { set_no: 2, weight: 77.5, reps: 6 },
  ] };
  const ex = wex({ target_weight: 80, target_reps: 8 });
  assert.equal(W.setDraft(ex, { logged: { set_no: 1, weight: 82.5, reps: 7 }, prev }).weight, 82.5);
  assert.equal(W.setDraft(ex, { logged: null, prev, no: 2 }).weight, 77.5, "берём тот же номер подхода");
  assert.equal(W.setDraft(ex, { logged: null, prev: null, no: 1 }).weight, 80, "иначе план");
  assert.equal(W.setDraft(ex, { logged: null, prev, no: 9 }).weight, 77.5, "сверх плана — последний прошлый");
  const done = [{ set_no: 1, weight: 85, reps: 8 }, { set_no: 2, weight: 85, reps: 8 }];
  assert.equal(
    W.setDraft(ex, { logged: null, prev, no: 3, done }).weight, 85,
    "сегодня уже тянем 85 — третий подход не предлагает прошлую неделю"
  );
  assert.equal(
    W.setDraft(ex, { logged: { set_no: 3, weight: 90, reps: 5 }, prev, no: 3, done }).weight, 90,
    "записанный подход всё равно главнее"
  );
});

check("длительность тренировки", () => {
  const start = new Date("2026-09-12T10:00:00Z");
  const mk = (mins) => ({
    started_at: start.toISOString(),
    finished_at: new Date(start.getTime() + mins * 60000).toISOString(),
  });
  assert.equal(W.durationLabel(mk(48)), "48 минут");
  assert.equal(W.durationLabel(mk(72)), "1 ч 12 мин");
  assert.equal(W.durationLabel(mk(120)), "2 ч");
  assert.equal(W.durationLabel(null), "");
});

check("автоматические откладывания находятся по подписи и только в своём периоде", () => {
  const save = (day, amount, note, kind = "save") =>
    ({ kind, goal_id: "g1", day, amount, note, created_at: `${day}T12:00:00Z` });
  const ops = [
    inc("2026-09-25", 1000, "2026-09-25T10:00:00Z", "i0"),
    save("2026-09-26", 300, "С прихода — Копилка"),
    inc("2026-10-25", 1000, "2026-10-25T10:00:00Z", "i1"),
    save("2026-10-25", 550, "С прихода — Копилка"),
    save("2026-10-26", 100, "отложил сам"),
    save("2026-10-26", 40, "С прихода — Копилка", "unsave"),
  ];
  const period = F.periodFor(ops, "2026-10-27");
  const inThis = F.autoSaves(ops, period);
  assert.equal(inThis.length, 1, "в периоде только своё автоматическое откладывание");
  assert.equal(inThis[0].amount, 550);
  assert.equal(F.autoSaves(ops, F.periodFor(ops, "2026-09-27")).length, 1, "в прошлом периоде своё");
  const all = F.autoSaves(ops);
  assert.equal(all.length, 2, "без периода — все за всё время");
  assert.deepEqual(all.map((o) => o.amount), [300, 550]);
  assert.deepEqual(F.autoSaves([]), [], "пустой список — нечего убирать");
  assert.deepEqual(
    F.autoSaves([{ kind: "save", note: "отложил сам", day: "2026-10-26" }]), [],
    "ручные записи не трогаем"
  );
});

/* ----------------------------- оформление ----------------------------- */

const TH = M.themes;

check("сезонная тема включается сама и уходит после праздников", () => {
  assert.equal(TH.activeTheme(null, "2026-12-05").id, "ny", "декабрь — новогодняя");
  assert.equal(TH.activeTheme(null, "2027-01-07").id, "ny", "каникулы ещё идут");
  assert.equal(TH.activeTheme(null, "2027-01-20").id, "none", "праздники кончились");
  assert.equal(TH.activeTheme(null, "2026-07-15").id, "none");
});

check("выбор руками сильнее сезона", () => {
  assert.equal(TH.activeTheme("none", "2026-12-25").id, "none", "выключил — значит выключено");
  assert.equal(TH.activeTheme("ny", "2026-07-15").id, "ny", "хочу снег в июле — пусть будет");
  assert.equal(TH.activeTheme("auto", "2026-12-25").id, "ny");
  assert.equal(TH.activeTheme("ерунда", "2026-07-15").id, "none", "неизвестная тема не ломает экран");
});

check("отсчёт до Нового года", () => {
  assert.equal(TH.newYearCountdown("2026-12-31").left, 1);
  assert.equal(TH.newYearCountdown("2026-12-25").left, 7);
  assert.equal(TH.newYearCountdown("2026-12-25").text, "до 2027-го 7 дней");
  assert.equal(TH.newYearCountdown("2026-12-02").text, "до 2027-го 30 дней");
  assert.equal(TH.newYearCountdown("2027-01-01").fresh, true, "в сам праздник не считаем дни");
  assert.equal(TH.newYearCountdown("2027-01-05").fresh, true);
  assert.equal(TH.newYearCountdown("2027-01-20").left, 346, "дальше снова отсчёт");
});

console.log(process.exitCode ? "модульные проверки: ЕСТЬ ПАДЕНИЯ" : `модульные проверки: ${passed} ок`);
