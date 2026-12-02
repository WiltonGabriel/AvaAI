// LMS adapter registry: selects the first adapter matching the current page.
(function (root) {
  const adapters = [];

  function register(adapter) {
    if (!adapter || typeof adapter.matches !== 'function') {
      throw new Error('Adapter must implement matches(location, document).');
    }
    adapters.push(adapter);
  }

  function resolve(loc, doc) {
    return adapters.find((a) => {
      try {
        return a.matches(loc, doc);
      } catch {
        return false;
      }
    }) || null;
  }

  const api = { register, resolve, list: () => adapters.slice() };
  root.AvaAdapters = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
