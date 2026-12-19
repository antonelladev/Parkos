'use client';
import { Button } from '@parkos/ui';
import { useState, useEffect, useRef } from 'react';
export function Drawer({ children }: { children: React.ReactNode }) {
  const [open, toggle] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function escape(event: KeyboardEvent) {
      const button = trigger.current;
      if (event.key === 'Escape' && button?.offsetWidth) {
        toggle(false);
        button.focus();
      }
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  return (
    <>
      <div className="flex items-center justify-between">
        <a className="brand" href="/app">
          Parkos
        </a>
        <div className="md:hidden">
          <Button
            ref={trigger}
            variant="secondary"
            aria-controls="navigation"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            Menú
          </Button>
        </div>
      </div>
      <div id="navigation" className={open ? 'block' : 'hidden md:block'}>
        {children}
      </div>
    </>
  );
}
