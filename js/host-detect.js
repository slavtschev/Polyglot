/*
    host-detect.js  -  must load before CSInterface.js.

    CSInterface.js calls window.__adobe_cep__.getHostEnvironment() at the
    top level, not inside the constructor, so merely loading it outside
    After Effects throws and every script after it never runs.

    So: decide here whether we are in the host, and if we are not, put a
    stub in place so CSInterface.js loads quietly and the panel can be
    opened in a browser to look at the design. The stub is never used for
    anything - Bridge checks PG_IN_HOST and goes to the sample instead.
*/

window.PG_IN_HOST = typeof window.__adobe_cep__ !== "undefined";

if (!window.PG_IN_HOST) {
  window.__adobe_cep__ = {
    getHostEnvironment: () => JSON.stringify({
      appName: "AEFT",
      appVersion: "0.0",
      appLocale: "en_GB",
      appUILocale: "en_GB",
      appId: "AEFT",
      isAppOnline: false,
      appSkinInfo: {
        panelBackgroundColor: { color: { red: 35, green: 35, blue: 34, alpha: 255 } }
      }
    }),
    getExtensions: () => "[]",
    evalScript: () => {},
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}
