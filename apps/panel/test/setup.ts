// The theme asks matchMedia whether the system is dark, and the sidebar listens to it for a narrow
// screen, whose width it reads from innerWidth. jsdom's own answers for a virtual screen of its
// choosing, so every query is answered no here: a light system.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

// jsdom has no ResizeObserver, which a chart asks for the size of its box: one that never reports.
if (typeof window !== 'undefined' && !window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
