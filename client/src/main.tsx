import { createRoot } from "react-dom/client";
import App from "./App";
import Diagnostics from "./features/Diagnostics";
import "./index.css";
import "./refined.css";
import { useEffect } from "react";
import { initializeLanguage, useLanguage } from "./i18n";
import LanguageSelector from "./features/LanguageSelector";

const root = document.getElementById("root");
if (!root) throw new Error("ROOT_ELEMENT_REQUIRED");
function Root() {
  useLanguage();
  useEffect(initializeLanguage, []);
  return new URLSearchParams(window.location.search).get("view") ===
    "diagnostics" ? (
    <main className="welcome">
      <LanguageSelector />
      <Diagnostics />
    </main>
  ) : (
    <App />
  );
}
createRoot(root).render(<Root />);
