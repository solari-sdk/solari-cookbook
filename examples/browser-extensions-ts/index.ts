/**
 * Extensions in a profile — start a session on a profile that has Chrome
 * extensions, connect with launch(), and show they are running.
 *
 * You add extensions to a profile once, in the profile editor (open the Chrome
 * Web Store inside it, install, save). Every session on that profile then starts
 * with them. This script does not install anything: it takes the profile id
 * from PROFILE_ID and uses it.
 *
 *   PROFILE_ID=<profile with extensions> npx tsx index.ts
 *
 * Two things the SDK does for you, and one it refuses:
 *  - launch() sees that the session has extensions and connects over CDP to the
 *    browser's DEFAULT context, the only one Chromium runs extensions in. A
 *    context from browser.newContext() has none.
 *  - session.extensions lists the extension ids that loaded.
 *  - A managed proxy and extensions do not mix: the create is refused with
 *    400 ExtensionsRequireNoProxy. WANT_PROXY=1 shows how to handle that.
 */
import { Solari, SolariError } from "@solarisdk/browser"

const profileId = process.env.PROFILE_ID
if (!profileId) throw new Error("set PROFILE_ID to a profile that has extensions (install them in the profile editor)")

const solari = new Solari({
  apiKey: process.env.SOLARI_API_KEY!,
  baseUrl: process.env.SOLARI_BASE_URL, // undefined = production
})

// Extensions run in stealth sessions, and only without a managed proxy.
// proxy: "off" says "no proxy" outright; leaving it out also works here.
const options = { profileId, stealth: true, proxy: "off" as const }

let browser
try {
  // WANT_PROXY=1 asks for a managed proxy on purpose, to show the refusal.
  browser = await solari.launch(
    process.env.WANT_PROXY ? { ...options, proxy: { country: "us" } } : options,
  )
} catch (err) {
  if (err instanceof SolariError && err.code === "ExtensionsRequireNoProxy") {
    // Nothing was started or billed. Choose: keep the extensions and drop the
    // proxy (what we do here), or keep the proxy on a profile without extensions.
    console.log("this profile has extensions, so it cannot use a managed proxy; retrying without one")
    browser = await solari.launch(options)
  } else {
    throw err
  }
}

try {
  // `session.extensions` is typed in releases after 0.5.6; read it loosely so
  // this example also typechecks against the one you have installed.
  const ids = (browser.session as { extensions?: string[] }).extensions ?? []
  console.log(`session ${browser.id.slice(0, 12)}… loaded ${ids.length} extension(s): ${ids.join(", ") || "none"}`)
  if (ids.length === 0) throw new Error("the session has no extensions: is PROFILE_ID a profile you added extensions to?")

  // launch() hands you the default context. Use it as is.
  const context = browser.context
  if (!context) throw new Error("no default context on this session")
  const page = context.pages()[0] ?? (await context.newPage())
  await page.goto("https://example.com")

  // Proof the extensions are running, not just listed: ask the browser for its
  // targets and find each extension's service worker or background page.
  const cdp = await context.newCDPSession(page)
  const { targetInfos } = await cdp.send("Target.getTargets")
  for (const id of ids) {
    const live = targetInfos.filter((t) => t.url.startsWith(`chrome-extension://${id}/`))
    console.log(`  ${id}: ${live.length ? `running (${live.map((t) => t.type).join(", ")})` : "loaded, idle (no worker started yet)"}`)
  }
} finally {
  await browser.close()
  await solari.close()
}
