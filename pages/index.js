import Head from "next/head";
import Link from "next/link";
import Nav from "@/components/Nav";

const TOOLS = [
  {
    href: "/json-converter",
    icon: "🗂️",
    title: "JSON Converter & Beautifier",
    desc: "Beautify, minify, and validate JSON. Interactive tree view, search, inline editing, annotations, and export to JSON/HTML.",
  },
  {
    href: "/image-editor",
    icon: "🖼️",
    title: "Image Editor",
    desc: "Full studio: layers, masks, adjustments, shapes, crop, AI inpainting (xAI Grok Imagine), and export presets.",
  },
];

export default function Home() {
  return (
    <>
      <Head>
        <title>quick-tools</title>
        <meta name="description" content="A small collection of quick browser tools." />
      </Head>
      <Nav />
      <div className="page">
        <h1>quick-tools</h1>
        <p className="sub">Small, fast, single-purpose tools that run in your browser.</p>
        <div className="card-grid">
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href} className="tool-card">
              <div className="ic">{t.icon}</div>
              <h2>{t.title}</h2>
              <p>{t.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
