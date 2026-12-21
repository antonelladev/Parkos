'use client';
import { useRef, useState } from 'react';

/** Fondo decorativo en bucle. Con movimiento reducido el CSS deja solo la imagen fija. */
export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  return (
    <>
      <video
        ref={video}
        src="/hero.mp4"
        poster="/hero.webp"
        autoPlay
        muted
        loop
        playsInline
        aria-hidden="true"
        tabIndex={-1}
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
      />
      <button
        type="button"
        className="motion"
        aria-label={paused ? 'Reproducir video' : 'Pausar video'}
        onClick={() =>
          paused ? void video.current?.play() : video.current?.pause()
        }
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            fill="currentColor"
            d={paused ? 'M8 5v14l11-7Z' : 'M7 5h4v14H7Zm6 0h4v14h-4Z'}
          />
        </svg>
      </button>
    </>
  );
}
