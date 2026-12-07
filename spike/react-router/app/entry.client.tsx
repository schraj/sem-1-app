import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";

// Experiment (BUILD with VITE_PATCH_HISTORY=1): stop the router from calling
// history.replaceState on the current entry, which makes a reload of a POST
// result page re-send a GET instead of the POST.
if (import.meta.env.VITE_PATCH_HISTORY === "1") {
  history.replaceState = () => {};
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
    { onRecoverableError: (e) => console.error("recoverable", e) },
  );
});
