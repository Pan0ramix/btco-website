"""Build review/getbitcoinoil-preview.html: one self-contained file for a Claude artifact preview."""
import re, sys
html = open('public/index.html').read(); css = open('public/style.css').read(); js = open('public/app.js').read()
m = re.search(r'@media \(prefers-color-scheme: dark\) \{\n  :root \{(.*?)\n  \}\n\}', css, re.S)
dark = m.group(1)
css = css.replace(m.group(0), '@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {' + dark +
    '\n    color-scheme: dark;\n  }\n}\n:root[data-theme="dark"] {' + dark + '\n  color-scheme: dark;\n}')
css = css.replace('@media (prefers-color-scheme: dark) { .hero::before { opacity: .22; } }',
    ':root[data-theme="dark"] .hero::before { opacity: .22; }\n'
    '@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .hero::before { opacity: .22; } }')
css = css.replace('.wrap { max-width: 1080px; margin: 0 auto; padding: 0 20px; }',
    '.wrap { max-width: 1080px; margin: 0 auto; padding-left: max(16px, env(safe-area-inset-left, 0px)); '
    'padding-right: max(16px, env(safe-area-inset-right, 0px)); }')
css = css.replace('.top { position: sticky; top: 0;', '.top { position: sticky; top: env(safe-area-inset-top, 0px);')
css += ('\nbody::before { content: ""; position: fixed; inset: 0 0 auto; height: env(safe-area-inset-top, 0px); '
        'z-index: 10; background: var(--paper); }\n'
        '.review-banner { background: var(--amber); color: var(--amber-ink); font-size: .9rem; }\n'
        '.review-banner .wrap { padding-block: 8px; }\n')
body = re.search(r'<body[^>]*>(.*)</body>', html, re.S).group(1)
js = js.replace('document.body.getAttribute("data-explorer")', '""')
css = css.replace('.top { position: sticky; top: 0;', '.top { position: sticky; top: env(safe-area-inset-top, 0px);')
banner = ('<div class="review-banner"><div class="wrap">Draft for community review. Not live yet: the network '
          'section will fill in once the explorer runs. Comments welcome.</div></div>\n')
out = ('<title>getbitcoinoil.org draft</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n'
       '<style>\n' + css + '\n</style>\n' + banner + body + '\n<script>\n' + js + '\n</script>\n')
open('review/getbitcoinoil-preview.html', 'w').write(out)
print(len(out))
