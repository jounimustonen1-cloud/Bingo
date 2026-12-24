# Bingo Live

Bingon arvonta kaveriporukalle: https://jounimustonen1-cloud.github.io/Bingo/

1. Yksi luo pelin, ja hänen puhelimensa toimii palvelimena.
2. Muut lukevat QR-koodin puhelimen kameralla ja kirjoittavat nimensä. Mitään ei asenneta.
3. Luoja painaa **Aloita arvonta**, ja sama arvonta pyörii kaikilla yhtä aikaa.

## Miten se toimii

- Pelillä ei ole omaa palvelinta. Luojan puhelin pitää pelaajalistaa, ja viestit kulkevat avointen Nostr-välittäjien kautta. Jos niihin ei saada yhteyttä, puhelimet yhdistetään suoraan toisiinsa (WebRTC).
- Viestit salataan avaimella, joka lasketaan huonekoodista. Koodi on vain linkissä, joten välittäjät eivät näe nimiä.
- Kun arvonta alkaa, jokainen puhelin saa samat lähtötiedot ja laskee niistä samat kortit, pallot ja kellonajat. Siksi arvonta jatkuu, vaikka luojan puhelin sammuisi.

## Tiedostot

- `src/` pelin lähdekoodi, `build.py` kokoaa siitä sivun `index.html`
- `aanet.mp3`, `kuuluttaja-jarmo.mp3` äänet, `kuvat/` kuvakkeet ja linkin esikatselukuva
- `kirjastot/` valmiit kirjastot ja fontti

## Lähteet

- Pallojen äänet: [dice-box-threejs](https://github.com/3d-dice/dice-box-threejs) (MIT). Yleisö ja ilotulitus: Freesound 221567, 221568 ja 117615 (CC0). Muut tehosteet: Wyzowl SFX Kit (CC0). Kuuluttaja: ElevenLabs, ääni Jarmo.
- [three.js](https://threejs.org) (MIT), [PeerJS](https://peerjs.com) (MIT), [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1) (MIT), [lean-qr](https://github.com/davidje13/lean-qr) (MIT), [Rubik](https://github.com/googlefonts/rubik) (OFL 1.1)
