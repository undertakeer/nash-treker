import { useMemo, useState } from "react";
import Sheet from "../components/Sheet";
import Spark from "../components/Spark";
import StatTile from "../components/StatTile";
import { Empty, SegmentedControl } from "../components/ui";
import { hex, rgba } from "../lib/theme";
import { humanDate, relativeDay } from "../lib/date";
import {
  deltaLabel, exerciseProgress, kg, oneRepMax, setLabel, setsLabel, targetLabel, unitOf,
} from "../lib/workouts";

const WINDOWS = [
  { v: 30, t: "месяц" },
  { v: 90, t: "3 месяца" },
  { v: 3650, t: "всё время" },
];

/** История одного упражнения: что было по дням и на сколько прибавил */
export default function ExerciseHistory({ open, ex, sets, onClose }) {
  const [days, setDays] = useState(90);
  const kindId = ex?.kind || "weight";

  const mine = useMemo(
    () => (ex ? sets.filter((s) => s.exercise_id === ex.id) : []),
    [sets, ex]
  );
  const p = useMemo(
    () => (mine.length ? exerciseProgress(mine, { days, kind: kindId }) : null),
    [mine, days, kindId]
  );
  const byDay = useMemo(() => {
    const map = new Map();
    for (const s of mine) {
      const list = map.get(s.day) || [];
      list.push(s);
      map.set(s.day, list);
    }
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([day, list]) => ({
        day,
        list: list.slice().sort((a, b) => (a.set_no || 0) - (b.set_no || 0)),
      }));
  }, [mine]);

  const color = p && p.delta > 0 ? "mint" : p && p.delta < 0 ? "rose" : "slate";
  const best = useMemo(
    () => mine.reduce((m, s) => Math.max(m, oneRepMax(s.weight, s.reps)), 0),
    [mine]
  );

  return (
    <Sheet open={open} onClose={onClose} tall>
      <div className="px-5 pb-12">
        <div className="flex items-center justify-between py-3">
          <button onClick={onClose} className="press text-[15px] text-white/50 font-medium">Закрыть</button>
          <div className="text-[15px] font-bold truncate px-2">{ex?.title || "Упражнение"}</div>
          <span className="w-14" />
        </div>

        {!ex || !p ? (
          <Empty emoji="📈" title="Пока нет записей" subtitle="Отметьте подходы в тренировке — здесь появится история." />
        ) : (
          <>
            <div className="text-[13px] text-white/40 mb-4">по плану {targetLabel(ex)}</div>

            <div className="mb-4">
              <SegmentedControl
                value={days}
                onChange={setDays}
                options={WINDOWS.map((w) => ({ value: w.v, label: w.t }))}
              />
            </div>

            <div
              className="rounded-[22px] p-4 mb-3"
              style={{ background: rgba(color, 0.1), border: `1px solid ${rgba(color, 0.18)}` }}
            >
              <div className="flex items-end justify-between mb-3">
                <div>
                  <div className="text-[28px] font-extrabold leading-none">
                    {kg(p.end.top)}
                    <span className="text-[17px] text-white/40"> {unitOf(kindId)}</span>
                  </div>
                  <div className="text-[12.5px] text-white/45 mt-1">
                    {relativeDay(p.end.day)} · {setsLabel(p.end.sets)}
                  </div>
                </div>
                <div className="text-[20px] font-extrabold" style={{ color: hex(color) }}>
                  {deltaLabel(p, kindId)}
                </div>
              </div>
              <Spark points={p.points} colorKey={color} width={286} height={64} max={40} />
              <div className="flex justify-between text-[11.5px] text-white/30 mt-1.5">
                <span>{humanDate(p.points[0].day)}</span>
                <span>{humanDate(p.end.day)}</span>
              </div>
            </div>

            <div className="flex gap-2 mb-5">
              <StatTile
                value={`${kg(p.best)} ${unitOf(kindId)}`}
                label="лучший результат"
                glyph="🏆"
                colorKey="amber"
              />
              <StatTile
                value={p.sessions || byDay.length}
                label={p.sessions ? `за ${WINDOWS.find((w) => w.v === days)?.t}` : "всего"}
                glyph="📅"
                colorKey="sky"
              />
            </div>

            {kindId === "weight" && best > 0 && (
              <div className="text-[12.5px] text-white/35 mb-5 leading-relaxed px-1">
                Разовый максимум по подходам ≈ <b className="text-white/60">{kg(best)} кг</b> — расчётная
                оценка, проверять не обязательно.
              </div>
            )}

            <div className="text-[13px] font-bold tracking-[0.08em] uppercase text-white/30 px-1 mb-2">
              По тренировкам
            </div>
            <div className="space-y-2">
              {byDay.map(({ day, list }) => (
                <div
                  key={day}
                  className="px-3.5 py-3 rounded-2xl"
                  style={{ background: "rgba(255,255,255,.04)", border: "1px solid rgba(255,255,255,.07)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[14px] font-bold">{humanDate(day)}</div>
                    <div className="text-[12px] text-white/35">{setsLabel(list.length)}</div>
                  </div>
                  <div className="text-[13px] text-white/55 mt-1">
                    {list.map((s) => setLabel(s, kindId)).join(" · ")}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
