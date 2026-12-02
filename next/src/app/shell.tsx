"use client";

import { useEffect } from "react";

// Loads the Vite app as it is. frontend/src/main.jsx mounts <App/> into #root on import,
// so it runs once, in the browser only (an effect never runs on the server).
export default function Shell() {
  useEffect(() => {
    import("../../../frontend/src/main.jsx");
  }, []);
  return null;
}
