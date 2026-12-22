import Link from "next/link";
import type { Notice } from "@/lib/notices";

export function Notices({ notices }: { notices: Notice[] }) {
  if (notices.length === 0) return null;
  return (
    <section className="section">
      <h2>Avisos</h2>
      <ul className="card list">
        {notices.map((notice) => (
          <li key={notice.key} className="notice"><p>{notice.text}</p><Link className="link" href={notice.href}>{notice.link}</Link></li>
        ))}
      </ul>
    </section>
  );
}
