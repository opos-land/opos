// The theme asks matchMedia for the system's colour scheme, the shop whether the screen is wide.
// jsdom's own answers for a virtual screen of its choosing, so every query is answered no here: a
// light scheme on a narrow screen.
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
