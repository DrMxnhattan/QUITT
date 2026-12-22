import Link from "next/link";

export default function NotFound() {
  return (
    <main className="welcome">
      <div className="stack">
        <h1>No encontramos esta página</h1>
        <p className="secondary">Puede que el quitt se haya eliminado o que no tengas acceso.</p>
        <Link className="button" href="/">Ir a QUITT</Link>
      </div>
    </main>
  );
}
