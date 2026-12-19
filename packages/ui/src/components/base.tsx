import {
  useId,
  type ComponentPropsWithRef as Props,
  type ReactNode,
} from 'react';
const control =
  'min-h-11 rounded-md transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:not-aria-busy:opacity-50';
const buttons = {
  primary:
    'border border-border-strong bg-primary text-paper enabled:hover:bg-primary-hover',
  secondary:
    'border border-border-strong text-text enabled:hover:bg-surface-raised',
  ghost: 'text-accent-text enabled:hover:underline',
  danger:
    'border border-danger text-danger enabled:hover:bg-bg-deep enabled:hover:underline',
};
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  children,
  className = '',
  type = 'button',
  ...props
}: Props<'button'> & {
  variant?: keyof typeof buttons;
  size?: 'md' | 'lg';
  loading?: boolean;
}) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`${control} ${buttons[variant]} ${size === 'lg' ? 'min-h-13 px-6' : 'px-4 text-sm'} inline-flex items-center justify-center gap-2 font-semibold ${className}`}
    >
      {loading && (
        <>
          <span
            aria-hidden
            className="size-4 animate-spin rounded-full border-2 border-t-transparent"
          />
          <span className="sr-only">Cargando</span>
        </>
      )}
      {children}
    </button>
  );
}
export function Field({
  label,
  help,
  error,
  mono,
  id,
  className = '',
  ...props
}: Props<'input'> & {
  label: string;
  help?: string;
  error?: string;
  mono?: boolean;
}) {
  const generated = useId();
  const key = id ?? generated;
  return (
    <div className="grid gap-2 text-sm">
      <label className="font-semibold" htmlFor={key}>
        {label}
      </label>
      <input
        {...props}
        id={key}
        aria-invalid={!!error}
        aria-describedby={
          [
            props['aria-describedby'],
            help && key + '-help',
            error && key + '-error',
          ]
            .filter(Boolean)
            .join(' ') || undefined
        }
        className={`${control} min-w-0 w-full border bg-bg px-3 text-base text-text placeholder:text-muted ${error ? 'border-danger' : 'border-border-strong enabled:hover:border-text'} ${mono ? 'font-mono' : ''} ${className}`}
      />
      {help && (
        <span className="text-muted" id={key + '-help'}>
          {help}
        </span>
      )}
      {error && (
        <span className="text-danger" id={key + '-error'}>
          {error}
        </span>
      )}
    </div>
  );
}
const tones = {
  info: 'text-accent-text',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};
export function Badge({
  variant = 'neutral',
  className = '',
  ...props
}: Props<'span'> & { variant?: 'neutral' | keyof typeof tones }) {
  return (
    <span
      {...props}
      className={`inline-flex items-center gap-2 rounded-md border border-border bg-surface-raised px-2 py-1 font-mono text-xs ${variant === 'neutral' ? 'text-muted' : tones[variant]} ${className}`}
    />
  );
}
export function SimulatedBadge({
  label = 'SIMULADO',
  className = '',
  ...props
}: Props<'span'> & { label?: string }) {
  return (
    <span
      {...props}
      className={`inline-block rounded-sm bg-text px-2 py-1 font-mono text-xs font-bold tracking-wider text-bg ${className}`}
    >
      {label}
    </span>
  );
}
export function Card({ className = '', ...props }: Props<'div'>) {
  return (
    <div
      {...props}
      className={
        'rounded-xl border border-border bg-surface text-text shadow-sm ' +
        className
      }
    />
  );
}
export function CardHeader({ className = '', ...props }: Props<'div'>) {
  return (
    <div
      {...props}
      className={
        'border-b border-border px-5 py-4 font-display text-xl font-semibold ' +
        className
      }
    />
  );
}
export function CardBody({ className = '', ...props }: Props<'div'>) {
  return <div {...props} className={'p-5 ' + className} />;
}
const spaces = {
  free: ['libre', 'border-2 border-text text-text'],
  occupied: ['ocupada', 'bg-primary text-paper'],
  reserved: ['reservada', 'bg-reserved text-ink'],
  unknown: [
    'desconocida',
    'bg-[repeating-linear-gradient(45deg,var(--stripe-a)_0_6px,var(--stripe-b)_6px_12px)]',
  ],
  maintenance: [
    'en mantenimiento',
    'border-2 border-dashed border-border-strong text-muted',
  ],
} as const;
export function SpaceTile({
  status,
  code,
  className = '',
  ...props
}: Props<'div'> & { status: keyof typeof spaces; code: string }) {
  const [label, style] = spaces[status];
  return (
    <div
      {...props}
      role="img"
      aria-label={`Plaza ${code}: ${label}`}
      className={`grid min-h-28 place-items-center rounded-lg p-1 text-center ${style} ${className}`}
    >
      <span
        className={
          status === 'unknown' ? 'rounded-sm bg-ink p-1 text-paper' : ''
        }
      >
        <strong className="block font-mono text-xl">{code}</strong>
        <span className="text-xs">{label}</span>
      </span>
    </div>
  );
}
export function Alert({
  variant = 'info',
  className = '',
  ...props
}: Props<'div'> & { variant?: keyof typeof tones }) {
  return (
    <div
      {...props}
      role={variant === 'warning' || variant === 'danger' ? 'alert' : 'status'}
      className={`rounded-md border border-l-4 border-border border-l-current bg-surface-raised p-4 text-sm ${tones[variant]} ${className}`}
    />
  );
}
export function EmptyState({
  title,
  description,
  action,
  className = '',
  ...props
}: Props<'div'> & { title: string; description: string; action?: ReactNode }) {
  return (
    <div
      {...props}
      className={
        'grid justify-items-center gap-3 py-6 text-center ' + className
      }
    >
      <strong className="font-display text-xl">{title}</strong>
      <p className="text-sm text-muted">{description}</p>
      {action}
    </div>
  );
}
export function ConnectionBadge({
  status,
  queued = 0,
  ...props
}: Props<'span'> & { status: 'online' | 'offline'; queued?: number }) {
  const online = status === 'online';
  return (
    <Badge {...props} variant={online ? 'success' : 'warning'}>
      <span
        aria-hidden
        className="size-2 rounded-full bg-current motion-safe:animate-pulse"
      />
      {online ? 'En línea' : 'Sin conexión'}
      {queued > 0 && ` · ${queued} en cola`}
    </Badge>
  );
}
