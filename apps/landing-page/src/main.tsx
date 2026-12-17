// Xeho247 landing page entry point.
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import "./styles/pricing.css";
import "./styles/booking.css";
import "./styles/contact.css";
import "./styles/footer.css";
import "./styles/seo-sections.css";

const rootElement = document.getElementById("root")!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

if (rootElement.firstElementChild !== null) {
  hydrateRoot(rootElement, app);
} else {
  createRoot(rootElement).render(app);
}
