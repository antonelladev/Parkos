'use client';
import { Button } from '@parkos/ui';
export default function Failure() {
  return (
    <main className="entry">
      <div>
        <h1>No pudimos completar la solicitud</h1>
        <Button onClick={() => location.reload()}>Reintentar</Button>
      </div>
    </main>
  );
}
