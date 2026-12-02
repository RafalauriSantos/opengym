import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "openGym",
  description: "Personal gym & body weight tracker",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0c0e12",
};

// Copied from frontend/index.html: sets lang/dir before first paint, and the boot watchdog.
const headScript = "  // Set direction before first paint so an RTL profile never flashes as LTR.\n  // The app re-applies this on every language change (lib/i18n.js setLang).\n  // i18n-core RTL_LANGS is the runtime source of truth — keep this list in sync.\n  try {\n    var s = JSON.parse(localStorage.getItem('gym_state_v1') || '{}');\n    var browserLang = (navigator.language || '').slice(0, 2).toLowerCase();\n    var l = s.lang || (browserLang === 'ar' || browserLang === 'fa' ? browserLang : 'en');\n    document.documentElement.lang = l;\n    document.documentElement.dir = l === 'ar' || l === 'fa' ? 'rtl' : 'ltr';\n  } catch (e) {}\n  // Boot watchdog. A chunk this browser cannot parse (1.4.2's regex lookbehind on iOS 15.5 to\n  // 16.3) kills the module graph before any of the app runs, and the logo lifted forever. Here,\n  // outside the bundle and in plain old syntax, so it still runs then: a script that fails to\n  // load or parse, or no app after 10 s, puts the reason and a Reload button where the logo was.\n  // English only, as the packs are in the bundle that did not load. lib/boot.js removes #boot\n  // (message included) once the app draws, so a slow start that gets there still gets there.\n  (function () {\n    var shown = false, last = '';\n    function fail(title, detail) {\n      var b = document.getElementById('boot');\n      // Too early for the boot screen (a script in <head>): say it once the page is there.\n      if (!b && document.readyState === 'loading') return document.addEventListener('DOMContentLoaded', function () { fail(title, detail); });\n      if (shown || !b || b.getAttribute('data-leaving')) return;\n      shown = true;\n      b.className = 'fail';\n      b.removeAttribute('aria-hidden');\n      b.setAttribute('role', 'alert');\n      b.setAttribute('dir', 'ltr');\n      b.innerHTML = '';\n      var box = document.createElement('div'), h = document.createElement('p'), p = document.createElement('p');\n      h.className = 'h';\n      h.textContent = title;\n      p.textContent = 'Reloading often helps. If it keeps happening, please send us this:';\n      var c = document.createElement('code');\n      c.textContent = (detail || 'No error, it just never finished loading.') + ' (' + navigator.userAgent + ')';\n      var r = document.createElement('button');\n      r.type = 'button';\n      r.textContent = 'Reload';\n      r.onclick = function () { location.reload(); };\n      box.appendChild(h); box.appendChild(p); box.appendChild(c); box.appendChild(r);\n      b.appendChild(box);\n    }\n    window.addEventListener('error', function (e) {\n      var t = e && e.target;\n      if (t && t.tagName === 'SCRIPT') return fail('openGym could not start on this browser.', 'Could not load ' + (t.src || 'a script'));\n      if (!e || !e.message) return;\n      last = e.message + (e.filename ? ' at ' + e.filename.split('/').pop() + ':' + e.lineno : '');\n      if (/SyntaxError|Unexpected|Invalid regular expression/i.test(e.message)) fail('openGym could not start on this browser.', last);\n    }, true);\n    window.addEventListener('unhandledrejection', function (e) {\n      var r = e && e.reason;\n      if (r) last = String((r && r.message) || r);\n    });\n    setTimeout(function () {\n      fail(last ? 'openGym could not start on this browser.' : 'openGym is taking too long to start.', last);\n    }, 10000);\n  })();\n";

// Copied from frontend/index.html: the boot screen. frontend/src/lib/boot.js removes #boot.
const bootScreen = "<!-- The boot screen: painted with the HTML, before any script runs, so the gap between the\n     native splash and the first real screen is the logo loading its plates instead of a black\n     page. Same dark and lime as the native splash. lib/boot.js takes it away the moment the\n     app can draw, so it never adds a wait. -->\n<style>\n  #boot{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#0c0e12;transition:opacity .22s ease-out}\n  #boot.out{opacity:0;pointer-events:none}\n  #boot svg{width:112px;height:auto;overflow:visible}\n  #boot rect,#boot ellipse{transform-box:fill-box;transform-origin:center}\n  #boot .bar{animation:boot-bar .32s cubic-bezier(.3,.7,.4,1) both}\n  #boot .pl{animation:boot-plate .28s cubic-bezier(.3,.7,.4,1.3) both}\n  #boot .pr{animation:boot-plate-r .28s cubic-bezier(.3,.7,.4,1.3) both}\n  #boot .in{animation-delay:.22s}\n  #boot .outer{animation-delay:.36s}\n  #boot .db{animation:boot-rep 1.25s ease-in-out .75s infinite}\n  #boot ellipse{fill:#a3e635;opacity:.12;animation:boot-shadow 1.25s ease-in-out .75s infinite}\n  @keyframes boot-bar{from{transform:scaleX(0)}}\n  @keyframes boot-plate{from{transform:translateX(-40px);opacity:0}}\n  @keyframes boot-plate-r{from{transform:translateX(40px);opacity:0}}\n  @keyframes boot-rep{50%{transform:translateY(-26px)}}\n  @keyframes boot-shadow{50%{transform:scaleX(.72);opacity:.05}}\n  #boot.fail{place-items:center;padding:24px}\n  #boot.fail div{max-width:340px;font:15px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;color:#e6e8ec;text-align:center}\n  #boot.fail .h{font-size:19px;font-weight:600;margin:0 0 8px}\n  #boot.fail code{display:block;margin:14px 0 18px;padding:10px;border-radius:10px;background:#1a1d24;color:#a9b0bc;font-size:12px;text-align:left;word-break:break-word;-webkit-user-select:text;user-select:text}\n  #boot.fail button{font:inherit;font-weight:600;color:#0c0e12;background:#a3e635;border:0;border-radius:12px;min-height:44px;padding:0 28px}\n  @media (prefers-reduced-motion:reduce){\n    #boot .bar,#boot .pl,#boot .pr,#boot ellipse{animation:none}\n    #boot .db{animation:boot-breathe 1.6s ease-in-out infinite}\n    @keyframes boot-breathe{50%{opacity:.55}}\n  }\n</style>\n<div id=\"boot\" aria-hidden=\"true\">\n  <svg viewBox=\"80 140 352 250\">\n    <ellipse cx=\"256\" cy=\"372\" rx=\"150\" ry=\"9\"/>\n    <g class=\"db\" fill=\"#a3e635\">\n      <rect class=\"bar\" x=\"80\" y=\"242\" width=\"352\" height=\"28\"/>\n      <rect class=\"pl in\" x=\"131\" y=\"169\" width=\"47\" height=\"174\"/>\n      <rect class=\"pr in\" x=\"334\" y=\"169\" width=\"47\" height=\"174\"/>\n      <rect class=\"pl outer\" x=\"80\" y=\"199\" width=\"36\" height=\"114\"/>\n      <rect class=\"pr outer\" x=\"396\" y=\"199\" width=\"36\" height=\"114\"/>\n    </g>\n  </svg>\n</div>";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The inline script rewrites lang/dir before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: headScript }} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="openGym" />
        <link rel="manifest" href="/manifest.json" crossOrigin="use-credentials" />
        <link rel="apple-touch-icon" href="/icon-180.png" />
        <link rel="icon" type="image/png" href="/icon-180.png" />
      </head>
      <body>
        <div dangerouslySetInnerHTML={{ __html: bootScreen }} />
        {children}
      </body>
    </html>
  );
}
