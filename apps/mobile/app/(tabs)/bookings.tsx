import { View } from 'react-native';
import type { z } from 'zod';
import { useState, useCallback, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { bookingPage } from '@parkos/contracts';
import { Button, T, Page, useSession, useTask, useColors } from '../../src/ui';
import { money, request } from '../../src/lib/client';
import { schedule, status } from '../../src/lib/pass';
import { theme } from '../../src/theme';
export default function Bookings() {
  const [rows, set] = useState<z.infer<typeof bookingPage>['items']>(),
    [cursor, next] = useState<string | null>(null),
    { token } = useSession(),
    task = useTask(),
    t = useColors();
  const [now, tick] = useState(Date.now),
    generation = useRef(0);
  function load(before?: string) {
    void task.run(async () => {
      const current = ++generation.current;
      const page = await request(
        token,
        'bookings' + (before ? '?before=' + encodeURIComponent(before) : ''),
        bookingPage,
      );
      if (current !== generation.current) return;
      set((old) => (before ? [...(old ?? []), ...page.items] : page.items));
      next(page.nextBefore);
    });
  }
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => tick(Date.now()), 1000);
      return () => {
        clearInterval(timer);
        generation.current++;
      };
    }, [token]),
  );

  return (
    <Page>
      <T size={30}>Reservas</T>
      {rows?.length === 0 && (
        <>
          <T>Todavía no reservaste. Busca un lugar cerca.</T>
          <Button
            primary
            label="Buscar"
            on={() => router.navigate('/search')}
          />
        </>
      )}
      {['Próximas y en curso', 'Anteriores'].map((title, i) => {
        const group = rows?.filter(
          (d) =>
            Boolean(i) !==
            (['Solicitada', 'Confirmada', 'Estacionado'].includes(
              status(d, now),
            ) &&
              (!!d.checkedInAt || +d.to > now)),
        );
        return group?.length ? (
          <View key={title} style={{ gap: 8 }}>
            <T size={20}>{title}</T>
            {group.map((d) => {
              const state = status(d, now),
                name = d.title + (d.demo ? ' · DEMO' : ''),
                total = money(d.finalCents ?? d.quote.amountCents),
                payment =
                  d.paymentStatus && d.status === 'confirmed'
                    ? (d.paymentKind === 'overtime' ? 'Exceso' : 'Pago') +
                      ' · ' +
                      {
                        accepted: 'Aceptado',
                        submitted: 'Comprobante en revisión',
                        pending: 'Pendiente',
                        rejected: 'Rechazado',
                      }[d.paymentStatus]
                    : '';
              return (
                <Button
                  key={d.id}
                  label={[name, schedule(d), total, state, payment]
                    .filter(Boolean)
                    .join(', ')}
                  on={() =>
                    router.push({ pathname: '/pass', params: { id: d.id } })
                  }
                >
                  <T size={20}>{name}</T>
                  <T>{schedule(d)}</T>
                  <T size={20}>{total}</T>
                  <T
                    color={
                      state === 'Solicitada'
                        ? t.warning
                        : ['Cancelada', 'Rechazada', 'Vencida'].includes(state)
                          ? t.danger
                          : t.success
                    }
                  >
                    <T
                      color={
                        state === 'Solicitada'
                          ? theme.fixed.reserved
                          : state === 'Confirmada' ||
                              state === 'Finalizada' ||
                              state === 'Estacionado'
                            ? t.success
                            : t.danger
                      }
                    >
                      ●{' '}
                    </T>
                    {state}
                  </T>
                  {!!payment && (
                    <T
                      color={
                        d.paymentStatus === 'rejected'
                          ? t.danger
                          : t['text-muted']
                      }
                    >
                      {payment}
                    </T>
                  )}
                </Button>
              );
            })}
          </View>
        ) : null;
      })}
      {task.feedback}
      {cursor && (
        <Button
          disabled={task.busy}
          label="Cargar más"
          on={() => load(cursor)}
        />
      )}
      <Button disabled={task.busy} label="Actualizar" on={() => load()} />
    </Page>
  );
}
