import express from "express";
import { renderToString } from "react-dom/server";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Document } from "./Document.js";
import type { PageProps } from "./props.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const picoCss = require.resolve("@picocss/pico/css/pico.classless.min.css");

export const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; " +
  "base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

const app = express();
app.use((_req, res, next) => {
  res.setHeader("Content-Security-Policy", CSP);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});
app.use("/assets", express.static(path.join(here, "..", "dist", process.env.ASSETS ?? "public")));
app.get("/css/pico.classless.min.css", (_req, res) => res.sendFile(picoCss));
app.use(express.urlencoded({ extended: false }));

function send(res: express.Response, props: PageProps) {
  const html = "<!DOCTYPE html>" + renderToString(<Document {...props} />);
  res.type("html").send(html);
}

// A message with the characters the props escaping must survive.
const tricky = `</script><script>alert(1)</script> <!-- & "quotes"   é`;

app.get("/", (req, res) => {
  const probe = req.query.probe as PageProps["probe"];
  send(res, { title: "Home", message: tricky, submitted: null, probe });
});

app.post("/", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : "";
  send(res, { title: "Posted", message: tricky, submitted: name });
});

const port = Number(process.env.PORT ?? 39142);
app.listen(port, "127.0.0.1", () => console.log(`listening on ${port}`));
