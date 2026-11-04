import { useEffect, useState } from "react";
import Sheet from "../components/Sheet";
import EmojiPicker from "../components/EmojiPicker";
import { Button, Field, Switch, TextInput } from "../components/ui";
import { useStore } from "../lib/store";
import { COLORS, COLOR_KEYS, hex, rgba } from "../lib/theme";
import { WEEKDAY_SHORT } from "../lib/date";
import { scheduleLabel } from "../lib/workouts";

const EMOJI = [
  "🏋️","🦵","💪","🫀","🧘","🤸","🏃","🚴","🏊","🥊","🤾","⛹️","🪢","🧗","🛹","⚽️",
  "🔥","⚡️","🦍","🐺","🥵","🧊","🏆","📈","🦴","🫁","🖐","🦶","🕺","🎯",
];

const EMPTY = {
  title: "", emoji: "🏋️", color: "lime", note: "", weekdays: [], status: "active",
};

/** Программа тренировки: название, цвет и дни, в которые она стоит */
export default function WorkoutEditor({ open, workout, onClose, onCreated }) {
  const { createWorkout, updateWorkout, deleteWorkout } = useStore();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editing = Boolean(workout);

  useEffect(() => {
    if (!open) return;
    setForm(workout
      ? { ...EMPTY, ...workout, note: workout.note || "", weekdays: workout.weekdays || [] }
      : EMPTY);
    setConfirmDelete(false);
    setBusy(false);
  }, [open, workout]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const color = form.color || "lime";

  function toggleDay(d) {
    const has = form.weekdays.includes(d);
    set({
      weekdays: has
        ? form.weekdays.filter((x) => x !== d)
        : [...form.weekdays, d].sort((a, b) => a - b),
    });
  }

  async function save() {
    if (!form.title.trim() || busy) return;
    setBusy(true);
    const payload = {
      title: form.title.trim(),
      emoji: form.emoji,
      color: form.color,
      note: form.note?.trim() || null,
      weekdays: form.weekdays,
      status: form.status,
    };
    try {
      if (editing) await updateWorkout(workout.id, payload);
      else {
        const made = await createWorkout(payload);
        if (!made) return;
        onCreated?.(made);
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    await deleteWorkout(workout.id);
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} tall>
      <div className="px-5 pb-12">
        <div className="flex items-center justify-between py-3">
          <button onClick={onClose} className="press text-[15px] text-white/50 font-medium">Отмена</button>
          <div className="text-[15px] font-bold">{editing ? "Тренировка" : "Новая тренировка"}</div>
          <button
            onClick={save}
            disabled={busy || !form.title.trim()}
            className="press text-[15px] font-bold disabled:opacity-30"
            style={{ color: hex(color) }}
          >
            {editing ? "Сохранить" : "Создать"}
          </button>
        </div>

        <div
          className="rounded-2xl p-4 mb-6 flex items-center gap-3"
          style={{ background: rgba(color, 0.12), border: `1px solid ${rgba(color, 0.18)}` }}
        >
          <span
            className="w-11 h-11 rounded-2xl grid place-items-center text-[22px] shrink-0"
            style={{ background: rgba(color, 0.2) }}
          >
            {form.emoji}
          </span>
          <div className="min-w-0">
            <div className="text-[16px] font-bold truncate">{form.title || "Например, Ноги"}</div>
            <div className="text-[13px] text-white/40 truncate">{scheduleLabel(form)}</div>
          </div>
        </div>

        <div className="space-y-6">
          <Field label="Название">
            <TextInput
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="Ноги"
              maxLength={60}
            />
          </Field>

          <Field
            label="В какие дни"
            hint={form.weekdays.length
              ? "В эти дни тренировка сама появится во вкладке «Сегодня»."
              : "Без дней — тренировка живёт в программе и запускается вручную."}
          >
            <div className="flex gap-1.5">
              {WEEKDAY_SHORT.map((d, i) => {
                const on = form.weekdays.includes(i + 1);
                return (
                  <button
                    key={d}
                    onClick={() => toggleDay(i + 1)}
                    className="flex-1 py-2.5 rounded-xl text-[12.5px] font-bold press"
                    style={{
                      background: on ? hex(color) : "rgba(255,255,255,.06)",
                      color: on ? "#0A0A0E" : "rgba(255,255,255,.5)",
                    }}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Примечание" hint="Разминка, на что обратить внимание в этот день.">
            <TextInput
              value={form.note}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="Приседы в начале, пока свежий"
              maxLength={200}
            />
          </Field>

          {editing && (
            <div className="rounded-2xl bg-white/5 border border-white/8">
              <div className="flex items-center justify-between px-4 py-3.5">
                <div>
                  <div className="text-[15px] font-semibold">На паузе</div>
                  <div className="text-[12.5px] text-white/35">Пропадёт из «Сегодня», состав сохранится</div>
                </div>
                <Switch
                  checked={form.status === "paused"}
                  onChange={(v) => set({ status: v ? "paused" : "active" })}
                />
              </div>
            </div>
          )}

          <Field label="Иконка">
            <EmojiPicker
              value={form.emoji}
              onChange={(emoji) => set({ emoji })}
              list={EMOJI}
              colorKey={color}
              cols={10}
              size={17}
              maxHeight={132}
            />
          </Field>

          <Field label="Цвет">
            <div className="flex flex-wrap gap-2.5">
              {COLOR_KEYS.map((k) => (
                <button
                  key={k}
                  onClick={() => set({ color: k })}
                  className="w-9 h-9 rounded-full press"
                  style={{
                    background: hex(k),
                    boxShadow: form.color === k ? `0 0 0 2.5px #111116, 0 0 0 4.5px ${hex(k)}` : "none",
                  }}
                  aria-label={COLORS[k].label}
                />
              ))}
            </div>
          </Field>

          <Button onClick={save} disabled={busy || !form.title.trim()} colorKey={color}>
            {editing ? "Сохранить" : "Создать и собрать состав"}
          </Button>

          {editing && (
            <>
              <Button variant="danger" onClick={remove}>
                {confirmDelete ? "Точно удалить тренировку?" : "Удалить тренировку"}
              </Button>
              <div className="text-[12px] text-white/30 leading-relaxed text-center">
                Проведённые тренировки и записанные подходы останутся в истории.
              </div>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}
