"""Extensions in a profile: start a session on a profile that has Chrome
extensions, connect with launch(), and show they are running.

You add extensions to a profile once, in the profile editor (open the Chrome Web
Store inside it, install, save). Every session on that profile then starts with
them. This script installs nothing: it uses the profile named by PROFILE_ID.

    PROFILE_ID=<profile with extensions> python main.py

What the SDK does for you, and what it refuses:
  * launch() sees that the session has extensions and connects over CDP to the
    browser's DEFAULT context, the only one Chromium runs extensions in. A
    context from browser.new_context() has none.
  * session.extensions lists the extension ids that loaded.
  * A managed proxy and extensions do not mix: the create is refused with
    400 ExtensionsRequireNoProxy. WANT_PROXY=1 shows how to handle that.
"""

import asyncio
import os

from solari_browser import Solari, SolariError


async def main() -> None:
    profile_id = os.environ.get("PROFILE_ID")
    if not profile_id:
        raise SystemExit("set PROFILE_ID to a profile that has extensions (install them in the profile editor)")

    solari = Solari(
        api_key=os.environ["SOLARI_API_KEY"],
        base_url=os.environ.get("SOLARI_BASE_URL"),  # None = production
    )

    # Extensions run in stealth sessions, and only without a managed proxy.
    options = {"profile_id": profile_id, "stealth": True, "proxy": "off"}
    if os.environ.get("WANT_PROXY"):
        # Ask for a managed proxy on purpose, to show the refusal.
        options = {**options, "proxy": {"country": "us"}}

    try:
        browser = await solari.launch(**options)
    except SolariError as err:
        if err.code != "ExtensionsRequireNoProxy":
            raise
        # Nothing was started or billed. Choose: keep the extensions and drop the
        # proxy (what we do here), or keep the proxy on a profile without extensions.
        print("this profile has extensions, so it cannot use a managed proxy; retrying without one")
        browser = await solari.launch(profile_id=profile_id, stealth=True, proxy="off")

    try:
        # Read loosely: older SDK releases have no `extensions` attribute.
        ids = getattr(browser.session, "extensions", None) or []
        print(f"session {browser.id[:12]}… loaded {len(ids)} extension(s): {', '.join(ids) or 'none'}")
        if not ids:
            raise SystemExit("the session has no extensions: is PROFILE_ID a profile you added extensions to?")

        # launch() hands you the default context. Use it as is.
        context = browser.context
        page = context.pages[0] if context.pages else await context.new_page()
        await page.goto("https://example.com")

        # Proof the extensions are running, not just listed: ask the browser for
        # its targets and find each extension's service worker or background page.
        cdp = await context.new_cdp_session(page)
        targets = (await cdp.send("Target.getTargets"))["targetInfos"]
        for ext_id in ids:
            live = [t["type"] for t in targets if t["url"].startswith(f"chrome-extension://{ext_id}/")]
            print(f"  {ext_id}: " + (f"running ({', '.join(live)})" if live else "loaded, idle (no worker started yet)"))
    finally:
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
