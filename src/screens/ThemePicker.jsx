import Sheet from "../components/Sheet";
import { Card } from "../components/ui";
import { useStore } from "../lib/store";
import { hex, rgba } from "../lib/theme";
import { THEMES, activeTheme, newYearCountdown } from "../lib/themes";
import { todayISO } from "../lib/date";

const AUTO = {
  id: "auto",
  label: "По сезону",
  emoji: "🗓",
  hint: "Праздничное оформление включается само и уходит, когда праздник прошёл",
};

/** Выбор оформления. Новые темы добавляются в src/lib/themes.js — список тут сам их подхватит. */
export default function ThemePicker({ open, onClose }) {
  const { theme, setTheme } = useStore();
  const chosen = theme || "auto";
  const now = activeTheme(theme);
  const ny = newYearCountdown(todayISO());

  return (
    <Sheet open={open} onClose={onClose} tall>
      <div className="px-5 pb-12">
        <div className="flex items-center justify-between py-3">
          <button onClick={onClose} className="press text-[15px] text-white/50 font-medium">Закрыть</button>
          <div className="text-[15px] font-bold">Оформление</div>
          <span className="w-14" />
        </div>

        <div className="text-[13px] text-white/40 leading-relaxed mb-4">
          Сейчас включено: <b className="text-white/70">{now.emoji} {now.label}</b>.
          Настройка своя у каждого — партнёр этого не увидит.
        </div>

        <Card className="divide-y divide-white/6">
          {[AUTO, ...THEMES].map((t) => {
            const on = chosen === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTheme(t.id === "auto" ? null : t.id)}
                className="press w-full flex items-center gap-3 px-4 py-3.5 text-left"
              >
                <span className="text-[20px] w-7 text-center shrink-0">{t.emoji}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold">{t.label}</span>
                  <span className="block text-[12.5px] text-white/40 leading-snug">{t.hint}</span>
                </span>
                <span
                  className="w-6 h-6 rounded-full grid place-items-center shrink-0 text-[13px] font-bold"
                  style={{
                    background: on ? hex("mint") : "rgba(255,255,255,.08)",
                    color: on ? "#0A0A0E" : "transparent",
                  }}
                >
                  ✓
                </span>
              </button>
            );
          })}
        </Card>

        {now.id === "ny" && (
          <div
            className="mt-4 rounded-2xl px-4 py-3.5 text-[13.5px] leading-relaxed"
            style={{ background: rgba("sky", 0.12), border: `1px solid ${rgba("sky", 0.22)}` }}
          >
            🎄 {ny.fresh ? ny.text : `До Нового года ${ny.left === 0 ? "совсем чуть-чуть" : ny.text.replace("до ", "осталось ").replace(`${ny.year}-го `, "")}`}.
            {" "}Снег идёт поверх экрана, а салют за выполненную привычку стал снежным.
          </div>
        )}
      </div>
    </Sheet>
  );
}
