// Probe: deliberately differs between server and client render.
export default function Mismatch() {
  return <p id="mm">{typeof window === "undefined" ? "server" : "client"}</p>;
}
