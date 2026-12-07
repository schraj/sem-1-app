import { hydrateRoot } from "react-dom/client";
import { Document } from "./Document.js";
import type { PageProps } from "./props.js";

const el = document.getElementById("props");
if (!el) throw new Error("props block missing");
const props = JSON.parse(el.textContent ?? "") as PageProps;

hydrateRoot(document, <Document {...props} />, {
  onRecoverableError(error) {
    console.error("recoverable:", error);
  },
});
