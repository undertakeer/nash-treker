import { useEffect, useState } from "react";
import Sheet from "../components/Sheet";
import { Button, Field, TextInput } from "../components/ui";
import { useStore } from "../lib/store";
import { hex, rgba } from "../lib/theme";
import {
  EX_KINDS, REST_PRESETS, cleanNumInput, parseNum, plainNum, secLabel, targetLabel,
} from "../lib/workouts";

const EMPTY = {
  title: "", kind: "weight", block_id: null, target_sets: 3, target_reps: 10,
  target_weight: "", target_seconds: 40, target_distance: "", rest_sec: 90, note: "",
};

/** Упражнение внутри раздела: что делать, сколько и с каким весом */
export default function ExerciseEditor({
  open, workoutId, blockId, ex, blocks = [], colorKey = "lime", onClose,
}) {
  const { createExercise, updateExercise, deleteExercise } = useStore();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editing = Boolean(ex);

  useEffect(() => {
    if (!open) return;
    setForm(ex
      ? {
          ...EMPTY,
          ...ex,
          block_id: ex.block_id ?? null,
          target_weight: plainNum(ex.target_weight),
          target_distance: plainNum(ex.target_distance),
          target_reps: ex.target_reps || "",
          target_seconds: ex.target_seconds || 40,
          rest_sec: ex.rest_sec ?? 90,
          note: ex.note || "",
        }
      : { ...EMPTY, block_id: blockId ?? null });
    setConfirmDelete(false);
    setBusy(false);
  }, [open, ex, blockId]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const kind = form.kind || "weight";

  const preview = {
    kind,
    target_sets: Number(form.target_sets) || 1,
    target_reps: Number(form.target_reps) || null,
    target_weight: parseNum(form.target_weight),
    target_seconds: Number(form.target_seconds) || null,
    target_distance: parseNum(form.target_distance),
  };

  async function save() {
    if (!form.title.trim() || busy) return;
    setBusy(true);
    const payload = {
      title: form.title.trim(),
      kind,
      // кардио — одна запись за тренировку, подходов у него не бывает
      target_sets: kind === "cardio" ? 1 : Math.min(30, Math.max(1, Number(form.target_sets) || 1)),
      target_reps: kind === "weight" || kind === "reps" ? Number(form.target_reps) || null : null,
      target_weight: kind === "weight" ? parseNum(form.target_weight) : null,
      target_seconds: kind === "time" || kind === "cardio" ? Number(form.target_seconds) || null : null,
      target_distance: kind === "cardio" ? parseNum(form.target_distance) : null,
      rest_sec: Number(form.rest_sec) || null,
      note: form.note?.trim() || null,
      block_id: form.block_id || null,
    };
    try {
      if (editing) await updateExercise(ex.id, payload);
      else {
        const made = await createExercise(workoutId, payload);
        if (!made) return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    await deleteExercise(ex.id);
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} tall>
      <div className="px-5 pb-12">
        <div className="flex items-center justify-between py-3">
          <button onClick={onClose} className="press text-[15px] text-white/50 font-medium">Отмена</button>
          <div className="text-[15px] font-bold">{editing ? "Упражнение" : "Новое упражнение"}</div>
          <button
            onClick={save}
            disabled={busy || !form.title.trim()}
            className="press text-[15px] font-bold disabled:opacity-30"
            style={{ color: hex(colorKey) }}
          >
            {editing ? "Сохранить" : "Добавить"}
          </button>
        </div>

        <div
          className="rounded-2xl p-4 mb-6"
          style={{ background: rgba(colorKey, 0.12), border: `1px solid ${rgba(colorKey, 0.18)}` }}
        >
          <div className="text-[16px] font-bold truncate">{form.title || "Название упражнения"}</div>
          <div className="text-[13px] text-white/45">
            {targetLabel(preview)}
            {Number(form.rest_sec) ? ` · отдых ${secLabel(form.rest_sec)}` : ""}
          </div>
        </div>

        <div className="space-y-6">
          <Field label="Что делаем">
            <TextInput
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="Жим лёжа"
              maxLength={80}
            />
          </Field>

          {blocks.length > 0 && (
            <Field label="В каком разделе" hint="Упражнение можно перенести в другой раздел в любой момент.">
              <div className="flex flex-wrap gap-2">
                {[{ id: null, title: "Без раздела", emoji: "·" }, ...blocks].map((b) => {
                  const on = (form.block_id || null) === b.id;
                  return (
                    <button
                      key={b.id || "none"}
                      onClick={() => set({ block_id: b.id })}
                      className="press px-3.5 py-2.5 rounded-xl text-[13px] font-bold"
                      style={{
                        background: on ? hex(colorKey) : "rgba(255,255,255,.06)",
                        color: on ? "#0A0A0E" : "rgba(255,255,255,.55)",
                      }}
                    >
                      {b.emoji} {b.title}
                    </button>
                  );
                })}
              </div>
            </Field>
          )}

          <Field label="Как считаем">
            <div className="space-y-2">
              {EX_KINDS.map((k) => (
                <button
                  key={k.id}
                  onClick={() => set({ kind: k.id })}
                  className="w-full press py-3 px-4 rounded-2xl text-left"
                  style={{
                    background: kind === k.id ? rgba(colorKey, 0.18) : "rgba(255,255,255,.05)",
                    border: `1px solid ${kind === k.id ? rgba(colorKey, 0.36) : "rgba(255,255,255,.08)"}`,
                  }}
                >
                  <div className="text-[14px] font-semibold">{k.emoji} {k.label}</div>
                  <div className="text-[12px] text-white/35">{k.hint}</div>
                </button>
              ))}
            </div>
          </Field>

          {kind !== "cardio" && (
            <Field label="Подходы">
              <div className="flex gap-1.5 flex-wrap">
                {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                  <button
                    key={n}
                    onClick={() => set({ target_sets: n })}
                    className="w-[38px] h-[38px] rounded-xl text-[14px] font-bold press"
                    style={{
                      background: Number(form.target_sets) === n ? hex(colorKey) : "rgba(255,255,255,.06)",
                      color: Number(form.target_sets) === n ? "#0A0A0E" : "rgba(255,255,255,.6)",
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </Field>
          )}

          {(kind === "weight" || kind === "reps") && (
            <Field label="Повторов в подходе" hint="Если по-разному — впишите нижнюю границу, в зале всё равно отметите факт.">
              <TextInput
                value={form.target_reps}
                onChange={(e) => set({ target_reps: e.target.value.replace(/\D/g, "").slice(0, 3) })}
                inputMode="numeric"
                placeholder="10"
              />
            </Field>
          )}

          {kind === "weight" && (
            <Field label="Рабочий вес, кг" hint="Чтобы не вспоминать в зале. Подставится сам в каждый подход.">
              <TextInput
                value={form.target_weight}
                onChange={(e) => set({ target_weight: cleanNumInput(e.target.value) })}
                inputMode="decimal"
                placeholder="60"
              />
            </Field>
          )}

          {(kind === "time" || kind === "cardio") && (
            <Field
              label={kind === "cardio" ? "Сколько минут" : "Сколько секунд"}
              hint={kind === "cardio" ? "20 минут = 1200 секунд, пересчитаем сами." : "Планка, вис, удержание."}
            >
              <div className="flex items-center gap-2.5">
                <TextInput
                  value={kind === "cardio"
                    ? plainNum(Math.round(((Number(form.target_seconds) || 0) / 60) * 10) / 10)
                    : form.target_seconds}
                  onChange={(e) => {
                    const raw = Number(cleanNumInput(e.target.value).replace(",", ".")) || 0;
                    set({ target_seconds: kind === "cardio" ? Math.round(raw * 60) : Math.round(raw) });
                  }}
                  inputMode="decimal"
                  placeholder={kind === "cardio" ? "20" : "40"}
                  className="flex-1 min-w-0"
                />
                <span className="text-[14px] text-white/45 shrink-0">{kind === "cardio" ? "мин" : "сек"}</span>
              </div>
            </Field>
          )}

          {kind === "cardio" && (
            <Field label="Дистанция, км" hint="Можно оставить пустым.">
              <TextInput
                value={form.target_distance}
                onChange={(e) => set({ target_distance: cleanNumInput(e.target.value) })}
                inputMode="decimal"
                placeholder="3"
              />
            </Field>
          )}

          <Field label="Отдых между подходами" hint="Если задан — после отметки подхода пойдёт отсчёт.">
            <div className="flex gap-1.5 flex-wrap">
              {REST_PRESETS.map((n) => (
                <button
                  key={n}
                  onClick={() => set({ rest_sec: n })}
                  className="press px-3.5 py-2.5 rounded-xl text-[13px] font-bold"
                  style={{
                    background: Number(form.rest_sec) === n ? hex(colorKey) : "rgba(255,255,255,.06)",
                    color: Number(form.rest_sec) === n ? "#0A0A0E" : "rgba(255,255,255,.55)",
                  }}
                >
                  {n ? secLabel(n) : "без отсчёта"}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Примечание" hint="Техника, высота, угол — что важно не забыть.">
            <TextInput
              value={form.note}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="Спина прижата, без отбива"
              maxLength={200}
            />
          </Field>

          <Button onClick={save} disabled={busy || !form.title.trim()} colorKey={colorKey}>
            {editing ? "Сохранить" : "Добавить упражнение"}
          </Button>

          {editing && (
            <Button variant="danger" onClick={remove}>
              {confirmDelete ? "Точно убрать из программы?" : "Убрать из программы"}
            </Button>
          )}

          {editing && (
            <div className="text-[12px] text-white/30 leading-relaxed text-center">
              Записанные подходы останутся в истории — удаляется только пункт плана.
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}
