// Анімовані фони. Усі варіанти лежать у сторінці одразу, але видно лише обраний
// (його задає html[data-fx], див. globals.css), тож у налаштуваннях фон міняється миттєво.
// Анімації суто CSS (transform/opacity), без JavaScript, тож майже не навантажують телефон.

// «Випадкові», але завжди однакові значення, щоб сервер і браузер збігалися
const PIXELS = Array.from({ length: 22 }, (_, i) => ({
  l: (i * 37 + 11) % 100,
  s: 6 + ((i * 5) % 9),
  d: 16 + ((i * 7) % 15),
  dl: -((i * 3) % 20),
  x: ((i * 13) % 60) - 30,
}));

const STARS = Array.from({ length: 38 }, (_, i) => ({
  l: (i * 29 + 7) % 100,
  t: (i * 53 + 13) % 100,
  s: 2 + (i % 3),
  d: 3 + ((i * 7) % 6),
  dl: -((i * 5) % 9),
}));

export default function BackgroundFx() {
  return (
    <div className="fx-root" aria-hidden="true">
      <div className="fx fx-aurora">
        <i />
        <i />
        <i />
      </div>

      <div className="fx fx-pixels">
        {PIXELS.map((p, i) => (
          <i
            key={i}
            style={
              {
                "--l": `${p.l}%`,
                "--s": `${p.s}px`,
                "--d": `${p.d}s`,
                "--dl": `${p.dl}s`,
                "--x": `${p.x}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="fx fx-grid">
        <i />
      </div>

      <div className="fx fx-stars">
        {STARS.map((p, i) => (
          <i
            key={i}
            style={
              {
                "--l": `${p.l}%`,
                "--t": `${p.t}%`,
                "--s": `${p.s}px`,
                "--d": `${p.d}s`,
                "--dl": `${p.dl}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
