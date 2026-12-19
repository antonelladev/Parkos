import { format } from 'prettier';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import axe from 'axe-core';
import { css } from './generate.mjs';
import {
  Button,
  Field,
  Card,
  CardHeader,
  CardBody,
  Badge,
  Alert,
  SimulatedBadge,
  ConnectionBadge,
  SpaceTile,
  EmptyState,
} from './src';
test('CSS generado a partir de los tokens', async () => {
  expect(readFileSync('src/theme.css', 'utf8')).toBe(
    await format(css, { parser: 'css', singleQuote: true }),
  );
});
test('semántica y accesibilidad de los estados', async () => {
  const variants = ['info', 'success', 'warning', 'danger'] as const;
  let count = 0;
  const { container } = render(
    <main>
      <Card>
        <CardHeader>Catálogo</CardHeader>
        <CardBody>
          {(['primary', 'secondary', 'ghost', 'danger'] as const).flatMap(
            (variant) =>
              (['md', 'lg'] as const).map((size) => (
                <div key={variant + size}>
                  <Button variant={variant} size={size} onClick={() => count++}>
                    Probar
                  </Button>
                  <Button variant={variant} size={size} disabled>
                    Inactivo
                  </Button>
                  <Button variant={variant} size={size} loading>
                    Enviar
                  </Button>
                </div>
              )),
          )}
          <Field label="Nombre" />
          <Field label="Monto" mono disabled />
          <Field label="Placa" mono help="Ayuda" error="Error" />
          <Badge>Neutral</Badge>
          <SimulatedBadge />
          <SimulatedBadge label="DATOS SIMULADOS" />
          {variants.map((v) => (
            <div key={v}>
              <Alert variant={v}>Aviso</Alert>
              <Badge variant={v}>Etiqueta</Badge>
            </div>
          ))}
          <ConnectionBadge status="online" />
          <ConnectionBadge status="offline" />
          <ConnectionBadge status="offline" queued={3} />
          <EmptyState title="Vacío" description="Sin registros" />
          <EmptyState
            title="Vacío"
            description="Sin registros"
            action={<Button>Crear</Button>}
          />
          {(
            ['free', 'occupied', 'reserved', 'unknown', 'maintenance'] as const
          ).map((status) => (
            <SpaceTile key={status} code="A-05" status={status} />
          ))}
        </CardBody>
      </Card>
    </main>,
  );
  fireEvent.click(screen.getAllByText('Probar')[0]);
  expect(count).toBe(1);
  const busy = screen.getAllByRole('button', { name: /Cargando/ });
  expect(busy).toHaveLength(8);
  for (const button of busy) {
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
  }
  expect(
    screen
      .getByRole('textbox', { name: 'Placa', description: 'Ayuda Error' })
      .getAttribute('aria-invalid'),
  ).toBe('true');
  expect(screen.getAllByRole('alert')).toHaveLength(2);
  expect(screen.getAllByRole('status')).toHaveLength(2);
  screen.getByText('Sin conexión · 3 en cola');
  for (const label of [
    'libre',
    'ocupada',
    'reservada',
    'desconocida',
    'en mantenimiento',
  ])
    screen.getByRole('img', { name: 'Plaza A-05: ' + label });
  expect(
    (
      await axe.run(container, {
        rules: { 'color-contrast': { enabled: false } },
      })
    ).violations,
  ).toEqual([]);
});
