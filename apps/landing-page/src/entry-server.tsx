import { renderToString } from "react-dom/server";
import { App } from "./App";
import { normalizeSiteUrl } from "./config/seo";

export const siteUrl = normalizeSiteUrl(import.meta.env.VITE_SITE_URL);

export function render(): string {
  return renderToString(<App />);
}
