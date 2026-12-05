// Снежинки раскидываем один раз при загрузке модуля: случайность внутри
// рендера React запрещает, да и пересчитывать их незачем.
const FLAKES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: Math.random() * 100,
  size: 8 + Math.random() * 12,
  duration: 9 + Math.random() * 11,
  // отрицательная задержка: снег идёт уже в момент открытия, а не копится сверху
  delay: -Math.random() * 20,
  drift: `${(Math.random() - 0.5) * 70}px`,
  opacity: 0.2 + Math.random() * 0.4,
  glyph: ["❄", "❅", "•", "❆"][i % 4],
}));

/**
 * Снег поверх экрана. Падает средствами CSS, без таймеров и перерисовок:
 * на телефоне это дешевле всего, а касания проходят сквозь него насквозь.
 */
export default function Snow() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {FLAKES.map((f) => (
        <span
          key={f.id}
          className="snow-flake"
          style={{
            left: `${f.left}%`,
            fontSize: f.size,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            "--drift": f.drift,
          }}
        >
          {f.glyph}
        </span>
      ))}
    </div>
  );
}
