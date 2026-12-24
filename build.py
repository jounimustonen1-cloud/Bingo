"""Kokoaa pelin yhdeksi sivuksi: src/* -> index.html (ja test/sivu.html testejä varten)."""
import os
here = os.path.dirname(os.path.abspath(__file__))
read = lambda f: open(os.path.join(here, 'src', f), encoding='utf8').read()
def write(f, t): open(os.path.join(here, f), 'w', encoding='utf8').write(t)

SITE = 'https://jounimustonen1-cloud.github.io/Bingo/'
DESC = 'Bingon arvonta kaveriporukalle. Lue QR-koodi, kirjoita nimesi ja seuraa samaa arvontaa omalta puhelimeltasi.'
js = '\n'.join(read(f) for f in ['peli.js', 'yhteys.js', 'huone.js', 'kone.js', 'juhla.js', 'qr.js', 'nakyma.js'])
html = f'''<!DOCTYPE html>
<html lang="fi">
<head>
<meta charset="utf-8">
<title>Bingo Live</title>
<meta name="description" content="{DESC}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0f1240">
<meta property="og:title" content="Bingo Live">
<meta property="og:description" content="{DESC}">
<meta property="og:image" content="{SITE}kuvat/esikatselu.jpg">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="kuvat/kuvake-192.png">
<link rel="apple-touch-icon" href="kuvat/kuvake-192.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preload" href="kirjastot/rubik.woff2" as="font" type="font/woff2" crossorigin>
<style>
@font-face{{font-family:Rubik;font-weight:300 900;font-display:swap;src:url(kirjastot/rubik.woff2) format("woff2")}}
{read('tyyli.css')}</style>
</head>
<body data-view="draw">
{read('sivu.html')}
<script>
{{
{js}
}}
</script>
</body>
</html>
'''
write('index.html', html)
hook = 'window.__t={S,get R(){return R},get machine(){return machine},moment,now,plan,standing,winCount,clock,snd,fx,Room,Net,showGame,enter,store,get idle(){return idle}};\n}\n</script>'
i = html.rindex('}\n</script>')
write('test/sivu.html', html[:i] + hook + html[i + len('}\n</script>'):])
print('index.html', len(html.encode()), 'tavua')
