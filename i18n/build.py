#!/usr/bin/env python3
"""Build the localized landing pages from the English index.html.

index.html is the only template: edit English there, then run `python3 i18n/build.py`.
It fills the <!--i18n:...--> blocks (hreflang links, language switcher, footer languages
line) in index.html and writes <dir>/index.html for every other language, swapping each
English string from en.txt for its translation in <lang>.txt.
"""
import hashlib, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://viperfoundation.io/"
# (strings file, folder, html lang / hreflang). Order = order in the switcher.
LANGS = [("en", "", "en"), ("ru", "ru", "ru"), ("pt-br", "pt-br", "pt-BR"), ("es", "es", "es-MX"), ("uk", "uk", "uk")]
APP_LANGS = "English, Русский"  # Viper/Localizable.xcstrings: source en, only ru localized
# FLAG: set True once the build with es/uk/pt-BR UI (branch l10n-es-uk-pt) is live on the App Store,
# then rebuild. Until then the footer keeps the two shipped app languages.
APP_L10N_SHIPPED = False
if APP_L10N_SHIPPED:
    APP_LANGS = "English, Русский, Español, Українська, Português"
# Languages the App Store description is localized in (Apple lookup API, 2026-11-19).
STORE_LANGS = "English, Русский, Português (Brasil), Español (México), Українська"
# Pages that use all four app screenshots in their own language: img/<folder>/iphone-*.jpg
LOCAL_SHOTS = {"ru"}
# These have only the chat screen localized (img/<lang>/iphone-4-chat.jpg: the Messenger card and the screens strip);
# profile, route and People Nearby stay English until localized raw screens exist.
CHAT_ONLY = {"es", "uk", "pt-br"}
# App Store storefront per page (all five carry the app: iTunes lookup, 2026-11-19).
STOREFRONT = {"": "us", "ru": "ru", "pt-br": "br", "es": "mx", "uk": "ua"}
GLOBE = ('<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/>'
         '<path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>')


def load(name):
    out = {}
    for line in open(os.path.join(ROOT, "i18n", name + ".txt"), encoding="utf-8"):
        line = line.rstrip("\n")
        if line and not line.startswith("#"):
            k, v = line.split(" = ", 1)
            out[k] = v
    return out


def fill(html, block, content):
    pat = re.compile(r"<!--i18n:%s-->.*?<!--/i18n:%s-->" % (block, block), re.S)
    assert len(pat.findall(html)) == 1, block
    return pat.sub(lambda m: "<!--i18n:%s-->%s<!--/i18n:%s-->" % (block, content, block), html)


def page(template, en, t, folder, code):
    up = "../" if folder else ""
    html = template
    for k in sorted(en, key=lambda k: -len(en[k])):  # longest first, so short keys never cut into long ones
        if k.startswith("_"):
            continue
        assert en[k] in html, "not in index.html: " + k
        html = html.replace(en[k], t[k])
    html = html.replace('<html lang="en">', '<html lang="%s">' % code, 1)
    if folder:
        for attr in ('src="', 'srcset="', 'poster="', 'href="', 'data-src="', 'data-phone="', 'data-desk="', 'url('):
            for d in ("img/", "js/", "3d/", "lotties/"):
                html = html.replace(attr + d, attr + up + d)
        html = re.sub(r'srcset="[^"]*"', lambda m: m.group(0).replace(", img/", ", " + up + "img/"), html)  # later srcset entries
    html = html.replace("apps.apple.com/us/app/", "apps.apple.com/%s/app/" % STOREFRONT[folder])
    lang = folder or "en"
    html = re.sub(r"([?&]ct=[a-z]+)-en\b", r"\1-" + lang, html)  # App Store campaign token: <placement>-<page language>
    html = html.replace('img/og/og-en.jpg', 'img/og/og-%s.jpg' % lang)
    html = html.replace('<meta property="og:url" content="%s">' % SITE, '<meta property="og:url" content="%s%s">' % (SITE, folder + "/" if folder else ""))
    if folder in CHAT_ONLY:
        chat = 'src="../img/iphone-4-chat.jpg"'
        assert html.count(chat) == 2, folder
        html = html.replace(chat, 'src="../img/%s/iphone-4-chat.jpg"' % folder)
    if folder in LOCAL_SHOTS:
        html = html.replace('src="../img/iphone-', 'src="../img/%s/iphone-' % folder)
    links = ['<link rel="canonical" href="%s%s">' % (SITE, folder + "/" if folder else "")]
    items = []
    for name, f, c in LANGS:
        lt = load(name)
        links.append('<link rel="alternate" hreflang="%s" href="%s%s">' % (c, SITE, f + "/" if f else ""))
        href = up + (f + "/" if f else "") or "./"
        cur = ' aria-current="page"' if f == folder else ""
        items.append('<a href="%s" hreflang="%s" lang="%s"%s>%s</a>' % (href, c, c, cur, lt["_name"]))
    links.append('<link rel="alternate" hreflang="x-default" href="%s">' % SITE)
    html = fill(html, "links", "\n" + "\n".join(links) + "\n")
    html = fill(html, "switcher", '<details class="lang"><summary aria-label="%s: %s">%s%s</summary>'
                '<div class="menu">%s</div></details>' % (t["_lang"], t["_name"], GLOBE, t["_code"], "".join(items)))
    html = fill(html, "langs", "<p>%s: %s · %s: %s</p>" % (t["_app"], APP_LANGS, t["_store"], STORE_LANGS))
    return html


