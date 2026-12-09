function state<T>(initialValue: T): T {
  return initialValue;
}

Object.defineProperty(globalThis, '$state', {
  value: state,
  writable: true,
});
