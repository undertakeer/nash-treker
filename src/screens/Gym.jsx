import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Sheet from "../components/Sheet";
import MissingTable from "../components/MissingTable";
import ExerciseHistory from "./ExerciseHistory";
import ExerciseEditor from "./ExerciseEditor";
import WorkoutDetail from "./WorkoutDetail";
import WorkoutEditor from "./WorkoutEditor";
import Spark from "../components/Spark";
import { Button, Card, CheckCircle, Empty, Progress, SegmentedControl } from "../components/ui";
import { useStore } from "../lib/store";
import { hex, rgba } from "../lib/theme";
import { WEEKDAY_LONG, humanDate, isoWeekday, relativeDay, todayISO } from "../lib/date";
import {
  blocksLabel, cleanNumInput, deltaLabel, durationLabel, exerciseProgress, groupByBlock, isWorkoutDay,
  kg, parseNum, plainNum, previousLabel, previousSets, scheduleLabel, secLabel,
  sessionStats, setDraft as draftFor, setLabel, setRows, setsLabel, targetLabel, trainingsLabel,
  unitOf, volume,
} from "../lib/workouts";

/** Окна, за которые смотрим прибавку */
const WINDOWS = [
  { v: 30, t: "месяц" },
  { v: 90, t: "3 месяца" },
  { v: 365, t: "год" },
];

export default function Gym({ onBurst }) {
  const {
    uid, partner, workouts, workoutBlocks, workoutExercises, workoutSessions, workoutSets,
    startSession, missing,
  } = useStore();
  const [view, setView] = useState("today");
  const [whose, setWhose] = useState("mine");
  // undefined — показываем начатую сегодня сама, null — свернули руками
  const [openId, setOpenId] = useState(undefined);
  const [setFor, setSetFor] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const [picking, setPicking] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [addEx, setAddEx] = useState(null);
  const [editor, setEditor] = useState({ open: false, workout: null });
  const today = todayISO();

  const mine = whose === "mine";
  const ownerId = mine ? uid : partner?.id;

  const myWorkouts = useMemo(
    () => workouts.filter((w) => w.owner_id === ownerId && w.status !== "archived")
      .sort((a, b) => (a.position || 0) - (b.position || 0)),
    [workouts, ownerId]
  );
  const mySessions = useMemo(
    () => workoutSessions.filter((s) => s.owner_id === ownerId)
      .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0)),
    [workoutSessions, ownerId]
  );
  const mySets = useMemo(
    () => workoutSets.filter((s) => s.owner_id === ownerId),
    [workoutSets, ownerId]
  );

  const todayPlan = useMemo(() => myWorkouts.filter((w) => isWorkoutDay(w, today)), [myWorkouts, today]);
  const todaySessions = useMemo(() => mySessions.filter((s) => s.day === today), [mySessions, today]);

  const auto = todaySessions.find((s) => !s.finished_at) || null;
  const current = openId === undefined ? auto : mySessions.find((s) => s.id === openId) || null;

  const options = [{ value: "mine", label: "Моё" }];
  if (partner && workouts.some((w) => w.owner_id === partner.id)) {
    options.push({ value: "theirs", label: partner.display_name?.split(" ")[0] || "Партнёр" });
  }

  const detail = workouts.find((w) => w.id === detailId) || null;
  const newWorkout = () => setEditor({ open: true, workout: null });
  const openWorkout = (w) => setDetailId(w.id);

  async function begin(workout) {
    const s = await startSession(workout, today);
    if (s) {
      setOpenId(s.id);
      setPicking(false);
      setView("today");
    }
  }

  const dateLine = `${WEEKDAY_LONG[isoWeekday(today) - 1]}, ${humanDate(today)}`;

  return (
    <div className="px-4 pb-8">
      <header className="safe-top pt-2 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-bold tracking-[0.14em] text-white/35 uppercase mb-1 truncate">
              {dateLine}
            </div>
            <h1 className="text-[29px] font-extrabold tracking-tight leading-none">Тренировки</h1>
          </div>
          {mine && (
            <button
              onClick={newWorkout}
              className="press w-11 h-11 shrink-0 rounded-full bg-white/10 border border-white/10 grid place-items-center text-[22px] font-light leading-none pb-0.5"
              aria-label="Новая тренировка"
            >
              +
            </button>
          )}
        </div>
      </header>

      {missing.includes("workouts") && <MissingTable what="Раздел «Тренировки»" />}

      {options.length > 1 && (
        <div className="mb-3">
          <SegmentedControl value={whose} onChange={setWhose} options={options} />
        </div>
      )}

      <div className="mb-4">
        <SegmentedControl
          value={view}
          onChange={setView}
          options={[
            { value: "today", label: "Сегодня", badge: todayPlan.length },
            { value: "plan", label: "Программа", badge: myWorkouts.length },
            { value: "progress", label: "Прогресс" },
          ]}
        />
      </div>

      {view === "today" && (
        <TodayView
          session={current}
          workouts={myWorkouts}
          todayPlan={todayPlan}
          todaySessions={todaySessions}
          sessions={mySessions}
          blocks={workoutBlocks}
          exercises={workoutExercises}
          sets={mySets}
          canEdit={mine}
          onBegin={begin}
          onPick={() => setPicking(true)}
          onOpenSession={setOpenId}
          onCloseSession={() => setOpenId(null)}
          onOpenSet={setSetFor}
          onOpenWorkout={openWorkout}
          onAddExercise={setAddEx}
          onBurst={onBurst}
        />
      )}

      {view === "plan" && (
        <PlanView
          workouts={myWorkouts}
          blocks={workoutBlocks}
          exercises={workoutExercises}
          canEdit={mine}
          today={today}
          onOpen={openWorkout}
          onCreate={newWorkout}
        />
      )}

      {view === "progress" && (
        <ProgressView exercises={workoutExercises} sets={mySets} ownerId={ownerId} onOpen={setHistoryFor} />
      )}

      <PickWorkoutSheet
        open={picking}
        workouts={workouts.filter((w) => w.owner_id === uid && w.status === "active")}
        onPick={begin}
        onClose={() => setPicking(false)}
      />

      <SetSheet
        open={Boolean(setFor)}
        session={setFor?.session || null}
        ex={setFor?.ex || null}
        allSets={mySets}
        canEdit={mine}
        onClose={() => setSetFor(null)}
        onHistory={(ex) => { setSetFor(null); setTimeout(() => setHistoryFor(ex), 260); }}
        onBurst={onBurst}
      />

      <ExerciseHistory
        open={Boolean(historyFor)}
        ex={historyFor}
        sets={mySets}
        onClose={() => setHistoryFor(null)}
      />

      {detail && (
        <WorkoutDetail
          workout={detail}
          onClose={() => setDetailId(null)}
          onEdit={(w) => {
            setDetailId(null);
            setTimeout(() => setEditor({ open: true, workout: w }), 280);
          }}
          onStart={(w) => { setDetailId(null); begin(w); }}
        />
      )}

      <ExerciseEditor
        open={Boolean(addEx)}
        workoutId={addEx?.workoutId}
        blockId={null}
        ex={null}
        blocks={workoutBlocks.filter((b) => b.workout_id === addEx?.workoutId)}
        colorKey={addEx?.color || "lime"}
        onClose={() => setAddEx(null)}
      />

      <WorkoutEditor
        open={editor.open}
        workout={editor.workout}
        onClose={() => setEditor({ open: false, workout: null })}
        onCreated={(w) => setTimeout(() => setDetailId(w.id), 280)}
      />
    </div>
  );
}

