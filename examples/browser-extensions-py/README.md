# Extensions in a profile (Python)

Start a session on a profile that has Chrome extensions, connect with `launch()`, and show the extensions are running.

You add extensions to a profile once, in the profile editor: open the Chrome Web Store inside it, install, save. Every session on that profile then starts with them. This example installs nothing; it uses the profile you point it at.

What to know:

- **Use the default context.** Chromium runs extensions only in its default browser context. `launch()` connects over CDP and gives you that context when the session has extensions. A context you make with `newContext()` has none.
- **`session.extensions`** lists the ids that loaded. The example then asks the browser for its targets and finds each extension's service worker, which shows it is running and not only listed. An MV3 worker can be idle, so "loaded, idle" is a normal answer for a quiet extension.
- **No managed proxy.** A session with extensions cannot use one: the create is refused with `400 ExtensionsRequireNoProxy` before anything starts or is billed. Pass `proxy: "off"`, or catch the error as the example does (`WANT_PROXY=1` triggers it) and retry without the proxy. Extensions run in stealth sessions only.
- **SDK version.** `launch()` support for extensions and `session.extensions` need an SDK release newer than `@solarisdk/browser` 0.5.6 / `solari-browser` 0.6.6. Older releases connect without the default context, so the extensions do not run, and the example stops with "the session has no extensions".
- Extensions are in preview and not on every environment yet: an API without them answers `ExtensionsNotEnabled` (501).

## Run

```bash
cd examples/browser-extensions-py
pip install -r requirements.txt
export SOLARI_API_KEY=slr_live_...   # https://console.getsolari.com
export PROFILE_ID=...                # a profile you added extensions to
python main.py
```

Source: [`main.py`](main.py)
