import Head from "next/head";
import Nav from "@/components/Nav";
import JsonConverter from "@/components/JsonConverter";

export default function JsonConverterPage() {
  return (
    <>
      <Head>
        <title>JSON Converter & Beautifier · quick-tools</title>
      </Head>
      <Nav />
      <JsonConverter />
    </>
  );
}
