export default function Home() {
  return (
    <main className="entry">
      <div className="panel">
        <h1 className="brand">Parkos</h1>
        <p>
          Gestiona las instalaciones de tu estacionamiento en un solo lugar.
        </p>
        <a className="cta" href="/login">
          Iniciar sesión
        </a>
        <a className="cta secondary" href="/registro">
          Crear cuenta
        </a>
      </div>
    </main>
  );
}
