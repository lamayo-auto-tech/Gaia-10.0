import { createRoot } from "react-dom/client";
import App from "./App";
import Diagnostics from "./features/Diagnostics";
import "./index.css";
import "./refined.css";

const root = document.getElementById("root");
if (!root) throw new Error("ROOT_ELEMENT_REQUIRED");
createRoot(root).render(
  new URLSearchParams(window.location.search).get("view") === "diagnostics" ? (
    <main className="welcome">
      <Diagnostics />
    </main>
  ) : (
    <App />
  )
);
