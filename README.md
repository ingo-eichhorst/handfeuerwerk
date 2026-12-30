# Handfeuerwerk

*Show the webcam a hand gesture and it becomes a firework that tells your fortune (in German).*

**Ausprobieren: <https://ingo-eichhorst.de/handfeuerwerk/>**

Bleigießen trifft Feuerwerk: Du zeigst der Webcam eine Geste mit einer oder zwei
Händen, die App errät eines von 129 Symbolen und schießt es als Feuerwerk in den
Himmel, liest die Deutung vor und gibt nach etwa 14 Sekunden an die Nächsten weiter.
Unter „Hilfe & Symbole“ stehen Einstellungen und die Sammlung aller Symbole. Die Geste
zeigt sie erst, wenn ein Symbol einmal gefunden wurde.

```bash
./start.sh        # lädt beim ersten Mal Bibliothek und Handmodell (ca. 27 MB)
```

Danach <http://localhost:8126> in Chrome öffnen und die Kamera einschalten. Anderer Port:
`PORT=9000 ./start.sh`. Nach dem ersten Start läuft alles ohne Internet.

## So funktioniert es

1. **MediaPipe Hand Landmarker** findet im Browser 21 Punkte pro Hand.
2. `src/features.js` macht daraus Merkmale: Fingerstreckung, Richtung, Spreizung,
   Handfläche, berührende Fingerspitzen, Lage beider Hände zueinander.
3. `src/match.js` sucht die ähnlichste Geste aus `src/symbols.js`. Es gibt immer einen
   Treffer, auch bei Fantasiegesten, wie beim Bleigießen.
4. `src/hold.js` wartet, bis die Hand 1,4 Sekunden stillhält.
5. `src/fireworks.js` zündet Raketen, deren Funken das Emoji formen, sinken und verglühen.
6. `src/sound.js` spielt Raketen und Knalle in wechselnden Varianten und komponiert die
   leise Musik, `src/speech.js` liest den Spruch vor.
7. `src/store.js` merkt sich gefundene Symbole und Einstellungen im `localStorage`.

Neue Symbole kommen als Zeile in `src/symbols.js`; die Kurzschrift für Gesten steht
dort oben im Kommentar. Der Test schlägt an, wenn eine Geste einer anderen zu ähnlich ist.

## Stimme und Geräusche

Sprüche (`voice/`) und Feuerwerksgeräusche (`sounds/`) sind mit ElevenLabs erzeugt und liegen
fertig bei. Nach Änderungen an Sprüchen oder Geräuschen nimmt man nur das Fehlende nach. Das
braucht `ffmpeg` und einen API-Key:

```bash
ELEVENLABS_API_KEY=... node tools/record-voice.js
ELEVENLABS_API_KEY=... node tools/record-sounds.js
```

Fehlt eine Sprachaufnahme, springt eine deutsche Stimme des Browsers ein.

## Auf einen Webserver legen

`./build.sh` sammelt alles Nötige in `dist/` (rund 32 MB). Den Ordner hochladen, fertig. Die
Seite braucht HTTPS, sonst gibt der Browser die Kamera nicht frei.

## Datenschutz

Das Kamerabild verlässt den Rechner nicht, die Sammlung liegt nur im Browser, und
Online-Stimmen wie „Google Deutsch“ werden nicht benutzt. MediaPipe würde Nutzungsmetriken an Google
senden; die Content-Security-Policy in `index.html` unterbindet das.

## Tests

```bash
npm test
```

## Lizenz

Code und Texte: [MIT](LICENSE). Für Handerkennung, Schrift, Stimme und Geräusche gelten eigene
Bedingungen, siehe [THIRD_PARTY.md](THIRD_PARTY.md).
