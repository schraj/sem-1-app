export type PageProps = {
  title: string;
  message: string;
  submitted: string | null;
  // Spike-only probes that prove the checks can fail.
  probe?: "mismatch" | "inline-style" | "inline-script";
};

// JSON for a <script type="application/json"> block. Escaping every "<" as
// < means the text can never contain "</script" or "<!--", so the
// browser's script-data parser cannot leave the block early. JSON.parse
// turns < back into "<".
export function serializeProps(props: PageProps): string {
  return JSON.stringify(props).replace(/</g, "\\u003c");
}
