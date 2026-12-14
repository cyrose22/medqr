import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

import { supabase } from "./lib/supabase";
import { testSupabaseConnection } from "./lib/testConnection";

// Temporary: expose the existing Supabase client for browser testing.
window.supabase = supabase;

testSupabaseConnection();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
