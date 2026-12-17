import { createRoot } from "react-dom/client";
import { setBaseUrl } from "@workspace/api-client-react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import App from "./App";
import "./index.css";

declare global {
  interface Window {
    __INNDOS_CONFIG__?: {
      apiBaseUrl?: string;
    };
  }
}

const apiBaseUrl = window.__INNDOS_CONFIG__?.apiBaseUrl?.trim();
if (apiBaseUrl) {
  setBaseUrl(apiBaseUrl);
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string;

createRoot(document.getElementById("root")!).render(
  <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID || "placeholder"}>
    <App />
  </GoogleOAuthProvider>
);
