/**
 * Faixa azul do topo das páginas públicas, com os grafismos da marca Scanntech
 * (losangos encaixados e anel, nas cores azul, preto e laranja).
 */
export function Hero({ sobretitulo, titulo, sub, intro, selos, curto }: {
  sobretitulo: React.ReactNode;
  titulo: string;
  sub?: string;
  intro?: string;
  selos?: string[];
  curto?: boolean;
}) {
  return (
    <section className={`hero ${curto ? "hero-curto" : ""}`}>
      <div className="hero-arte" aria-hidden="true">
        <svg viewBox="0 0 600 640" xmlns="http://www.w3.org/2000/svg">
          <path d="M-60 660 300 300 660 660Z" fill="#3e8dff" />
          <path d="M30 660 300 390 570 660Z" fill="#0b0f19" />
          <path d="M110 660 300 470 490 660Z" fill="#ff6e3b" />
          <circle className="arte-anel" cx="470" cy="170" r="80" fill="none" stroke="#ff6e3b" strokeWidth="56" />
          <circle className="arte-anel" cx="470" cy="170" r="80" fill="none" stroke="#92c4ff" strokeWidth="56" strokeDasharray="125.7 377" transform="rotate(180 470 170)" />
          <rect className="arte-anel" x="150" y="110" width="52" height="52" fill="#92c4ff" opacity=".55" />
          <rect className="arte-anel" x="202" y="162" width="52" height="52" fill="#ffffff" opacity=".18" />
        </svg>
      </div>
      <div className="container">
        <div className="hero-txt">
          <div className="hero-sobretitulo">{sobretitulo}</div>
          <h1>{titulo}</h1>
          {sub && <p className="hero-sub">{sub}</p>}
          {intro && <p className="hero-intro">{intro}</p>}
          {selos && (
            <ul className="selos">
              {selos.map((s) => (
                <li key={s}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#92c4ff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