def stamp_sw():
    """sw.js VERSION = hash of the files it caches, so a deploy that changes any of them replaces the old cache."""
    path = os.path.join(ROOT, "sw.js")
    src = open(path, encoding="utf-8").read()
    files = re.search(r"const ASSETS = \[(.*?)\]", src, re.S).group(1)
    h = hashlib.sha256()
    for f in re.findall(r'"([^"]+)"', files):
        h.update(open(os.path.join(ROOT, f), "rb").read())
    out = re.sub(r'const VERSION = "[^"]*";', 'const VERSION = "%s";' % h.hexdigest()[:12], src, count=1)
    assert out != src or h.hexdigest()[:12] in src
    open(path, "w", encoding="utf-8").write(out)


def sitemap():
    """robots.txt + sitemap.xml: the five landing pages (with their hreflang set), the blog and the legal pages."""
    alt = "".join('<xhtml:link rel="alternate" hreflang="%s" href="%s%s"/>' % (c, SITE, f + "/" if f else "") for _, f, c in LANGS)
    alt += '<xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % SITE
    urls = ["<url><loc>%s%s</loc>%s</url>" % (SITE, f + "/" if f else "", alt) for _, f, _ in LANGS]
    pages = ["blog/"] + sorted("blog/" + n for n in os.listdir(os.path.join(ROOT, "blog")) if n.endswith(".html") and n != "index.html")
    pages += [d + "/" for d in ("privacy", "terms", "support", "browser/privacy", "vipergram/privacy") if os.path.exists(os.path.join(ROOT, d, "index.html"))]
    urls += ["<url><loc>%s%s</loc></url>" % (SITE, p) for p in pages]
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8").write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + "\n".join(urls) + "\n</urlset>\n")
    open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8").write("User-agent: *\nAllow: /\n\nSitemap: %ssitemap.xml\n" % SITE)


def main():
    stamp_sw()
    sitemap()
    en = load("en")
    path = os.path.join(ROOT, "index.html")
    template = open(path, encoding="utf-8").read()
    for name, folder, code in LANGS:
        t = load(name)
        missing = set(en) - set(t)
        assert not missing, (name, sorted(missing))
        html = page(template, en, t, folder, code)
        out = os.path.join(ROOT, folder, "index.html") if folder else path
        if folder:
            os.makedirs(os.path.dirname(out), exist_ok=True)
            assert "img/" not in html.replace("../img/", "").replace("io/img/", ""), name
        if name != "en":
            left = [k for k in en if not k.startswith("_") and en[k] in html and en[k] not in t[k]]
            assert not left, (name, left)  # every English string got replaced
        open(out, "w", encoding="utf-8").write(html)
        print("wrote", os.path.relpath(out, ROOT))


if __name__ == "__main__":
    main()
