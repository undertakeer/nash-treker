import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Sheet from "../components/Sheet";
import EmojiPicker from "../components/EmojiPicker";
import ExerciseEditor from "./ExerciseEditor";
import { Button, Field, TextInput } from "../components/ui";
import { useStore } from "../lib/store";
import { hex, rgba } from "../lib/theme";
import { groupByBlock, scheduleLabel, secLabel, setsLabel, targetLabel } from "../lib/workouts";

const BLOCK_EMOJI = [
  "💪","🏋️","🦵","🤸","🏃","🔥","🧘","🥊","⚡️","🎯","🧊","🫀","🪢","🧗","⏱","🏆",
];

/** Состав тренировки: свои разделы и упражнения внутри них */
export default function WorkoutDetail({ workout, onClose, onEdit, onStart }) {
  const {
    uid, workoutBlocks, workoutExercises, reorderBlocks, reorderExercises,
  } = useStore();
  const [exEditor, setExEditor] = useState(null);
  const [blockSheet, setBlockSheet] = useState(null);

  const mineWorkout = workout?.owner_id === uid;
  const color = workout?.color || "lime";

  const blocks = useMemo(
    () => workoutBlocks.filter((b) => b.workout_id === workout?.id),
    [workoutBlocks, workout?.id]
  );
  const exercises = useMemo(
    () => workoutExercises.filter((e) => e.workout_id === workout?.id),
    [workoutExercises, workout?.id]
  );
  // пустой тренировке всё равно нужна группа: иначе первое упражнение
  // некуда добавить, пока не заведёшь раздел
  const groups = useMemo(() => {
    const g = groupByBlock(blocks, exercises);
    return g.length ? g : [{ block: null, items: [] }];
  }, [blocks, exercises]);

  if (!workout) return null;

  const totalSets = exercises.reduce((s, e) => s + (e.target_sets || 1), 0);

  function moveBlock(index, dir) {
    const ordered = groups.filter((g) => g.block).map((g) => g.block);
    const j = index + dir;
    if (j < 0 || j >= ordered.length) return;
    const next = ordered.slice();
    [next[index], next[j]] = [next[j], next[index]];
    reorderBlocks(next.map((b) => b.id));
  }

  function moveEx(group, index, dir) {
    const j = index + dir;
    if (j < 0 || j >= group.items.length) return;
    const next = group.items.slice();
    [next[index], next[j]] = [next[j], next[index]];
    const flat = groups.flatMap((g) => (g === group ? next : g.items)).map((e) => e.id);
    reorderExercises(flat);
  }

  return (
    <>
      <Sheet open={Boolean(workout)} onClose={onClose} tall>
        <div className="px-5 pb-12">
          <div className="flex items-center justify-between py-2">
            <button
              onClick={onClose}
              className="press w-9 h-9 rounded-full bg-white/8 grid place-items-center text-[19px] leading-none text-white/60"
              aria-label="Закрыть"
            >
              ×
            </button>
            {mineWorkout && (
              <button
                onClick={() => onEdit(workout)}
                className="press px-4 py-2 rounded-full bg-white/8 text-[14px] font-bold"
              >
                Изменить
              </button>
            )}
          </div>

          <div className="flex items-start gap-3 mb-1 mt-1">
            <span className="text-[30px] leading-none shrink-0">{workout.emoji}</span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[24px] font-extrabold leading-tight">{workout.title}</h2>
              <div className="text-[13px] text-white/45">
                {scheduleLabel(workout)} · {exercises.length} упр. · {setsLabel(totalSets)}
                {workout.status === "paused" ? " · пауза" : ""}
              </div>
            </div>
          </div>
          {workout.note && (
            <div className="text-[13px] text-white/40 leading-relaxed mt-2">📝 {workout.note}</div>
          )}

          {mineWorkout && workout.status === "active" && (
            <div className="mt-4">
              <Button colorKey={color} onClick={() => onStart(workout)}>Начать эту тренировку</Button>
            </div>
          )}

          <div className="mt-6 space-y-5">
            {!exercises.length && !blocks.length && (
              <div className="text-[13.5px] text-white/40 leading-relaxed text-center px-3">
                Состав пока пустой. Можно сразу вписать упражнения, а можно сначала
                сделать разделы — силовые, прыжковые, концовка.
              </div>
            )}

            {groups.map((group, gi) => (
              <div key={group.block?.id || "loose"}>
                <div className="flex items-center gap-2 px-1 mb-2">
                  <div className="flex-1 min-w-0 text-[13px] font-bold tracking-[0.08em] uppercase text-white/35 truncate">
                    {group.block ? `${group.block.emoji} ${group.block.title}` : "Без раздела"}
                  </div>
                  {mineWorkout && group.block && (
                    <>
                      <Arrow label="Выше" onClick={() => moveBlock(gi, -1)} dir="up" />
                      <Arrow label="Ниже" onClick={() => moveBlock(gi, 1)} dir="down" />
                      <button
                        onClick={() => setBlockSheet({ block: group.block })}
                        className="press w-7 h-7 rounded-lg bg-white/8 grid place-items-center text-[12px] text-white/55"
                        aria-label="Настроить раздел"
                      >
                        ✎
                      </button>
                    </>
                  )}
                </div>

                <div className="space-y-2">
                  <AnimatePresence initial={false}>
                    {group.items.map((ex, i) => (
                      <motion.div key={ex.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                        <div
                          className="flex items-center gap-2 px-3 py-2.5 rounded-2xl"
                          style={{ background: rgba(color, 0.08), border: `1px solid ${rgba(color, 0.14)}` }}
                        >
                          <button
                            onClick={() => mineWorkout && setExEditor({ ex })}
                            className="press flex-1 min-w-0 text-left"
                          >
                            <div className="text-[14.5px] font-bold truncate">{ex.title}</div>
                            <div className="text-[12.5px] text-white/45 truncate">
                              {targetLabel(ex)}
                              {ex.rest_sec ? ` · отдых ${secLabel(ex.rest_sec)}` : ""}
                            </div>
                            {ex.note && (
                              <div className="text-[12px] text-white/30 truncate">{ex.note}</div>
                            )}
                          </button>
                          {mineWorkout && (
                            <div className="flex flex-col gap-1 shrink-0">
                              <Arrow label="Выше" onClick={() => moveEx(group, i, -1)} dir="up" />
                              <Arrow label="Ниже" onClick={() => moveEx(group, i, 1)} dir="down" />
                            </div>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  {mineWorkout && (
                    <button
                      onClick={() => setExEditor({ blockId: group.block?.id || null })}
                      className="press w-full py-2.5 rounded-xl bg-white/5 border border-dashed border-white/15 text-[13.5px] font-semibold text-white/55"
                    >
                      ➕ Добавить упражнение{group.block ? ` в «${group.block.title}»` : ""}
                    </button>
                  )}
                </div>
              </div>
            ))}

            {mineWorkout && (
              <button
                onClick={() => setBlockSheet({ block: null })}
                className="press w-full py-3 rounded-2xl text-[14px] font-bold"
                style={{ background: rgba(color, 0.16), color: hex(color) }}
              >
                ➕ Новый раздел
              </button>
            )}
          </div>
        </div>
      </Sheet>

      <ExerciseEditor
        open={Boolean(exEditor)}
        workoutId={workout.id}
        blockId={exEditor?.blockId ?? exEditor?.ex?.block_id ?? null}
        ex={exEditor?.ex || null}
        blocks={blocks}
        colorKey={color}
        onClose={() => setExEditor(null)}
      />

      <BlockSheet
        open={Boolean(blockSheet)}
        workoutId={workout.id}
        block={blockSheet?.block || null}
        colorKey={color}
        onClose={() => setBlockSheet(null)}
      />
    </>
  );
}

function Arrow({ onClick, dir, label }) {
  return (
    <button
      onClick={onClick}
      className="press w-7 h-6 rounded-lg bg-white/8 grid place-items-center text-[10px] text-white/55"
      aria-label={label}
    >
      {dir === "up" ? "▲" : "▼"}
    </button>
  );
}

/** Раздел внутри тренировки: силовые, прыжковые, концовка — как захочется */
function BlockSheet({ open, workoutId, block, colorKey, onClose }) {
  const { createBlock, updateBlock, deleteBlock } = useStore();
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("💪");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editing = Boolean(block);

  useEffect(() => {
    if (!open) return;
    setTitle(block?.title || "");
    setEmoji(block?.emoji || "💪");
    setConfirmDelete(false);
    setBusy(false);
  }, [open, block]);

  async function save() {
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      if (editing) await updateBlock(block.id, { title: name, emoji });
      else {
        const made = await createBlock(workoutId, { title: name, emoji });
        if (!made) return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    await deleteBlock(block.id);
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose}>
      <div className="px-5 pb-10">
        <div className="flex items-center justify-between py-3">
          <button onClick={onClose} className="press text-[15px] text-white/50 font-medium">Отмена</button>
          <div className="text-[15px] font-bold">{editing ? "Раздел" : "Новый раздел"}</div>
          <button
            onClick={save}
            disabled={busy || !title.trim()}
            className="press text-[15px] font-bold disabled:opacity-30"
            style={{ color: hex(colorKey) }}
          >
            {editing ? "Сохранить" : "Создать"}
          </button>
        </div>

        <div className="space-y-6">
          <Field label="Название" hint="Силовые, прыжковые, концовка — как называете сами.">
            <TextInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Силовые"
              maxLength={40}
            />
          </Field>

          <Field label="Иконка">
            <EmojiPicker
              value={emoji}
              onChange={setEmoji}
              list={BLOCK_EMOJI}
              colorKey={colorKey}
              cols={8}
              size={18}
              maxHeight={96}
            />
          </Field>

          {editing && (
            <>
              <Button variant="danger" onClick={remove}>
                {confirmDelete ? "Точно удалить раздел?" : "Удалить раздел"}
              </Button>
              <div className="text-[12px] text-white/30 leading-relaxed text-center">
                Упражнения не пропадут — останутся в тренировке без раздела.
              </div>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}
