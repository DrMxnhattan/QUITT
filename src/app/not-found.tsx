import Link from "next/link";

export default function NotFound() {
  return (
    <main className="welcome">
      <div className="stack">
        <h1>No encontramos esta página</h1>
        <p className="secondary">Puede que la cuenta se haya eliminado o que no tengas acceso.</p>
        <Link className="button" href="/">Ir al inicio</Link>
      </div>
    </main>
  );
}
