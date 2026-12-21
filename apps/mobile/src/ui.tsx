import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import {
  Text,
  Pressable,
  TextInput,
  View,
  useColorScheme,
  ScrollView,
  Modal,
  AccessibilityInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from './theme';
export const Session = createContext({ token: '', email: '' });
export const useSession = () => useContext(Session);
export const useColors = () =>
  theme[useColorScheme() === 'dark' ? 'dark' : 'light'];
export const row = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
} as const;
export function T({
  children,
  size = 16,
  color,
  mono = false,
}: {
  children: ReactNode;
  size?: number;
  color?: string;
  mono?: boolean;
}) {
  const t = useColors();
  return (
    <Text
      style={{
        fontSize: size,
        color: color ?? t.text,
        fontFamily: mono ? 'Mono' : size >= 20 ? 'Space' : 'Inter',
        flexShrink: 1,
      }}
    >
      {children}
    </Text>
  );
}
export function Button({
  label,
  on,
  primary = false,
  success = false,
  disabled = false,
  children,
}: {
  label: string;
  on: () => void;
  primary?: boolean;
  success?: boolean;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const t = useColors();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={on}
      style={({ pressed }) => ({
        padding: 12,
        minHeight: primary ? 52 : 44,
        minWidth: 44,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: children ? 'stretch' : 'center',
        backgroundColor: disabled
          ? t['bg-deep']
          : success
            ? t.success
            : primary
              ? pressed
                ? t['primary-hover']
                : t.primary
              : pressed
                ? t.bg
                : t.surface,
        borderWidth: 1,
        borderColor: primary && !disabled ? t.primary : t.border,
      })}
    >
      {children ?? (
        <T
          color={
            disabled
              ? t['text-muted']
              : success
                ? t.bg
                : primary
                  ? theme.fixed.paper
                  : t['accent-text']
          }
        >
          {label}
        </T>
      )}
    </Pressable>
  );
}
export function Field({
  label,
  value,
  set,
  secret = false,
  email = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  secret?: boolean;
  email?: boolean;
}) {
  const t = useColors();
  return (
    <View>
      <T>{label}</T>
      <TextInput
        accessibilityRole="text"
        accessibilityLabel={label}
        autoCapitalize="none"
        {...(email && {
          keyboardType: 'email-address' as const,
          autoComplete: 'email' as const,
          autoCorrect: false,
        })}
        secureTextEntry={secret}
        value={value}
        onChangeText={set}
        style={{
          fontFamily: 'Inter',
          fontSize: 16,
          color: t.text,
          minHeight: 48,
          borderRadius: 8,
          borderColor: t['border-strong'],
          borderWidth: 1,
          padding: 12,
        }}
      />
    </View>
  );
}
export function Page({
  children,
  footer,
  refresh,
  fixed = false,
}: {
  children: ReactNode;
  footer?: ReactNode;
  refresh?: React.ReactElement<import('react-native').RefreshControlProps>;
  /** Sin desplazamiento, para que un mapa reciba todos los gestos. */
  fixed?: boolean;
}) {
  const t = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      {fixed ? (
        <View style={{ flex: 1, padding: 16, gap: 16 }}>{children}</View>
      ) : (
        <ScrollView
          refreshControl={refresh}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 16 }}
        >
          {children}
        </ScrollView>
      )}
      {footer && (
        <View
          style={{
            ...row,
            justifyContent: 'space-between',
            backgroundColor: t.surface,
            padding: 16,
          }}
        >
          {footer}
        </View>
      )}
    </SafeAreaView>
  );
}
export function useMotion() {
  const [motion, set] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => set(!v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) =>
      set(!v),
    );
    return () => sub.remove();
  }, []);
  return motion;
}
export function Sheet({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const t = useColors(),
    motion = useMotion();
  return (
    <Modal
      transparent
      animationType={motion ? 'slide' : 'none'}
      onRequestClose={close}
    >
      <SafeAreaView
        style={{
          flex: 1,
          justifyContent: 'flex-end',
          backgroundColor: '#00000066',
        }}
      >
        <View
          style={{
            maxHeight: '95%',
            backgroundColor: t.surface,
            borderRadius: 16,
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, gap: 12 }}
          >
            {children}
            <Button label="Cerrar" on={close} />
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
export function Skeleton() {
  const t = useColors();
  return (
    <View
      accessible
      accessibilityLabel="Cargando"
      style={{
        padding: 16,
        gap: 12,
        backgroundColor: t.surface,
        borderRadius: 16,
      }}
    >
      {[80, 48, 100].map((w) => (
        <View
          key={w}
          style={{
            height: w === 100 ? 52 : 20,
            width: `${w}%`,
            borderRadius: 8,
            backgroundColor: t.border,
          }}
        />
      ))}
    </View>
  );
}
export function Problem({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  const t = useColors();
  return (
    <View accessibilityLiveRegion="polite">
      <T color={t.danger}>{message}</T>
      <Button label="Reintentar" on={retry} />
    </View>
  );
}
export function useTask() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [retry, save] = useState<() => void>(() => () => {});
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ocurrió un error.');
      save(() => () => run(fn));
    } finally {
      setBusy(false);
    }
  }
  return {
    run,
    clear: () => setError(''),
    busy,
    error,
    feedback: busy ? (
      <Skeleton />
    ) : error ? (
      <Problem message={error} retry={retry} />
    ) : null,
  };
}
