import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./app.css";

// Shared links (?s=…) open in the bench until the app reads them (M8 chunk 3).
if (new URLSearchParams(location.search).has("s")) {
  location.replace(`${import.meta.env.BASE_URL}v2/bench.html${location.search}`);
} else {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