/* ------------------------------- сегодня ------------------------------- */

function TodayView({
  session, workouts, todayPlan, todaySessions, sessions, blocks, exercises, sets,
  canEdit, onBegin, onPick, onOpenSession, onCloseSession, onOpenSet, onOpenWorkout,
  onAddExercise, onBurst,
}) {
  if (!workouts.length && !sessions.length) {
    return (
      <Empty
        emoji="🏋️"
        title="Тренировок пока нет"
        subtitle="Соберите программу: «Ноги», «Руки», внутри свои разделы — силовые, прыжковые, концовка. Дальше в зале останется только отмечать подходы."
      />
    );
  }

  const done = todaySessions.filter((s) => s.finished_at);
  const recent = sessions.filter((s) => s.id !== session?.id).slice(0, 6);

  return (
    <>
      {session ? (
        <Runner
          session={session}
          blocks={blocks}
          exercises={exercises}
          sets={sets}
          canEdit={canEdit}
          onOpenSet={onOpenSet}
          onClose={onCloseSession}
          onAddExercise={onAddExercise}
          onBurst={onBurst}
        />
      ) : (
        <>
          {todayPlan.length > 0 ? (
            <div className="space-y-2.5 mb-4">
              {todayPlan.map((w) => (
                <StartCard
                  key={w.id}
                  workout={w}
                  blocks={blocks}
                  exercises={exercises}
                  session={todaySessions.find((s) => s.workout_id === w.id) || null}
                  canEdit={canEdit}
                  onBegin={() => onBegin(w)}
                  onOpen={() => onOpenSession(todaySessions.find((s) => s.workout_id === w.id)?.id)}
                  onPlan={() => onOpenWorkout(w)}
                />
              ))}
            </div>
          ) : (
            <Card className="p-5 mb-4 text-center">
              <div className="text-[34px] mb-1.5">{done.length ? "💪" : "🌤"}</div>
              <div className="text-[16px] font-bold">
                {done.length ? "На сегодня всё" : "Сегодня по плану отдых"}
              </div>
              <div className="text-[13px] text-white/40 mt-1 leading-relaxed">
                {done.length
                  ? "Тренировка закрыта. Можно начать ещё одну, если осталось желание."
                  : "Ни одна программа не стоит на этот день — но можно позаниматься вне плана."}
              </div>
              {canEdit && workouts.length > 0 && (
                <button
                  onClick={onPick}
                  className="press mt-4 w-full py-3 rounded-2xl bg-white/8 text-[14.5px] font-bold"
                >
                  Начать тренировку
                </button>
              )}
            </Card>
          )}
        </>
      )}

      {recent.length > 0 && (
        <div className="mt-5">
          <div className="text-[13px] font-bold tracking-[0.08em] uppercase text-white/30 px-1 mb-2">
            Последние тренировки
          </div>
          <div className="space-y-2">
            {recent.map((s) => (
              <PastRow
                key={s.id}
                session={s}
                sets={sets.filter((x) => x.session_id === s.id)}
                onOpen={() => onOpenSession(s.id)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function StartCard({ workout, blocks, exercises, session, canEdit, onBegin, onOpen, onPlan }) {
  const color = workout.color || "lime";
  const mine = exercises.filter((e) => e.workout_id === workout.id);
  const myBlocks = blocks.filter((b) => b.workout_id === workout.id);
  const planned = mine.reduce((s, e) => s + (e.target_sets || 1), 0);

  return (
    <div
      className="rounded-[22px] p-4"
      style={{
        background: `linear-gradient(168deg, ${rgba(color, 0.12)} 0%, ${rgba(color, 0.34)} 100%), #0F0F14`,
        border: `1px solid ${rgba(color, 0.18)}`,
      }}
    >
      <div className="flex items-start gap-3">
        <span className="text-[24px] leading-none shrink-0">{workout.emoji}</span>
        <div className="flex-1 min-w-0">
          <div className="text-[17px] font-bold leading-snug">{workout.title}</div>
          <div className="text-[12.5px] text-white/50">
            {mine.length
              ? `${mine.length} упр. · ${setsLabel(planned)}${myBlocks.length ? ` · ${blocksLabel(myBlocks.length)}` : ""}`
              : "состав ещё не собран"}
          </div>
          {workout.note && (
            <div className="text-[12.5px] text-white/35 mt-0.5 truncate">{workout.note}</div>
          )}
        </div>
      </div>

      <div className="flex gap-2 mt-3.5">
        {canEdit && (
          <button
            onClick={session ? onOpen : onBegin}
            className="press flex-1 py-3 rounded-2xl text-[14.5px] font-extrabold"
            style={{ background: hex(color), color: "#0A0A0E" }}
          >
            {session ? (session.finished_at ? "Открыть запись" : "Продолжить") : "Начать"}
          </button>
        )}
        <button
          onClick={onPlan}
          className="press px-4 py-3 rounded-2xl bg-white/10 text-[14px] font-bold"
        >
          Состав
        </button>
      </div>
    </div>
  );
}

function PastRow({ session, sets, onOpen }) {
  const color = session.color || "lime";
  const v = volume(sets);
  return (
    <button
      onClick={onOpen}
      className="press w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-left"
      style={{ background: "rgba(255,255,255,.04)", border: "1px solid rgba(255,255,255,.07)" }}
    >
      <span className="text-[19px] shrink-0">{session.emoji}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] font-bold truncate">{session.title}</span>
        <span className="block text-[12.5px] text-white/40 truncate">
          {relativeDay(session.day)} · {setsLabel(sets.length)}
          {v > 0 ? ` · ${kg(v)} кг всего` : ""}
          {session.finished_at ? "" : " · не закрыта"}
        </span>
      </span>
      <span className="text-[16px] shrink-0" style={{ color: session.finished_at ? rgba(color, 0.7) : hex("amber") }}>
        {session.finished_at ? "✓" : "•"}
      </span>
    </button>
  );
}

/* -------------------------------- журнал -------------------------------- */

function Runner({ session, blocks, exercises, sets, canEdit, onOpenSet, onClose, onAddExercise, onBurst }) {
  const { finishSession, updateSession, deleteSession } = useStore();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState(session.note || "");

  useEffect(() => { setNote(session.note || ""); }, [session.id, session.note]);

  const color = session.color || "lime";
  const mine = useMemo(
    () => exercises.filter((e) => e.workout_id === session.workout_id)
      .sort((a, b) => (a.position || 0) - (b.position || 0)),
    [exercises, session.workout_id]
  );
  const myBlocks = useMemo(
    () => blocks.filter((b) => b.workout_id === session.workout_id),
    [blocks, session.workout_id]
  );
  const mySets = useMemo(() => sets.filter((s) => s.session_id === session.id), [sets, session.id]);
  const stats = sessionStats(mine, mySets);
  const groups = groupByBlock(myBlocks, mine);
  // упражнение могли убрать из плана или удалить всю программу — записанное
  // всё равно должно быть видно, иначе тренировка выглядит пустой
  const offPlan = useMemo(() => {
    const live = new Set(mine.map((e) => e.id));
    const out = new Map();
    for (const s of mySets) {
      if (s.exercise_id && live.has(s.exercise_id)) continue;
      const key = s.exercise_id || s.title || "—";
      const list = out.get(key) || { title: s.title || "Без названия", kind: s.kind, list: [] };
      list.list.push(s);
      out.set(key, list);
    }
    return [...out.values()];
  }, [mine, mySets]);

  async function finish() {
    const wasOpen = !session.finished_at;
    const ok = await finishSession(session);
    if (ok && wasOpen) {
      onBurst?.(color);
      onClose();
    }
  }

  return (
    <div>
      <div
        className="rounded-[24px] p-4 mb-4"
        style={{
          background: `linear-gradient(168deg, ${rgba(color, 0.14)} 0%, ${rgba(color, 0.4)} 100%), #0F0F14`,
          border: `1px solid ${rgba(color, 0.2)}`,
        }}
      >
        <div className="flex items-start gap-3">
          <span className="text-[24px] leading-none shrink-0">{session.emoji}</span>
          <div className="flex-1 min-w-0">
            <div className="text-[18px] font-extrabold leading-tight truncate">{session.title}</div>
            <div className="text-[12.5px] text-white/50">
              {relativeDay(session.day)} · {durationLabel(session)}
              {session.finished_at ? " · закрыта" : ""}
            </div>
          </div>
          <button
            onClick={() => setMenu((v) => !v)}
            className="press w-9 h-9 shrink-0 rounded-full bg-white/12 grid place-items-center text-[16px] leading-none pb-1"
            aria-label="Меню тренировки"
          >
            •••
          </button>
        </div>

        <div className="flex items-end justify-between mt-4 mb-2">
          <div>
            <div className="text-[26px] font-extrabold leading-none">
              {stats.done}
              <span className="text-white/35 text-[17px]"> / {setsLabel(stats.planned)}</span>
            </div>
            <div className="text-[12.5px] text-white/45 mt-1">
              {stats.volume > 0 ? `${kg(stats.volume)} кг суммарно` : "ещё ничего не записано"}
            </div>
          </div>
          <div className="text-[26px] font-extrabold" style={{ color: hex(color) }}>{stats.percent}%</div>
        </div>
        <Progress percent={stats.percent} colorKey={color} />

        <AnimatePresence initial={false}>
          {menu && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="pt-3.5 space-y-2">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={() => note !== (session.note || "") && updateSession(session.id, { note: note.trim() || null })}
                  placeholder="Примечание: как прошло, что болело"
                  maxLength={200}
                  disabled={!canEdit}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/10 outline-none text-[13.5px] placeholder:text-white/30"
                />
                <button
                  onClick={onClose}
                  className="press w-full py-2.5 rounded-xl bg-white/10 text-[13.5px] font-bold"
                >
                  Свернуть
                </button>
                {canEdit && (
                  <button
                    onClick={async () => {
                      if (!confirm) { setConfirm(true); return; }
                      await deleteSession(session.id);
                      onClose();
                    }}
                    className="press w-full py-2.5 rounded-xl text-[13.5px] font-bold"
                    style={{ background: rgba("rose", 0.16), color: hex("rose") }}
                  >
                    {confirm ? "Точно удалить запись?" : "Удалить запись тренировки"}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {session.note && !menu && (
        <div className="text-[13px] text-white/40 px-1 mb-3 leading-relaxed">📝 {session.note}</div>
      )}

      {!mine.length ? (
        !mySets.length && (
          <Empty
            emoji="📋"
            title="В программе нет упражнений"
            subtitle="Откройте «Состав» и впишите, что делать — тогда в зале будет что отмечать."
          />
        )
      ) : (
        groups.map(({ block, items }) => (
          <div key={block?.id || "loose"} className="mb-4">
            <div className="text-[13px] font-bold tracking-[0.08em] uppercase text-white/30 px-1 mb-2 flex items-center gap-1.5">
              {block ? <><span>{block.emoji}</span>{block.title}</> : "Без раздела"}
            </div>
            <div className="space-y-2">
              {items.map((ex) => (
                <ExRow
                  key={ex.id}
                  ex={ex}
                  logged={mySets.filter((s) => s.exercise_id === ex.id)}
                  prev={previousSets(sets, ex.id, session.id)}
                  color={color}
                  onOpen={() => onOpenSet({ ex, session })}
                />
              ))}
            </div>
          </div>
        ))
      )}

      {canEdit && session.workout_id && (
        <button
          onClick={() => onAddExercise({ workoutId: session.workout_id, color })}
          className="press w-full mb-4 py-2.5 rounded-xl bg-white/5 border border-dashed border-white/15 text-[13.5px] font-semibold text-white/55"
        >
          ➕ Упражнение на ходу
        </button>
      )}

      {offPlan.length > 0 && (
        <div className="mb-4">
          <div className="text-[13px] font-bold tracking-[0.08em] uppercase text-white/30 px-1 mb-2">
            Записано вне плана
          </div>
          <div className="space-y-2">
            {offPlan.map((g) => (
              <div
                key={g.title}
                className="px-3.5 py-3 rounded-2xl"
                style={{ background: "rgba(255,255,255,.04)", border: "1px solid rgba(255,255,255,.07)" }}
              >
                <div className="text-[14.5px] font-bold truncate">{g.title}</div>
                <div className="text-[12.5px] text-white/45">
                  {g.list
                    .slice()
                    .sort((a, b) => (a.set_no || 0) - (b.set_no || 0))
                    .map((x) => setLabel(x, g.kind))
                    .join(", ")}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {canEdit && (mine.length > 0 || mySets.length > 0) && (
        <Button colorKey={color} onClick={finish} variant={session.finished_at ? "ghost" : "primary"}>
          {session.finished_at ? "Снова открыть тренировку" : "Завершить тренировку"}
        </Button>
      )}
    </div>
  );
}

function ExRow({ ex, logged, prev, color, onOpen }) {
  const planned = Math.max(1, ex.target_sets || 1);
  const full = logged.length >= planned;
  const kindId = ex.kind || "weight";
  const doneText = logged
    .slice()
    .sort((a, b) => (a.set_no || 0) - (b.set_no || 0))
    .map((s) => setLabel(s, kindId))
    .join(", ");

  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => { if (e.key === "Enter") onOpen(); }}
        className="press flex items-center gap-3 px-3.5 py-3 rounded-2xl cursor-pointer"
        style={{
          background: full ? "rgba(255,255,255,.04)" : rgba(color, 0.1),
          border: `1px solid ${full ? "rgba(255,255,255,.07)" : rgba(color, 0.18)}`,
          opacity: full ? 0.65 : 1,
        }}
      >
        <span
          className="w-9 h-9 shrink-0 rounded-xl grid place-items-center text-[12.5px] font-extrabold"
          style={{
            background: full ? rgba(color, 0.3) : "rgba(255,255,255,.07)",
            color: full ? hex(color) : "rgba(255,255,255,.65)",
          }}
        >
          {logged.length}/{planned}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-bold truncate">{ex.title}</div>
          <div className="text-[12.5px] text-white/45 truncate">
            {targetLabel(ex)}
            {ex.rest_sec ? ` · отдых ${secLabel(ex.rest_sec)}` : ""}
          </div>
          {doneText ? (
            <div className="text-[12.5px] mt-0.5 truncate" style={{ color: hex(color) }}>{doneText}</div>
          ) : prev ? (
            <div className="text-[12px] text-white/30 mt-0.5 truncate">
              в прошлый раз: {previousLabel(prev, kindId)}
            </div>
          ) : null}
        </div>
        <span className="text-[16px] text-white/25 shrink-0">›</span>
      </div>
    </motion.div>
  );
}

/* ---------------------------- запись подходов ---------------------------- */

const SET_COLOR = { weight: "lime", reps: "violet", time: "violet", cardio: "sky" };

/** Поля подхода зависят от вида упражнения */
const FIELDS = {
  weight: [{ k: "weight", label: "кг" }, { k: "reps", label: "раз" }],
  reps: [{ k: "reps", label: "раз" }],
  time: [{ k: "seconds", label: "сек" }],
  cardio: [{ k: "minutes", label: "мин" }, { k: "distance", label: "км" }],
};

/** Кардио вводим минутами, в базе лежат секунды */
const toForm = (v) => ({ ...v, minutes: v.seconds ? Math.round((v.seconds / 60) * 10) / 10 : 0 });
const fromForm = (f, kind) =>
  kind === "cardio"
    ? { weight: null, reps: null, seconds: f.minutes ? Math.round(f.minutes * 60) : null, distance: f.distance || null }
    : {
        weight: kind === "weight" ? f.weight || null : null,
        reps: kind === "weight" || kind === "reps" ? f.reps || null : null,
        seconds: kind === "time" ? f.seconds || null : null,
        distance: null,
      };

/** Пустой подход не записываем: иначе в истории появятся нули */
function filled(f, kind) {
  if (kind === "time") return Boolean(f.seconds);
  if (kind === "cardio") return Boolean(f.minutes || f.distance);
  return Boolean(f.reps);
}

function SetSheet({ open, session, ex, allSets, canEdit, onClose, onHistory, onBurst }) {
  const { logSet, deleteSet, updateExercise, showToast } = useStore();
  const [edits, setEdits] = useState({});
  const [extra, setExtra] = useState(0);
  const [rest, setRest] = useState(0);

  useEffect(() => {
    if (!open) return;
    setEdits({});
    setExtra(0);
    setRest(0);
  }, [open, ex?.id]);

  // тикаем по секунде, пока отдых не кончился: интервал пересоздаётся на
  // каждом шаге, зато нет вечного таймера на закрытой шторке
  useEffect(() => {
    if (!rest) return;
    const t = setTimeout(() => setRest((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(t);
  }, [rest]);

  const kindId = ex?.kind || "weight";
  const logged = useMemo(
    () => (ex && session ? allSets.filter((s) => s.session_id === session.id && s.exercise_id === ex.id) : []),
    [allSets, ex, session]
  );
  const prev = useMemo(
    () => (ex && session ? previousSets(allSets, ex.id, session.id) : null),
    [allSets, ex, session]
  );

  if (!ex || !session) return <Sheet open={open} onClose={onClose}><div /></Sheet>;

  const color = SET_COLOR[kindId] || "lime";
  const rows = [
    ...setRows(ex, logged),
    ...Array.from({ length: extra }, (_, i) => ({
      no: setRows(ex, logged).length + i + 1, set: null, extra: true,
    })),
  ];

  /** Значение поля: сначала то, что набрали руками, потом запись, потом план */
  const valueOf = (row, field) => {
    const key = `${row.no}:${field}`;
    if (edits[key] !== undefined) return edits[key];
    const base = toForm(draftFor(ex, { logged: row.set, prev, no: row.no, done: logged }));
    return plainNum(base[field]);
  };

  const readRow = (row) => {
    const out = {};
    for (const f of FIELDS[kindId]) out[f.k] = parseNum(valueOf(row, f.k)) || 0;
    return out;
  };

  async function toggle(row) {
    if (!canEdit) return;
    if (row.set) {
      await deleteSet(row.set.id);
      return;
    }
    const form = readRow(row);
    // пустой подход раньше просто не записывался и ничего не говорил —
    // со стороны это выглядело как «галочка не нажимается»
    if (!filled(form, kindId)) {
      showToast(
        kindId === "time" ? "Впишите, сколько секунд продержались"
          : kindId === "cardio" ? "Впишите минуты или километры"
            : "Впишите, сколько повторов получилось",
        "✍️"
      );
      return;
    }
    const ok = await logSet(session, ex, row.no, fromForm(form, kindId));
    if (ok) {
      onBurst?.(color);
      if (ex.rest_sec) setRest(ex.rest_sec);
    }
  }

  async function commit(row) {
    if (!canEdit || !row.set) return;
    const form = readRow(row);
    if (!filled(form, kindId)) return;
    const next = fromForm(form, kindId);
    const same = ["weight", "reps", "seconds", "distance"].every(
      (k) => Number(next[k] || 0) === Number(row.set[k] || 0)
    );
    if (!same) await logSet(session, ex, row.no, next);
  }

  const lastWeight = logged.length
    ? logged.reduce((m, s) => (s.set_no > m.set_no ? s : m), logged[0]).weight
    : null;
  const canPromote =
    canEdit && kindId === "weight" && Number(lastWeight) > 0 &&
    Number(lastWeight) !== Number(ex.target_weight || 0);

  return (
    <Sheet open={open} onClose={onClose} tall>
      <div className="px-5 pb-12">
        <div className="flex items-center justify-between py-3">
          <button onClick={onClose} className="press text-[15px] text-white/50 font-medium">Закрыть</button>
          <div className="text-[15px] font-bold truncate px-2">{ex.title}</div>
          <button
            onClick={() => onHistory(ex)}
            className="press text-[14px] font-bold"
            style={{ color: hex(color) }}
          >
            История
          </button>
        </div>

        <div
          className="rounded-2xl p-4 mb-4"
          style={{ background: rgba(color, 0.12), border: `1px solid ${rgba(color, 0.18)}` }}
        >
          <div className="text-[13px] font-bold text-white/50 uppercase tracking-[0.08em]">по плану</div>
          <div className="text-[19px] font-extrabold mt-0.5">{targetLabel(ex)}</div>
          {prev && (
            <div className="text-[12.5px] text-white/45 mt-1.5">
              прошлый раз {humanDate(prev.day)}: {previousLabel(prev, kindId)}
            </div>
          )}
          {ex.note && <div className="text-[12.5px] text-white/40 mt-1.5">📝 {ex.note}</div>}
        </div>

        {rest > 0 && (
          <div
            className="rounded-2xl px-4 py-3 mb-3 flex items-center justify-between"
            style={{ background: rgba("amber", 0.14), border: `1px solid ${rgba("amber", 0.26)}` }}
          >
            <div className="text-[14px] font-bold" style={{ color: hex("amber") }}>
              Отдых {secLabel(rest)}
            </div>
            <button onClick={() => setRest(0)} className="press text-[13px] font-bold text-white/55">
              Пропустить
            </button>
          </div>
        )}

        <div className="space-y-2">
          {rows.map((row) => (
            <div
              key={row.no}
              className="flex items-center gap-2 px-2.5 py-2 rounded-2xl"
              style={{
                background: row.set ? rgba(color, 0.1) : "rgba(255,255,255,.04)",
                border: `1px solid ${row.set ? rgba(color, 0.2) : "rgba(255,255,255,.07)"}`,
              }}
            >
              <span className="w-7 shrink-0 text-center text-[13px] font-extrabold text-white/40">
                {row.no}
              </span>
              {FIELDS[kindId].map((f) => (
                <label key={f.k} className="flex-1 min-w-0 flex items-center gap-1">
                  <input
                    value={valueOf(row, f.k)}
                    onChange={(e) =>
                      setEdits((prevEdits) => ({ ...prevEdits, [`${row.no}:${f.k}`]: cleanNumInput(e.target.value) }))
                    }
                    onBlur={() => commit(row)}
                    inputMode="decimal"
                    disabled={!canEdit}
                    placeholder="0"
                    className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-black/25 border border-white/10 outline-none
                               text-[16px] font-bold text-center placeholder:text-white/20 focus:border-white/25"
                  />
                  <span className="text-[12px] text-white/35 shrink-0">{f.label}</span>
                </label>
              ))}
              <CheckCircle
                done={Boolean(row.set)}
                colorKey={color}
                size={32}
                disabled={!canEdit}
                onClick={() => toggle(row)}
              />
            </div>
          ))}
        </div>

        {canEdit && (
          <button
            onClick={() => setExtra((v) => v + 1)}
            className="press w-full mt-2.5 py-2.5 rounded-xl bg-white/5 border border-dashed border-white/15 text-[13.5px] font-semibold text-white/55"
          >
            ➕ Ещё подход сверх плана
          </button>
        )}

        {canPromote && (
          <button
            onClick={() => updateExercise(ex.id, { target_weight: lastWeight })}
            className="press w-full mt-2.5 py-3 rounded-2xl text-[14px] font-bold"
            style={{ background: rgba(color, 0.16), color: hex(color) }}
          >
            Запомнить {kg(lastWeight)} кг как рабочий вес
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ------------------------------- программа ------------------------------- */

function PlanView({ workouts, blocks, exercises, canEdit, today, onOpen, onCreate }) {
  if (!workouts.length) {
    return (
      <Empty
        emoji="📋"
        title="Программ пока нет"
        subtitle={canEdit
          ? "Создайте тренировку — например «Ноги» на понедельник и четверг."
          : "Партнёр ещё ничего не собрал."}
        action={canEdit ? <Button onClick={onCreate}>Новая тренировка</Button> : null}
      />
    );
  }

  return (
    <div className="space-y-2.5">
      {workouts.map((w) => {
        const color = w.color || "lime";
        const mine = exercises.filter((e) => e.workout_id === w.id);
        const myBlocks = blocks.filter((b) => b.workout_id === w.id);
        const todayHit = isWorkoutDay(w, today);
        return (
          <button
            key={w.id}
            onClick={() => onOpen(w)}
            className="press w-full text-left rounded-[22px] p-4"
            style={{
              background: `linear-gradient(168deg, ${rgba(color, 0.1)} 0%, ${rgba(color, 0.3)} 100%), #0F0F14`,
              border: `1px solid ${rgba(color, todayHit ? 0.38 : 0.16)}`,
              opacity: w.status === "paused" ? 0.5 : 1,
            }}
          >
            <div className="flex items-start gap-3">
              <span className="text-[22px] leading-none shrink-0">{w.emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[16px] font-bold leading-snug">{w.title}</div>
                <div className="text-[12.5px] text-white/45">
                  {scheduleLabel(w)} · {mine.length} упр.
                  {myBlocks.length ? ` · ${blocksLabel(myBlocks.length)}` : ""}
                </div>
              </div>
              {w.status === "paused" ? (
                <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-white/12 shrink-0">пауза</span>
              ) : todayHit ? (
                <span
                  className="text-[11px] font-bold px-2 py-1 rounded-lg shrink-0"
                  style={{ background: rgba(color, 0.26), color: hex(color) }}
                >
                  сегодня
                </span>
              ) : null}
            </div>
            {mine.length > 0 && (
              <div className="text-[12.5px] text-white/35 mt-2.5 line-clamp-2">
                {mine.slice(0, 4).map((e) => e.title).join(" · ")}
                {mine.length > 4 ? ` и ещё ${mine.length - 4}` : ""}
              </div>
            )}
          </button>
        );
      })}

      {canEdit && (
        <button
          onClick={onCreate}
          className="press w-full py-3 rounded-2xl bg-white/5 border border-dashed border-white/15 text-[14px] font-semibold text-white/55"
        >
          ➕ Ещё тренировку
        </button>
      )}
    </div>
  );
}

function PickWorkoutSheet({ open, workouts, onPick, onClose }) {
  return (
    <Sheet open={open} onClose={onClose}>
      <div className="px-5 pb-10">
        <div className="flex items-center justify-between py-3">
          <button onClick={onClose} className="press text-[15px] text-white/50 font-medium">Закрыть</button>
          <div className="text-[15px] font-bold">Что тренируем</div>
          <span className="w-14" />
        </div>
        <div className="space-y-2">
          {workouts.map((w) => (
            <button
              key={w.id}
              onClick={() => onPick(w)}
              className="press w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left"
              style={{ background: rgba(w.color || "lime", 0.12), border: `1px solid ${rgba(w.color || "lime", 0.2)}` }}
            >
              <span className="text-[20px] shrink-0">{w.emoji}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-bold truncate">{w.title}</span>
                <span className="block text-[12.5px] text-white/40">{scheduleLabel(w)}</span>
              </span>
            </button>
          ))}
          {!workouts.length && (
            <div className="text-[13.5px] text-white/40 text-center py-6">
              Сначала соберите программу во вкладке «Программа».
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/* -------------------------------- прогресс -------------------------------- */

function ProgressView({ exercises, sets, ownerId, onOpen }) {
  const [days, setDays] = useState(30);

  const rows = useMemo(() => {
    const live = exercises.filter((e) => e.owner_id === ownerId);
    return live
      .map((ex) => {
        const mine = sets.filter((s) => s.exercise_id === ex.id);
        if (!mine.length) return null;
        return { ex, p: exerciseProgress(mine, { days, kind: ex.kind || "weight" }) };
      })
      .filter((r) => r && r.p)
      .sort((a, b) => (a.p.end.day < b.p.end.day ? 1 : a.p.end.day > b.p.end.day ? -1 : 0));
  }, [exercises, sets, ownerId, days]);

  if (!rows.length) {
    return (
      <Empty
        emoji="📈"
        title="Прогресс появится после первой тренировки"
        subtitle="Как только запишете подходы, здесь будет видно, на сколько прибавили в каждом упражнении."
      />
    );
  }

  return (
    <>
      <div className="mb-4">
        <SegmentedControl
          value={days}
          onChange={setDays}
          options={WINDOWS.map((w) => ({ value: w.v, label: w.t }))}
        />
      </div>
      <div className="space-y-2.5">
        {rows.map(({ ex, p }) => (
          <ProgressRow key={ex.id} ex={ex} p={p} onOpen={() => onOpen(ex)} />
        ))}
      </div>
    </>
  );
}

function ProgressRow({ ex, p, onOpen }) {
  const kindId = ex.kind || "weight";
  const up = p.delta > 0;
  const color = up ? "mint" : p.delta < 0 ? "rose" : "slate";
  return (
    <button
      onClick={onOpen}
      className="press w-full text-left rounded-[22px] p-4"
      style={{ background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.08)" }}
    >
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-[15.5px] font-bold truncate">{ex.title}</div>
          <div className="text-[12.5px] text-white/40">
            {kg(p.end.top)} {unitOf(kindId)} сейчас · лучшее {kg(p.best)} {unitOf(kindId)}
          </div>
          <div className="text-[12px] text-white/30 mt-0.5">
            {p.sessions
              ? `${trainingsLabel(p.sessions)} за ${WINDOWS.find((w) => w.v === p.days)?.t}`
              : "за период не делали"}
            {p.stale > 14 ? ` · не делали ${p.stale} дней` : ""}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[17px] font-extrabold" style={{ color: hex(color) }}>
            {deltaLabel(p, kindId)}
          </div>
          <div className="mt-1 flex justify-end">
            <Spark points={p.points} colorKey={color} />
          </div>
        </div>
      </div>
    </button>
  );
}

