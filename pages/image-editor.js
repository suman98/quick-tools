import Head from "next/head";
import dynamic from "next/dynamic";

// The editor is fully client-side (canvas + window APIs) and mutates its own
// DOM imperatively, so render it only on the client to avoid hydration churn.
const ImageEditor = dynamic(() => import("@/components/image-editor/ImageEditor"), {
  ssr: false,
  loading: () => (
    <div style={{ padding: 40, color: "#8aa0c5" }}>Loading editor…</div>
  ),
});

export default function ImageEditorPage() {
  return (
    <>
      <Head>
        <title>Image Editor · quick-tools</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </Head>
      <ImageEditor />
    </>
  );
}
