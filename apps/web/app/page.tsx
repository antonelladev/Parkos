export default function Home() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-bg-deep">
      <svg
        aria-hidden="true"
        viewBox="0 0 800 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full text-border"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      >
        <g transform="rotate(-22 400 250)">
          {Array.from({ length: 15 }, (_, i) => (
            <path
              key={i}
              d={`M${i * 80 - 160} -200V100h80V-200 M${i * 80 - 160} 700V400h80V700`}
            />
          ))}
          <path d="M480 400h80v300h-80z" fill="var(--primary)" stroke="none" />
          <path d="M-100 250H180M620 250H900" strokeDasharray="24 16" />
        </g>
      </svg>
      <div className="relative text-center">
        <h1 className="font-display text-[clamp(4rem,13vw,9rem)] leading-none font-bold tracking-tight">
          Parkos
        </h1>
        <p className="mt-5 font-mono text-accent-text">En construcción</p>
      </div>
    </main>
  );
}
