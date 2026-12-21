import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Parkos · Encuentra y administra estacionamientos' },
  description:
    'Encuentra dónde estacionar, alquila tu garaje o administra tu parqueo con Parkos.',
};
const apk =
  'https://github.com/antonelladev/parkos/releases/download/apk/parkos.apk';
const states = {
  l: 'Libre',
  o: 'Ocupada',
  r: 'Reservada',
  u: 'Sin datos',
} as const;
const rows = [
  ['A', 'oolooruo'],
  ['B', 'llloollo'],
] as const;
const uses = [
  [
    'Conductores',
    'Encuentra lugar antes de llegar',
    'Mira en el mapa los espacios cercanos, compara precios y reserva desde el celular.',
  ],
  [
    'Dueños de garaje',
    'Tu garaje vacío puede generar',
    'Publica tu espacio con fotos, horario y precio. Tú aceptas cada reserva y cobras directo con tu QR.',
  ],
  [
    'Parqueos',
    'Tus plazas libres, a la vista',
    'Registra entradas, salidas y caja. Los conductores ven cuántas plazas te quedan en ese momento.',
  ],
] as const;
const steps = [
  ['Busca', 'Elige zona, horario y tipo de vehículo.'],
  ['Reserva', 'El dueño confirma y recibes la dirección exacta.'],
  ['Estaciona', 'Pagas con el QR del dueño y marcas tu entrada y salida.'],
] as const;

export default function Home() {
  return (
    <div className="landing">
      <header>
        <a className="brand" href="/">
          Parkos
        </a>
        <nav aria-label="Principal">
          <a className="link" href="#app">
            La app
          </a>
          <a className="link" href="/login">
            Iniciar sesión
          </a>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div>
            <h1>Cada plaza, a la vista.</h1>
            <p>
              Encuentra dónde estacionar, alquila tu garaje o administra tu
              parqueo. Todo en un solo lugar.
            </p>
            <div className="actions">
              <a className="cta" href="/registro">
                Crear cuenta
              </a>
              <a className="cta secondary" href="#app">
                Descargar la app
              </a>
            </div>
          </div>
          <figure>
            <figcaption>
              Así se ve tu parqueo <small>Ejemplo</small>
            </figcaption>
            <div
              className="plan"
              role="img"
              aria-label="Plano de ejemplo con 16 plazas: 7 libres, 7 ocupadas, 1 reservada y 1 sin datos"
            >
              {rows.map(([row, spots]) => (
                <div key={row}>
                  {[...spots].map((s, i) => (
                    <span key={i} className={'spot ' + s}>
                      <b>{row + (i + 1)}</b>
                    </span>
                  ))}
                </div>
              ))}
            </div>
            <ul>
              {Object.entries(states).map(([key, label]) => (
                <li key={key}>
                  <i className={'spot ' + key} />
                  {label}
                </li>
              ))}
            </ul>
          </figure>
        </section>
        <section className="uses">
          <h2>Para quien busca y para quien ofrece</h2>
          <div>
            {uses.map(([who, title, text]) => (
              <article key={who}>
                <p>{who}</p>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="steps">
          <h2>Estacionar en tres pasos</h2>
          <ol>
            {steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="get" id="app">
          <div>
            <h2>Lleva Parkos en tu Android</h2>
            <p>
              Descarga el archivo, ábrelo y acepta instalarlo. Es una versión de
              prueba que todavía no está en Google Play.
            </p>
          </div>
          <a className="cta" href={apk}>
            Descargar para Android
          </a>
        </section>
      </main>
      <footer>
        <p>Parkos, hecho en Bolivia por Antonella Dev.</p>
        <p>Versión de demostración.</p>
      </footer>
    </div>
  );
}
