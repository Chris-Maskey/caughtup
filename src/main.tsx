import { ConvexProvider, ConvexReactClient } from "convex/react";
import { MotionConfig, preloadFeatures } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { App } from "./App";
import "./index.css";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);
// Motion fetches its layout code on first use, which would miss the first layout change. Fetch it up front.
void preloadFeatures();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      {/* Under reduced motion, Motion skips travel, scale and layout moves; opacity still fades. */}
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
      <Toaster />
    </ConvexProvider>
  </StrictMode>,
);
