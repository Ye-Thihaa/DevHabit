import { createRoot } from "react-dom/client";
import { Poster } from "./Poster";
const root = document.getElementById("poster-root");
if (!root) throw new Error("Missing standalone poster root");
const variant =
  new URLSearchParams(window.location.search).get("variant") === "plain" ? "plain" : "background";
createRoot(root).render(<Poster variant={variant} />);
