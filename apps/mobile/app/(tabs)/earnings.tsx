import { useState, useCallback } from 'react';
import { View, ScrollView, Alert } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { earnings } from '@parkos/contracts';
import type { z } from 'zod';
import { useMode } from '../../src/Mode';
import { request, money } from '../../src/lib/client';
import {
  Button,
  T,
  Page,
  useColors,
  useSession,
  useTask,
  row,
} from '../../src/ui';
export default function Earnings() {
  const { org } = useMode(),
    { token } = useSession(),
    task = useTask(),
    t = useColors(),
    [index, set] = useState(0),
    [data, save] = useState<z.infer<typeof earnings>>([]);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      save([]);
      if (org)
        void task.run(async () => {
          const today = new Date(),
            month = (n: number) =>
              new Date(today.getFullYear(), today.getMonth() + n, 1);
          const from =
            index === 2
              ? new Date(
                  today.getFullYear(),
                  today.getMonth(),
                  today.getDate() - 6,
                )
              : month(-index);
          const to = index === 1 ? month(0) : today;
          const results = await request(
            token,
            '/organizations/' +
              org +
              '/earnings?from=' +
              from.toISOString() +
              '&to=' +
              to.toISOString(),
            earnings,
          );
          if (live) save(results);
        });
      return () => {
        live = false;
      };
    }, [token, org, index]),
  );
  return (
    <Page>
      <T size={30}>Ganancias</T>
      <View style={{ ...row, flexWrap: 'wrap' }}>
        {['Este mes', 'Mes pasado', '7 días'].map((label, i) => (
          <Button
            key={label}
            label={label}
            primary={index === i}
            on={() => set(i)}
          />
        ))}
      </View>
      {task.feedback}
      {!task.busy && !data.some((r) => r.accepted.count) && (
        <T>Aún no hay pagos aceptados en este periodo.</T>
      )}
      {data.map((r) => {
        const cash = (value: string) =>
          money(value).replace(
            'Bs ',
            r.currency === 'BOB' ? 'Bs ' : r.currency + ' ',
          );
        const max = r.byDay.reduce(
          (n, d) => (BigInt(d.acceptedCents) > n ? BigInt(d.acceptedCents) : n),
          1n,
        );
        return (
          <View key={r.currency} style={{ gap: 12 }}>
            <T size={30}>{cash(r.accepted.amountCents)}</T>
            <T>{r.accepted.count} pagos aceptados</T>
            <Button
              label={'Por revisar ' + cash(r.submitted.amountCents)}
              on={() => router.navigate('/requests')}
            />
            <T>Por cobrar {cash(r.pending.amountCents)}</T>
            <T size={20}>Por día</T>
            <ScrollView
              horizontal
              contentContainerStyle={{ alignItems: 'flex-end', gap: 4 }}
            >
              {r.byDay.map((d) => (
                <Button
                  key={d.date}
                  label={d.date + ' ' + cash(d.acceptedCents)}
                  on={() => Alert.alert(d.date, cash(d.acceptedCents))}
                >
                  <View
                    style={{
                      backgroundColor: t.primary,
                      height:
                        Number((120n * BigInt(d.acceptedCents)) / max) + 1,
                    }}
                  />
                  <T>{d.date.slice(-2)}</T>
                </Button>
              ))}
            </ScrollView>
            {r.byDay.map((d) => (
              <T key={d.date}>
                {d.date} · {cash(d.acceptedCents)}
              </T>
            ))}
            <T size={20}>Por espacio</T>
            {r.byListing.map((l) => (
              <T key={l.listingId}>
                {l.title} · {cash(l.acceptedCents)}
              </T>
            ))}
            <T>
              DEMO · {cash(r.demo.accepted.amountCents)} · Por revisar{' '}
              {cash(r.demo.submitted.amountCents)} · Por cobrar{' '}
              {cash(r.demo.pending.amountCents)}
            </T>
          </View>
        );
      })}
      <T>
        Parkos no cobra comisión en esta etapa. Lo que ves es lo que aceptaste
        como recibido.
      </T>
    </Page>
  );
}
