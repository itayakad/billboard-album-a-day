import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { startAutoUpdate } from "./lib/autoUpdate";
import { markStandalone, trackAppHeight } from "./lib/viewport";

startAutoUpdate();

markStandalone();
trackAppHeight();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
