'use client';
import { useState, type ReactNode } from 'react';
import {
  Button,
  Alert,
  Badge,
  SimulatedBadge,
  Field,
  SpaceTile,
  ConnectionBadge,
  EmptyState,
  Card,
  CardBody,
  CardHeader,
} from '@parkos/ui';
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <h3>{title}</h3>
      </CardHeader>
      <CardBody className="grid gap-4">{children}</CardBody>
    </Card>
  );
}
export function Samples() {
  const [clicks, setClicks] = useState(0);
  const [example, setExample] = useState(false);
  const tones = ['info', 'success', 'warning', 'danger'] as const;
  const names = ['Información', 'Éxito', 'Advertencia', 'Error'];
  return (
    <div className="grid gap-5">
      <Group title="Plazas">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(
            ['free', 'occupied', 'reserved', 'unknown', 'maintenance'] as const
          ).map((status, i) => (
            <SpaceTile key={status} code={'A-0' + (i + 1)} status={status} />
          ))}
        </div>
      </Group>
      <Group title="Botones">
        <output className="font-mono text-sm text-muted">
          Pulsaciones de prueba · {clicks}
        </output>
        {(['primary', 'secondary', 'ghost', 'danger'] as const).map(
          (variant, i) => (
            <div key={variant} className="flex flex-wrap items-center gap-2">
              {(['md', 'lg'] as const).map((size) => (
                <Button
                  key={size}
                  variant={variant}
                  size={size}
                  onClick={() => setClicks((c) => c + 1)}
                >
                  {['Principal', 'Secundario', 'Discreto', 'Peligro'][i]} ·{' '}
                  {size === 'lg' ? 'Grande' : 'Mediano'}
                </Button>
              ))}
              <Button variant={variant} disabled>
                Inactivo
              </Button>
              <Button variant={variant} loading>
                Procesando
              </Button>
            </div>
          ),
        )}
      </Group>
      <Group title="Campos">
        <Field label="Nombre" help="Escribe un nombre de prueba." />
        <Field
          mono
          label="Placa"
          defaultValue="?"
          error="Formato de placa incorrecto."
        />
        <Field mono disabled label="Monto" placeholder="Sin monto" />
      </Group>
      <Group title="Etiquetas y conexión">
        <div className="flex flex-wrap gap-2">
          <Badge>Neutral</Badge>
          {tones.map((v, i) => (
            <Badge key={v} variant={v}>
              {names[i]}
            </Badge>
          ))}
          <SimulatedBadge />
        </div>
        <div className="flex flex-wrap gap-2">
          <ConnectionBadge status="online" />
          <ConnectionBadge status="offline" />
          <ConnectionBadge status="offline" queued={3} />
        </div>
      </Group>
      <Group title="Alertas">
        {tones.map((v, i) => (
          <Alert variant={v} key={v}>
            {names[i]} ·{' '}
            {
              [
                'Ejemplo de lectura',
                'Lectura completa',
                'Lectura pendiente',
                'Falló la lectura',
              ][i]
            }
          </Alert>
        ))}
      </Group>
      <Group title="Estados vacíos">
        <EmptyState
          title="Sin resultados"
          description="No hay coincidencias para esta búsqueda."
        />
        {example ? (
          <>
            <Badge>Ejemplo temporal</Badge>
            <Button onClick={() => setExample(false)}>Quitar ejemplo</Button>
          </>
        ) : (
          <EmptyState
            title="Sin ejemplos"
            description="Añade una muestra temporal."
            action={
              <Button onClick={() => setExample(true)}>Añadir ejemplo</Button>
            }
          />
        )}
      </Group>
    </div>
  );
}
