import Link from "next/link";
import { useRouter } from "next/router";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/json-converter", label: "JSON Beautifier" },
  { href: "/image-editor", label: "Image Editor" },
];

export default function Nav() {
  const { pathname } = useRouter();
  return (
    <nav className="nav">
      <div className="logo">⚡</div>
      <span className="brand">quick-tools</span>
      <div className="links">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={pathname === l.href ? "active" : ""}>
            {l.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
