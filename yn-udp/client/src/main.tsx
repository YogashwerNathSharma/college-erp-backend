import React from "react";
import ReactDOM from "react-dom/client";
import axios from "axios";
import App from "./App";
import "./index.css";

// ─── Auth bootstrap ─────────────────────────────────────────────────────────
// yn-udp's server requires every request to carry a valid JWT (same
// JWT_SECRET as the main ERP backend — see server/.env). This client has no
// login screen of its own: the main ERP mints a short-lived token and opens
// this app with it as a query param (?token=...). We grab it once here,
// remember it for the rest of the session, and attach it to every axios
// request this app makes from then on.
const SESSION_KEY = "yn_udp_auth_token";

function bootstrapAuth() {
  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get("token");

  if (urlToken) {
    sessionStorage.setItem(SESSION_KEY, urlToken);
    // Remove the token from the visible URL (don't leave it in history/bookmarks).
    params.delete("token");
    const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : "") + window.location.hash;
    window.history.replaceState({}, "", cleanUrl);
  }

  const token = urlToken || sessionStorage.getItem(SESSION_KEY);
  if (token) {
    axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  }
}

bootstrapAuth();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
