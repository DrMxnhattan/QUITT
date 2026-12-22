import type { ReactNode } from "react";

/** The page of whoever is not inside the application yet. */
export function Welcome({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <main className="welcome">
      <div className="stack">
        <div className="section">
          <p className="secondary">QUITT</p>
          <h1>{title}</h1>
          <p className="secondary">{text}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
