import "@testing-library/jest-dom";

// Pure-logic suites opt into `@vitest-environment node` (booting jsdom costs
// ~10 min on this checkout), so there is no window to patch there.
if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}
