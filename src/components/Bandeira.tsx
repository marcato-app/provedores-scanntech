/**
 * Bandeiras desenhadas em SVG (proporção 3:2). Emojis de bandeira não aparecem no Windows
 * (viram letras "BR"), então o site usa estes desenhos em todo lugar.
 */
const DESENHOS: Record<string, React.ReactNode> = {
  br: (
    <>
      <rect width="30" height="20" fill="#009c3b" />
      <polygon points="15,2.2 27.6,10 15,17.8 2.4,10" fill="#ffdf00" />
      <circle cx="15" cy="10" r="4.6" fill="#002776" />
      <path d="M10.6 9.1c3-.9 6.4-.5 8.8 1" stroke="#fff" strokeWidth="0.8" fill="none" />
    </>
  ),
  mx: (
    <>
      <rect width="10" height="20" fill="#006847" />
      <rect x="10" width="10" height="20" fill="#fff" />
      <rect x="20" width="10" height="20" fill="#ce1126" />
      <circle cx="15" cy="10" r="2.3" fill="#8c5a2b" />
      <path d="M12.6 11.4c1.4 1.4 3.4 1.4 4.8 0" stroke="#3a7d22" strokeWidth="0.7" fill="none" />
    </>
  ),
  co: (
    <>
      <rect width="30" height="10" fill="#fcd116" />
      <rect y="10" width="30" height="5" fill="#003893" />
      <rect y="15" width="30" height="5" fill="#ce1126" />
    </>
  ),
  uy: (
    <>
      <rect width="30" height="20" fill="#fff" />
      {[1, 3, 5, 7].map((i) => <rect key={i} y={(i * 20) / 9} width="30" height={20 / 9} fill="#0038a8" />)}
      <rect width="11.1" height="11.1" fill="#fff" />
      <circle cx="5.55" cy="5.55" r="3.1" fill="#fcd116" opacity="0.45" />
      <circle cx="5.55" cy="5.55" r="2.2" fill="#fcd116" stroke="#7b3f00" strokeWidth="0.25" />
    </>
  ),
  ar: (
    <>
      <rect width="30" height="20" fill="#74acdf" />
      <rect y="6.67" width="30" height="6.67" fill="#fff" />
      <circle cx="15" cy="10" r="2.3" fill="#f6b40e" opacity="0.5" />
      <circle cx="15" cy="10" r="1.6" fill="#f6b40e" stroke="#85340a" strokeWidth="0.2" />
    </>
  ),
  pe: (
    <>
      <rect width="10" height="20" fill="#d91023" />
      <rect x="10" width="10" height="20" fill="#fff" />
      <rect x="20" width="10" height="20" fill="#d91023" />
    </>
  ),
  cl: (
    <>
      <rect width="30" height="10" fill="#fff" />
      <rect y="10" width="30" height="10" fill="#d52b1e" />
      <rect width="10" height="10" fill="#0039a6" />
      <polygon points="5.00,2.20 5.65,4.11 7.66,4.13 6.05,5.34 6.65,7.27 5.00,6.10 3.35,7.27 3.95,5.34 2.34,4.13 4.35,4.11" fill="#fff" />
    </>
  ),
};

export function Bandeira({ pais, largura = 22, titulo }: { pais: string; largura?: number; titulo?: string }) {
  const d = DESENHOS[pais.toLowerCase()];
  if (!d) return null;
  return (
    <svg
      className="bandeira"
      width={largura}
      height={(largura * 2) / 3}
      viewBox="0 0 30 20"
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
    >
      {d}
      <rect width="30" height="20" fill="none" stroke="rgba(0,0,0,.12)" strokeWidth="0.6" />
    </svg>
  );
}
