import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Image, View } from 'react-native';
import { router } from 'expo-router';
import * as store from 'expo-secure-store';
import * as c from '@parkos/contracts';
import type { z } from 'zod';
import { request, translate } from './lib/client';
import {
  Button,
  Field,
  Sheet,
  Skeleton,
  T,
  useColors,
  useSession,
  useTask,
} from './ui';

type Org = z.infer<typeof c.me>['organizations'][number];
type State = {
  owner: boolean;
  uid: string;
  org: string;
  orgs: Org[];
  count: number;
  badge: (n: number) => void;
  choose: (o: Org) => void;
  toggle: () => Promise<void>;
};
const ModeContext = createContext<State | null>(null);
export const useMode = () => useContext(ModeContext)!;
export function Mode({ children }: { children: ReactNode }) {
  const { token } = useSession(),
    [uid, user] = useState(''),
    [owner, set] = useState(false),
    [orgs, list] = useState<Org[]>([]),
    [org, select] = useState(''),
    [count, badge] = useState(0),
    task = useTask();
  useEffect(() => {
    if (!token) return;
    void task.run(async () => {
      const data = await request(token, '/me', c.me);
      const options = data.organizations.filter((o) =>
        ['admin', 'owner'].includes(o.role),
      );
      const mode = (await store.getItemAsync('owner.' + data.userId)) === '1';
      const last = await store.getItemAsync('org.' + data.userId);
      list(options);
      select(options.find((o) => o.id === last)?.id ?? options[0]?.id ?? '');
      set(mode);
      user(data.userId);
      if (!uid && mode) router.replace('/requests');
    });
  }, [token]);
  function choose(o: Org) {
    list((old) => [o, ...old.filter((v) => v.id !== o.id)]);
    select(o.id);
    badge(0);
    void store.setItemAsync('org.' + uid, o.id);
  }
  async function toggle() {
    await store.setItemAsync('owner.' + uid, owner ? '0' : '1');
    set(!owner);
    router.replace(owner ? '/search' : '/requests');
  }
  if (!uid)
    return <View style={{ padding: 36 }}>{task.feedback ?? <Skeleton />}</View>;
  return (
    <ModeContext.Provider
      value={{ owner, uid, org, orgs, count, badge, choose, toggle }}
    >
      {children}
    </ModeContext.Provider>
  );
}
export function ModeCard() {
  const m = useMode(),
    task = useTask(),
    t = useColors();
  return (
    <View
      style={{
        backgroundColor: t.surface,
        padding: 16,
        gap: 12,
        borderRadius: 16,
      }}
    >
      {m.owner && m.orgs.length > 1 && (
        <>
          <T>Publicas como</T>
          {m.orgs.map((o) => (
            <Button
              key={o.id}
              label={o.name}
              primary={o.id === m.org}
              on={() => m.choose(o)}
            />
          ))}
        </>
      )}
      <T>
        {m.owner
          ? 'Estás en modo dueño.'
          : '¿Tienes un garaje libre? Publícalo y gana con tus horas libres.'}
      </T>
      <Button
        label={m.owner ? 'Volver a modo conductor' : 'Soy dueño'}
        primary={!m.owner}
        on={() => task.run(m.toggle)}
      />
      {task.feedback}
    </View>
  );
}
export function ProfileButton() {
  const [open, set] = useState(false);
  return (
    <>
      <Button label="Tu nombre y placa" on={() => set(true)} />
      {open && <Profile close={() => set(false)} />}
    </>
  );
}
export function Profile({
  close,
  retry,
}: {
  close: () => void;
  retry?: () => void;
}) {
  const { token } = useSession(),
    task = useTask(),
    [name, set] = useState(''),
    [plate, vehicle] = useState(''),
    [phone, tel] = useState('');
  useEffect(() => {
    void task.run(async () => {
      const p = await request(token, 'profile', c.profile.nullable());
      if (p) {
        set(p.displayName);
        vehicle(p.vehiclePlate ?? '');
        tel(p.phone ?? '');
      }
    });
  }, [token]);
  return (
    <Sheet close={close}>
      <T size={20}>Tu nombre y placa</T>
      {retry && <T>{translate('profile_required')}</T>}
      <Field label="Nombre" value={name} set={set} />
      <Field label="Placa" value={plate} set={vehicle} />
      <Field label="Teléfono opcional" value={phone} set={tel} />
      <T>El dueño solo lo ve cuando confirma tu reserva</T>
      {task.feedback}
      <Button
        primary
        label="Guardar"
        disabled={task.busy}
        on={() =>
          task.run(async () => {
            const body = c.profile.safeParse({
              displayName: name,
              vehiclePlate: plate.trim().toUpperCase() || null,
              phone: phone.trim() || null,
            });
            if (!body.success)
              throw Error(
                'Revisa tu nombre (2 a 60 caracteres), placa (2 a 12 letras, números o guiones) y teléfono (7 a 15 dígitos).',
              );
            await request(token, 'profile', c.profile, body.data, 'PUT');
            close();
            retry?.();
          })
        }
      />
    </Sheet>
  );
}
export function Photo({ path }: { path: string }) {
  const { token } = useSession(),
    [uri, set] = useState(''),
    task = useTask();
  useEffect(() => {
    set('');
    void task.run(async () => {
      const p = await request(token, path, c.imageResponse);
      set('data:' + p.mime + ';base64,' + p.base64);
    });
  }, [path, token]);
  return uri ? (
    <Image
      accessibilityLabel="Foto del espacio"
      source={{ uri }}
      style={{ height: 180, width: 280, borderRadius: 12 }}
    />
  ) : (
    task.feedback
  );
}
