import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("ROOT_ELEMENT_REQUIRED");
createRoot(root).render(<App />);
