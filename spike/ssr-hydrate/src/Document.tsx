import { useEffect } from "react";
import { serializeProps, type PageProps } from "./props.js";

export function Document(props: PageProps) {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${props.title} - Seminars`}</title>
        <link rel="stylesheet" href="/css/pico.classless.min.css" />
        <script type="module" src="/assets/client.js" />
      </head>
      <body>
        <header>
          <nav>
            <ul><li><strong>Seminars</strong></li></ul>
          </nav>
        </header>
        <main>
          <h1>{props.title}</h1>
          <p id="message">{props.message}</p>
          {props.submitted !== null && (
            <p id="submitted">You submitted: {props.submitted}</p>
          )}
          {props.probe === "mismatch" && (
            <span id="probe">{typeof window === "undefined" ? "server" : "client"}</span>
          )}
          {props.probe === "inline-style" && <span id="probe" style={{ color: "red" }}>red</span>}
          {props.probe === "inline-script" && (
            <script dangerouslySetInnerHTML={{ __html: "window.inlineRan = true" }} />
          )}
          <form method="post" action="/">
            <label>
              Name
              <input name="name" defaultValue="" />
            </label>
            <button type="submit">Send</button>
          </form>
        </main>
        <footer>
          <small>Spike footer</small>
        </footer>
        <script
          type="application/json"
          id="props"
          dangerouslySetInnerHTML={{ __html: serializeProps(props) }}
        />
      </body>
    </html>
  );
}
