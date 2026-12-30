import { useContext } from "react";
import { DemoAuthContext } from "../context/DemoAuthContext.js";

export function useDemoAuth() {
  const context = useContext(DemoAuthContext);
  if (!context) {
    throw new Error("useDemoAuth must be used within a DemoAuthProvider");
  }
  return context;
}

export function useOptionalDemoAuth() {
  return useContext(DemoAuthContext);
}
