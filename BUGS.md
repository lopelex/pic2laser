# Bekannte Fehler

> **Status (nach Version 1.4.0):** Alle Punkte 1–14 sind behoben. Die Prüfung von Version 1.4.0
> (vier Bereiche: Main/IPC, KI-Pipeline, Oberfläche, Bildverarbeitung) und ihre Fixes stehen
> unten unter „Prüfung Version 1.4.0“.

Ergebnis einer Code-Prüfung vom 20.11.2026 (Stand: Version 1.1.2 plus noch nicht committete
Abbrechen-Funktion und Ergebnis-Info). Zeilennummern beziehen sich auf diesen Stand.

## Wichtig

### 1. Fortschrittsleiste bleibt nach abgebrochenem Download hängen – ✅ behoben (Rest siehe Nr. 11)
**Ort:** `src/renderer/app.js:1509–1521` (Download-Fortschritt), `src/renderer/app.js:1706–1716` (`cancelAll`)

`cancelAll()` setzt nur `Run.downloading = false`, leert aber `downloadStarts` nicht. Ein
abgebrochener Download schickt kein `done`, sein Eintrag bleibt also stehen.

**So tritt es auf:**
1. Download von Modell A starten und abbrechen.
2. Später lädt ein Durchlauf Modell B.
3. Wenn B fertig ist, steckt A noch in `downloadStarts`, deshalb bleibt `Run.downloading = true`.

**Folgen:**
- Die Leiste zeigt weiter „Lade Modell …“.
- `Run.render()` zeigt nichts mehr an, und `Run.stop()` blendet den Fortschritt nicht aus.
- Weil die App weiter als beschäftigt gilt, meldet jedes Drücken von Esc „Berechnung abgebrochen.“
- Lädt man A erneut, rechnet die Restzeit mit dem alten Startzeitpunkt und der alten Byte-Zahl.

Bei fehlgeschlagenen Downloads passiert das schon heute, durch das Abbrechen jetzt aber regelmäßig.

**Lösung:** In `cancelAll()` (und bei Download-Fehlern) `downloadStarts` leeren bzw. den
betroffenen Eintrag entfernen.

### 2. „Download fehlgeschlagen: cancelled“ nach dem Abbrechen – ✅ behoben
**Ort:** `src/renderer/app.js:1477–1483` (Knopf „laden“ in der Modellliste)

Im `catch` fehlt die Prüfung `isCancelled(err)`. Wird ein Download aus der Modellliste
abgebrochen, erscheint nach „Berechnung abgebrochen.“ zusätzlich eine Fehlermeldung.

**Lösung:** `if (isCancelled(err)) return;` vor der Fehlermeldung.

## Kleinigkeiten

### 3. Kommentar über der falschen Stelle – ✅ behoben
**Ort:** `src/main/models.js:195–197`

Der Kommentar „Lädt eine Datei, prüft die SHA-256-Prüfsumme…“ steht über `const activeDownloads`
statt über `async function downloadFile`. Editor und Hover ordnen ihn deshalb falsch zu.

### 4. Abbrechen trifft nachfolgende Vektorisierung – ✅ behoben
**Ort:** `src/main/main.js:66–73`, `86–96` (`tracer`)

Kommt das Ergebnis des laufenden Jobs nach `kill()`, aber vor `exit`, wird `running = null`
gesetzt und `next()` schickt einen inzwischen neu eingereihten Job an den sterbenden Prozess.
Der folgende `exit` lehnt diesen gültigen Job mit „cancelled“ ab. Der Durchlauf endet ohne
Ergebnis und ohne Meldung. Das Zeitfenster ist eng.

### 5. KI-Prozess: Abbruch wirkt in zwei Zeitfenstern nicht richtig – ✅ behoben (Rest siehe Nr. 10)
**Ort:** `src/main/models.js:269–270`, `296–300`, `322–326`

- **(a) Abbruch während `checkMemory`:** `run()` wartet bei knappem Speicher bis zu 300 ms in
  `checkMemory`. Kommt der Abbruch in dieser Zeit, wird nur der alte Prozess beendet. Danach
  startet `worker.run()` einen neuen Prozess und rechnet den abgebrochenen Job komplett durch.
  Das kostet CPU und blockiert die Warteschlange für den nächsten echten Durchlauf.
- **(b) Anfrage zwischen `kill()` und `exit`:** Eine `model-run`-Anfrage in diesem Zeitfenster
  landet beim sterbenden Prozess, weil `this.proc` noch gesetzt ist. Sie wird still mit
  „cancelled“ abgelehnt.

### 6. Abbrechen verwirft geladene Modelle unnötig – ✅ behoben
**Ort:** `src/main/models.js:296–300` (`worker.cancel()`)

`worker.cancel()` beendet den KI-Prozess auch dann, wenn er gerade nichts rechnet, etwa beim
Abbruch einer reinen Vektorisierung oder eines Downloads. Dabei gehen alle zwischengespeicherten
ONNX-Sessions verloren, und der nächste KI-Schritt muss die Modelle neu laden.

**Lösung:** Nur beenden, wenn Jobs in `pending` liegen.

### 7. Ergebnis-Info bleibt nach neuem Bild stehen – ✅ behoben
**Ort:** `src/renderer/app.js:635`, `1679–1690` (`renderResultInfo`)

Beim Laden eines neuen Bildes wird nur `state.result = null` gesetzt, `#result-info` aber nicht
ausgeblendet. Wird die neue Umwandlung abgebrochen oder schlägt sie fehl, bleibt die Info
„⤴ Herausziehen: … mm“ des alten Ergebnisses sichtbar, obwohl sich nichts herausziehen lässt.

### 8. Ergebnis-Info zeigt zuerst die Größe ohne Umrisslinie – ✅ behoben
**Ort:** `src/renderer/app.js:1165–1173`

`scheduleDragPrepare()` ruft `renderResultInfo` auf, bevor `totalWmm` und `totalHmm` gesetzt sind.
Die Info zeigt deshalb zuerst die Größe ohne Umrisslinie. Korrigiert wird das erst im Timer nach
250 ms. Scheitert die Vorbereitung dort oder wird vorher neu berechnet, bleibt die falsche Größe
stehen.

**Lösung:** `totalWmm`/`totalHmm` direkt im Objekt-Literal von `state.result` setzen.

### 9. Abbrechen kann einen gerade neu gestarteten Durchlauf treffen – ✅ behoben
**Ort:** `src/renderer/app.js:1706–1716` (`cancelAll`)

`cancelAll` erhöht `state.generation` gleich am Anfang, ruft `Run.stop()`, `hideProgress()` und
`setBusy(false)` aber erst nach dem IPC-Await auf. Startet in dieser Zeit ein neuer Durchlauf,
etwa durch eine geänderte Einstellung, werden seine Busy-Anzeige und sein Fortschritt gelöscht.
Seine `trace`- oder `model-run`-Aufrufe können außerdem noch vom Abbruch im Main-Prozess erfasst
werden. Der Durchlauf liefert dann kein Ergebnis.

## Zweite Prüfung nach Version 1.1.3 (behoben nach 1.4.0)

Zeilennummern beziehen sich auf Commit 37bcfcb.

### 10. Abbrechen zwischen zwei Kacheln wirkt nicht – ❗ wichtig – ✅ behoben
**Ort:** `src/main/models.js:304–305`, Kachel-Schleifen in `src/renderer/ai.js:528` (Vergrößern),
`src/renderer/restore.js:72` (Entrauschen), ebenso Kratzer auffüllen und Gesichter restaurieren

Jede Kachel ist ein eigener `model-run`-Aufruf. Kommt der Abbruch, während der Renderer eine
Kachel vor- oder nachbereitet, ist `pending` leer: Es wird nichts beendet, `epoch++` hat keine
Wirkung, und die nächste Kachel liest bereits den neuen Epoch-Wert.

**So tritt es auf:** Vergrößern mit 30 Kacheln, nach Kachel 5 abbrechen. Die übrigen 25 Kacheln
rechnen unsichtbar unter Volllast weiter. Der nächste Durchlauf wartet in der KI-Warteschlange
dahinter. Der Kommentar am Epoch-Zähler („rechnet danach nicht weiter“) verspricht mehr, als er hält.

**Lösung:** In den Kachel-Schleifen im Renderer vor jeder Kachel die Generation bzw. ein
Abbruch-Signal prüfen und mit `cancelled` aussteigen.

### 11. Fortschrittsleiste kann nach dem Abbrechen wieder auftauchen – Kleinigkeit – ✅ behoben
**Ort:** `src/renderer/app.js:1713–1724` (`cancelAll`), `src/renderer/app.js:1517–1534` (Download-Fortschritt)

Rückschritt durch 37bcfcb: `cancelAll` räumt die Oberfläche jetzt *vor* dem Await auf. Eine
`model-progress`-Meldung, die Main noch vor dem Abbruch abgeschickt hat, kommt erst danach an,
ruft erneut `showProgress("Lade Modell …")` auf und trägt sich wieder in `downloadStarts` ein.
Weder der `finally`-Block von `ensureModel` noch der von `runProcess` blendet sie wieder aus.

**So tritt es auf:** Während ein Durchlauf ein Modell lädt, abbrechen. Gelegentlich (Fortschritt
kommt alle 150 ms) bleibt „Lade Modell …“ stehen; Esc meldet dann wieder „Berechnung abgebrochen.“
Der Knopf „laden“ in der Modellliste ist nicht betroffen.

**Lösung:** Nach dem Await in `cancelAll` erneut aufräumen, oder Fortschrittsmeldungen nach
einem Abbruch bis zum nächsten Start ignorieren.

### 12. Neuer Durchlauf erwischt kurz nach dem Abbruch den abgebrochenen Download – Kleinigkeit – ✅ behoben
**Ort:** `src/main/models.js:188–189`, `206–208`

Der Eintrag in `downloads` wird erst nach `fs.rm(tmp)` und `p.finally` entfernt, also nach der
Antwort auf `cancel-all`. Ein `ensure(id)` in diesem Zeitfenster (Neustart über
`scheduleProcess(0)` oder sofort geänderte Einstellung) bekommt das sterbende Promise und endet
still mit `cancelled`, ohne Ergebnis und ohne Meldung. Das Zeitfenster ist sehr eng.

**Lösung:** Den Eintrag in `cancelAll()` sofort aus `downloads` entfernen.

### 13. Umrisslinie ohne Pfad: Rasterbilder ohne Rand, SVG mit Rand – Kleinigkeit – ✅ behoben
**Ort:** `src/renderer/app.js:1595` (`rasterCanvas`) gegenüber `app.js:1170–1172` und
`src/renderer/encoders.js:150–152`

Liefert Potrace für die Silhouette einen leeren Pfad (`outline = { d: '', pad }`), erweitert das
SVG die viewBox trotzdem um `pad` und `totalWmm` zählt den Rand mit, `rasterCanvas` aber nicht.

**So tritt es auf:** Umrisslinie aktiv, Silhouette leer oder komplett unter `turdSize`.
PNG/JPG/BMP sind dann um 2·pad Pixel kleiner als das SVG; in LightBurn liegen Bild und SVG versetzt.

**Lösung:** Bei leerem Pfad `outline = null` setzen oder in `rasterCanvas` den Rand trotzdem anlegen.

### 14. Ergebnis-Info zeigt kurz Formate eines veralteten Ergebnisses – Kleinigkeit – ✅ behoben
**Ort:** `src/renderer/app.js:1678`

`renderResultInfo(files…)` läuft auch, wenn sich `state.result` während `await dragPrepare`
geändert hat; die Zeile davor prüft das nur für `dragReady`. Werden die Formate umgestellt,
während eine ältere Vorbereitung läuft, stehen kurz die alten Formate beim neuen Ergebnis.

**Lösung:** `renderResultInfo` nur aufrufen, wenn `r === state.result`.

## Prüfung Version 1.4.0 – ✅ behoben

**Main-Prozess / IPC**
- Nur eine Instanz (`requestSingleInstanceLock`); eine zweite holt das Fenster nach vorn.
- Beim Beenden: GPU-Vermerk `gpuInFlight` löschen (kein falscher „GPU-Absturz“ beim nächsten Start),
  Drag-Ordner aufräumen. GPU-Warnung nur einmal.
- `prefs.json`, `meta.json` und Originale atomar schreiben (eindeutige Hilfsdatei + rename).
- Export fragt nach, bevor vorhandene Begleitdateien (z. B. `foo.png`) ersetzt werden.
- `drag-prepare` je Art nacheinander; Endungen nur aus einer Positivliste; `lane` per `hasOwn`.
- KI-Cache: Index-Laden ohne Wettlauf, `.tmp`-Reste aufräumen, `clear()` in der Schreibkette.
- Potrace: Zugriff bei `x === w` las das erste Pixel der nächsten Zeile → Formen außerhalb der viewBox.

**KI-Pipeline**
- Prozess-Ende während GPU-Lauf sperrt die GPU nur noch, wenn der CPU-Neuversuch klappt.
- `gpu-failed` aktualisiert laufende Jobs (Dateiname statt Pfad verglichen).
- Abbrechen verwirft geladene Modelle nicht wegen eines offenen `trim`.
- Speichermangel beim Laden fällt nicht mehr still auf WebAssembly zurück.
- Downloads: Abbruch auch zwischen den Teilen, 60-s-Zeitüberwachung, eindeutige `.part`-Dateien,
  „entfernen“ bricht einen laufenden Download ab.
- Abbrechen wirkt zwischen Kacheln (Vergrößern, Entrauschen, Kratzer, Gesichter, Gesichts-Linien).

**Oberfläche**
- „Hintergrund ausblenden“ hat einen eigenen Worker und bricht die Berechnung nicht mehr ab.
- Veraltete Durchläufe schreiben weder Maske noch Cache des neuen Bildes (Durchlauf-Kontext).
- Cache-Schlüssel über die tatsächlich verwendete Maske; Gesichts-Linien mit „vor/nach Freistellen“.
- Export nur, wenn das Ergebnis zu den Einstellungen passt; Historie speichert die Einstellungen
  des Ergebnisses; Herausziehen erst nach Neuberechnung.
- Zwischenspeicher je Schrittart begrenzt (LRU, 6 Einträge).
- Restaurierungs-Info gehört zum Ergebnis; Vorschau-Schlüssel erst nach Erfolg gesetzt.

**Bildverarbeitung**
- DPI immer aus der tatsächlichen Pixelbreite (Pixelgrenze), mit Hinweis.
- Distanztransformation: keine Endlosschleife bei `maxDist = Infinity`; Breite min. 0,1 mm.
- Transparenter Hintergrund bleibt mit „Invertieren“ weiß (auch in Schriftbereichen).
- Weichzeichnen und Farbmaske ohne helleren Rand.

## Prüfung der Stickdateien (Version 1.17.0)

Prüfung vom 23.11.2026 in drei Teilen: DST/EXP/INF gegen die Formate, PES/PEC gegen die Formate, und der
ganze Export im laufenden Programm (alle 27 Stick-Vorlagen und 6 Sonderfälle, jede Datei mit pyembroidery
zurückgelesen: Stichzahl, jede Stichposition, Farben, Größe und Fadenschnitte stimmen mit dem Stichplan
überein; längster Schritt 12,1 mm bei DST, 12,7 mm bei EXP). INF ist Byte für Byte gleich mit pyembroidery.

### S1. PES: Stichzahl je Stichgruppe läuft über 65.535 – ❗ wichtig – ✅ behoben (1.17.1)
**Ort:** `src/renderer/embroidery.js`, `toPes` (`CSewSeg`-Abschnitte)

Eine Stichgruppe endet nur an einem Sprung oder Farbwechsel; eine große zusammenhängende Füllung (etwa ab
210 × 210 mm) hat mehr als 65.535 Stiche, die Zahl wurde als 16 Bit geschrieben und lief über. Programme,
die den PES-Teil lesen, fanden danach verschobene Daten. Jetzt mehrere Gruppen, jede beginnt am letzten
Punkt der vorigen.

### S2. PEC: Fadenschnitt wirkt auf einen späteren Sprung – Kleinigkeit – ✅ behoben (1.17.1)
Folgte auf „Schnitt, Farbwechsel“ direkt ein Stich (neue Farbe beginnt am selben Punkt), blieb der Schnitt
gemerkt und wurde dem nächsten kurzen Sprung angehängt.

### S3. Ungültige Koordinaten (NaN) – Kleinigkeit – ✅ behoben (1.17.1)
DST/EXP schrieben ab der ersten NaN-Koordinate nichts mehr, PES blieb in der Vorschaugrafik hängen. Aus der
App nicht auszulösen; jetzt bricht jedes Format mit einer Fehlermeldung ab.

### S4. Punkt im eingegebenen Dateinamen schneidet den Namen ab – Kleinigkeit – ✅ behoben (1.17.1)
**Ort:** `src/main/main.js`, `export-files`. Ohne Endung eingegeben (vor allem unter Linux) wurde aus
„Version 1.2 Entwurf“ „Version 1.*“. Jetzt wird nur eine bekannte Endung ersetzt.

### S5. Breite in Farben-Vorlagen meint die Bildbreite – ✅ behoben (1.18.1)
Bei „10 Farben“ (90 mm), „16 Farben“ (100 mm), „Stencil“ (100 mm) und „Logos“ (100 mm) gilt die Breite für
das ganze Bild mit Hintergrund und Rand; das Motiv wird kleiner gestickt (z. B. 54,6 mm statt 90 mm). Die
Ergebnis-Info zeigt die echte Größe. Seit 1.18.1 gilt die Breite für Stickdateien als Motivbreite (Stiche
werden skaliert), z. B. 10 Farben 90,4 mm, 16 Farben 100,4 mm. Die Höhe-Eingabe und die Größe beim
Herausziehen beziehen sich weiter auf das Bild (SVG); die Stickgröße steht unter „Stickdatei“.
Offen: Maße in mm aus den Einstellungen (Motivkontur, Überlappung, Glätten) gelten für das Bild und wachsen
beim Skalieren mit – z. B. 16 Farben: Faktor ca. 1,65, eine Motivkontur von 0,5 mm wird ca. 0,8 mm breit und
dann als schmale Füllung statt als Linie gestickt.

### Weitere Hinweise (geringe Bedeutung)
- **DST:** Ein Sprung über 24,2 mm ohne Schnitt wird zu 3 und mehr Sprung-Datensätzen; Maschinen mit
  „Jump Count For Trim“ = 3 schneiden dort. – ✅ 1.18.1: Sprünge über 24 mm werden immer geschnitten.
- **DST-Kopf:** `ST` zählt auch die Sprünge eines Schnitts (pyembroidery nicht); Maschinen werten das Feld
  nicht aus. `+Y`/`-Y` nach Tajima (pyembroidery vertauscht sie).
- **PES:** leeres Muster und mehr als 256 Farbblöcke – ✅ 1.18.1: werden mit Meldung abgewiesen.
- **Export:** Schlug eine spätere Datei fehl (Platte voll), blieben die schon geschriebenen liegen; der
  Speichern-Dialog öffnete immer in „Bilder“ und nannte nur das erste Format. – ✅ 1.18.1: alles oder nichts
  (mit Zurückdrehen), letzter Ordner, alle Formate im Dialog.
- **Nicht geprüft:** echte Maschinen, PE-Design, DesignShop 12 (EXP-Schnittcode `80 80 07 00` wie
  pyembroidery) – dafür die Prüfdateien in `test/fixtures/` und die Checkliste.

### S6. Satinsäule: Stiche kilometerweit neben dem Motiv – ❗ wichtig – ✅ behoben
**Ort:** `src/renderer/embroidery.js`, `columnRails` (Breite quer zur Mittellinie, `cross`)

**So tritt es auf:** Farben im Pixel-Look ohne Fuge, Gruppenfoto 160 mm breit, Pixel 2 mm, Stickformat PES.
Die Treppenkanten ergeben viele schmale, längliche Teile, die als Satinsäule gestickt werden. Nach dem
Glätten der Mittellinie liegt ein Mittelpunkt knapp außerhalb der Fläche (Abstandswert ≤ 0). Die Breite
wurde dann mit `st · prev / (prev − v)` gerechnet, mit fast gleichen negativen Werten also durch fast null
geteilt.

**Folgen:** 1,17 Mio. Stiche statt 80.000, Motivgröße über 200 m, die Vorschau zeigt nur eine diagonale
Linie; die Stickdatei ist unbrauchbar. Mit Potrace-Konturen bisher nicht beobachtet, möglich war es aber auch dort.

**Lösung:** Liegt der Mittelpunkt außerhalb, hat die Säule auf dieser Seite die Breite 0; das Ergebnis ist
außerdem auf die Suchweite begrenzt. Regressionstest in `test/colors-pixel.test.js`.

## Schrift & Logos (nach Version 1.21.0)

### T1. Großer Schriftzug in einem Logo-Banner wird nicht erkannt – ✅ behoben (noch ohne Version)
**Ort:** `src/renderer/ai.js`, `detectText`. Zeilen über einem Viertel der Bildhöhe wurden immer
verworfen (gegen Fehltreffer). In einem flachen Banner wie dem Pic2Laser-Logo (1220 × 400 px) nimmt der
Schriftzug ca. 38 % der Höhe ein, die App meldete „Keine Schrift erkannt.“ Jetzt bleiben solche Zeilen
erhalten, wenn ihr Kern mindestens 3× so breit wie hoch ist. Geprüft: Logo hell/dunkel werden erkannt,
der hohe, schmale Fehltreffer im Icon allein wird weiter verworfen, Fotos (Modelltest, Gesichter)
unverändert ohne Schriftbereich.

### T2. Farben: gelber Rand um Schrift, Schrift in falscher Farbe – ✅ behoben (noch ohne Version)
**Ort:** `src/renderer/processing.js`, `cleanTextColor`. Je Schriftblock gab es nur eine Schriftfarbe und eine
Saumfarbe (Mittel des ganzen Blocks). Beim VfB-Wappen umfasst der Block die Zahlen „18“/„93“ (rot auf Weiß)
und das gelbe Wappen samt schwarzer Hirschstangen: Die Zahlen wurden schwarz und bekamen einen gelben Rand.
Jetzt Farbe je zusammenhängendem Teil und Saumfarbe aus dem direkt angrenzenden Grund – nur für
Kantenpixel; das Innere von „8“/„9“ und der weiße Streifen zwischen schwarzer Kontur und roter Linie
bleiben unverändert (beides war im ersten Versuch gelb bzw. rot geworden).

### T3. PP-OCRv5 Server in hoher Auflösung: KI-Prozess stirbt – ✅ abgefangen (noch ohne Version)
Der Speicherbedarf der Texterkennung war als fester Wert hinterlegt (250 MB). Gemessen: PP-OCRv5 Server
1,5 GB bei 1280 px, 5,5 GB bei 2560 px („Mehrere Größen prüfen“). Jetzt wächst der Bedarf mit der
Pixelzahl (`resources.js`, `TEXT_PEAK`), die Speicherprüfung greift vor dem Rechnen, und scheitert nur der
zweite Durchlauf, bleibt das Ergebnis der normalen Auflösung.

## Handy-Zugriff (Prüfung vor Version 1.25.0) – ✅ behoben

Zwei Code-Prüfungen des Branches `feat/web-zugriff`, alle Funde vor dem ersten Release behoben.

### W1. Handy und PC verdrängen sich die Vektorisierung – ❗ wichtig – ✅ behoben
**Ort:** `src/main/main.js` (`trace`, `cancel-all`). Fenster und Handy teilten sich die Potrace-Prozesse.
**So tritt es auf:** Am PC einen Regler ziehen, gleichzeitig am Handy etwas ändern.
**Folgen:** Der wartende Auftrag des PCs wurde verworfen, „Abbrechen“ am Handy stoppte die Vektorisierung
am PC. **Lösung:** eigene Prozesse fürs Handy (`webTracers`), Abbrechen nur fürs eigene Gerät.

### W2. Arbeit eines getrennten Handys läuft weiter – ❗ wichtig – ✅ behoben
**Ort:** `src/main/web-server.js` (Sitzungsende). **So tritt es auf:** Handy startet eine Vektorisierung
und lädt neu, ein anderes Gerät übernimmt, oder die Freigabe wird ausgeschaltet. **Folgen:** Der Auftrag
belegte den Prozess weiter. **Lösung:** `onSessionEnd` bricht die Vektorisierung des Handys ab – sofort
bei Ablösung, Freigabe aus oder neuem Code, nach einem Verbindungsabbruch nach 30 s. Eine Frist, in der
ein anderes Gerät verbindet, endet sofort (im zweiten Durchgang behoben: die Frist wurde dabei
verworfen, ohne abzubrechen). KI-Berechnungen laufen im gemeinsamen KI-Prozess zu Ende (dokumentiert).

### W3. „Anderes Gerät verbunden“ nach kurzem Verbindungsabbruch – ❗ wichtig – ✅ behoben
**Ort:** `src/main/web-server.js` (`handleApi`), `src/renderer/web-api.js` (`call`). **So tritt es auf:**
Bildschirm sperren oder WLAN wechseln, dann weiterarbeiten. **Folgen:** Ein Aufruf vor dem Neuverbinden
bekam 409, das Handy blockierte mit „Seite neu laden“. **Lösung:** 503 „nicht verbunden“, das Handy
verbindet neu und wiederholt den Aufruf.

### W4. Ausgewähltes Kamerafoto wird verworfen – ❗ wichtig – ✅ behoben
**Ort:** `src/renderer/web-api.js` (`openImage`). Der Rückfall für Browser ohne `cancel`-Ereignis galt
überall und wartete nur 1 s nach dem Fokus. **So tritt es auf:** Unter Android ein großes Foto aufnehmen.
**Folgen:** `change` kam später, das Foto wurde als „abgebrochen“ ignoriert. **Lösung:** Rückfall nur
ohne `oncancel`, Frist 4 s.

### W6. Tour liegt über der Eingabe des Zugangscodes – ✅ behoben (1.25.1)
**Ort:** `src/renderer/app.js` (`bindTour`), `src/renderer/web-api.js`. **So tritt es auf:** Pic2Laser am
Handy zum ersten Mal ohne QR-Code öffnen (Adresse abgetippt). **Folgen:** Die Einführungstour startete
sofort und lag über dem Feld für den Zugangscode. **Lösung:** Im Browser startet die Tour erst, wenn die
Verbindung mit gültigem Code steht (`window.api.whenConnected()`).

### W7. Kein Symbol im Browser – ✅ behoben
**Ort:** `src/renderer/index.html`, `src/main/web-server.js`. **So tritt es auf:** Pic2Laser im Browser
öffnen oder auf den Home-Bildschirm legen. **Folgen:** Im Tab stand kein Symbol (`/favicon.ico` → 404), auf dem
Home-Bildschirm nur ein Buchstabe oder ein Bildschirmfoto. **Lösung:** Symbole in `src/renderer/icons/`
(aus `logo/`), `<link rel="icon">`, `apple-touch-icon` und `manifest.webmanifest` (`display: standalone`);
der Server liefert `.webmanifest` aus.

### W9. Download-Fortschritt im Update-Dialog nicht sichtbar – ✅ behoben
**Ort:** `src/renderer/index.html`, `src/renderer/styles.css` (Update-Dialog). **So tritt es auf:** Update mit
langen Release-Notes laden. **Folgen:** Fortschrittsbalken und Hinweis standen unter den Notizen im
Scrollbereich, man sah nicht, ob und wie weit der Download läuft. **Lösung:** Fortschritt und Hinweis in einem
eigenen Bereich `.update-status` zwischen Notizen und Knöpfen, außerhalb des Scrollbereichs.

### W8. Symbol fehlt auf dem Home-Bildschirm / in der installierten Web-App – ✅ behoben
**Ort:** `src/renderer/index.html`, `src/renderer/manifest.webmanifest`, `src/renderer/icons/`. **So tritt es auf:**
Pic2Laser im Browser auf den Home-Bildschirm legen (v. a. Android/Chrome) oder als Web-App installieren.
**Folgen:** Statt des Symbols erschien ein Buchstabe oder ein leeres Symbol. Als Favicon gab es nur SVG und 32 px
(Chrome nimmt für Verknüpfungen ein großes Raster-Favicon), im Manifest fehlten die üblichen 192 px und ein
`maskable`-Symbol, das SVG stand an erster Stelle. **Lösung:** `icon-192.png` als Favicon und im Manifest,
`icon-maskable-192/512.png` (volle Fläche, Motiv im sicheren Bereich), `apple-touch-icon.png` in 180 px ohne
durchsichtige Ecken; PNGs im Manifest vor dem SVG, `id` gesetzt.

### W5. Kleinigkeiten – ✅ behoben
- Belegter Standard-Port: Ersatzport wurde nicht gemerkt, Lesezeichen am Handy passten nach einem
  Neustart nicht mehr (`main.js`, `webStart`).
- „Historie leeren“ abgebrochen: Historie wurde trotzdem auf beiden Geräten neu geladen.
- Touch-Regler mit `max="0"`: wurde als 100 gelesen, der Regler sprang ans Ende (`bindTouchSliders`).
- Datei-/Kameraauswahl in älteren Browsern abgebrochen: Promise blieb offen.
- Neuer Zugangscode: Handy meldete „anderes Gerät“ statt nach dem Code zu fragen (`web-token-changed`).
- Im Browser wurden nach jeder Berechnung Rasterbilder und Drag-Symbol fürs Herausziehen erzeugt, das es
  dort nicht gibt (Akku am Handy).
- Sitzungsende und Beenden starteten einen unnötigen Ersatzprozess (`cancel({ prestart: false })`).
- Vollbild nach Neuladen: Tipp auf den Menüpunkt „Vollbild“ löste zwei Anfragen und eine Fehlermeldung aus.

## Pipette im Farbwähler tut nichts (App) – ✅ behoben
**Ort:** `src/renderer/app.js` (Farbfelder der Ebenenliste, Aufnäher-Rand). **So tritt es auf:** In der App
auf ein Farbfeld klicken und im Farbwähler die Pipette anklicken. **Folgen:** Nichts passiert, eine Farbe aus
dem Bild lässt sich nicht aufnehmen. Ursache: Der Farbwähler von Chromium braucht für die Pipette
`WebContentsDelegate::OpenEyeDropper`, das Electron nicht umsetzt (auch `EyeDropper.open()` bricht ab).
Im Browser funktioniert sie. **Lösung:** In der App öffnet ein Farbfeld einen eigenen Farbwähler (`ColorPop`)
mit Pipette fürs Original und Lupe; im Browser bleibt der eingebaute.

## Stichvorschau „Je Farbe einstellen…“ sehr langsam – ✅ behoben
**Ort:** `src/renderer/app.js` (`planStitches`, Dialog-Zeichnung), `src/renderer/embroidery.js`
(`distanceField`, `draw`), `src/renderer/stitch-worker.js`

**So tritt es auf:** Im Dialog „Je Farbe einstellen…“ einen Regler verstellen oder die Vorschau
zoomen/verschieben – besonders bei mehreren Farben mit Satinkante, Konturfüllung oder Satinsäulen.

**Folgen:**
- Jede Regleränderung plante alle Farben komplett neu. Rund drei Viertel der Zeit kostete das
  Abstandsfeld, obwohl sich die Flächen beim Verstellen von Winkel, Dichte oder Kante nicht ändern.
- Kam beim Ziehen eines Reglers ein neuer Auftrag, während der alte noch lief, wurde der Stich-Worker
  beendet. Damit gingen Geometrie, Formanalyse und Zwischenspeicher verloren, und jede Planung begann kalt.
- Mausrad und Ziehen zeichneten bei jedem Ereignis alle Stiche neu, auch die außerhalb des Ausschnitts.

**Lösung:** Abstandsfelder werden zwischengespeichert (exakter Vergleich der Koordinaten, höchstens
ca. 96 MB). Bei gleicher Geometrie bleibt der Worker erhalten: Der laufende Auftrag rechnet zu Ende
(Ergebnis verworfen), danach folgt nur der neueste (Antworten tragen dafür eine Auftrags-ID). Die
Vorschau zeichnet alle Stiche nur noch scharf in ein Zwischenbild (mit 25 % Rand je Seite); beim
Zoomen, Verschieben und in Zoom-Animationen wird nur dieses Bild skaliert und verschoben (unter 1 ms
statt ca. 100 ms je Bild bei 24.000 Stichen), 150 ms nach der letzten Bewegung folgt das scharfe Bild.
Dabei entfallen Stiche außerhalb des Ausschnitts und unter 0,4 Pixel. Die Stickdateien bleiben byte-gleich (Fixtures unverändert). Beispiel mit 6 Farben:
Neuplanung nach einer Regleränderung 600–700 ms → 110–170 ms.

## Doppelte Trennlinie am Ende der Einstellungen – ✅ behoben
**Ort:** `src/renderer/styles.css` (`.stage-body > .group`, `.settings-scroll > .stage`). **So tritt es auf:**
In der Seitenleiste ganz nach unten scrollen, Bereich „Ausgabe“ offen. **Folgen:** Unter dem letzten Abschnitt
stehen zwei Linien übereinander. Die obere schließt „Exportformate“ ab: Die Regel „letzte Gruppe ohne Linie“
(`:last-child`) traf die ausgeblendete Gruppe „Stickdatei“ dahinter statt der letzten sichtbaren. Die untere
ist der Rand des Bereichs „Ausgabe“, nach dem nichts mehr kommt. **Lösung:** Die letzte *sichtbare* Gruppe
eines Bereichs hat keine Linie mehr, der letzte Bereich unten nur noch eingeklappt.

## Mehrere Info-Symbole in der Kopfzeile „Modus“ – ✅ behoben
**Ort:** `src/renderer/app.js` (`bindInfoToggles`). **So tritt es auf:** Seit die Einstellungen des Modus ein
eigener Bereich sind, hängt jeder Modus-Abschnitt (Linien, Wellen, Farben, Relief, Dithering) sein eigenes **i**
an dieselbe Kopfzeile. **Folgen:** In der Kopfzeile standen mehrere **i** nebeneinander. **Lösung:** Eine Kopfzeile
hat nur noch ein gemeinsames **i** für alle Erklärungen ihres Bereichs.

## Neuberechnung durch wirkungslose Pinsel-Regler – ✅ behoben
**Ort:** `src/renderer/app.js` (`lightSig`). **So tritt es auf:** „Bereiche aufhellen“ mit Strichen zum Abdunkeln,
deren Stärke auf 0 steht, dann *Weicher Rand* fürs Abdunkeln verschieben (oder einen weiteren solchen Strich
malen). **Folgen:** Komplette Neuberechnung samt KI-Strichzeichnung, obwohl sich am Bild nichts ändert – der
Schlüssel zählte auch Pinselarten mit Stärke 0. **Lösung:** Schlüssel nur aus Strichen und Werten der Arten mit
Stärke > 0.

## Unscharfe Stichvorschau beim Zoomen – ✅ behoben
**Ort:** `src/renderer/app.js` (`stitchPreviewBlob`). **So tritt es auf:** Stickformat wählen, „Stiche in der
Vorschau zeigen“ an, in die Ergebnis-Vorschau zoomen. **Folgen:** Die Stiche wurden als PNG fester Größe
gezeichnet und hochskaliert, Kanten und Stiche verschwammen. **Lösung:** Vorschau als SVG
(`Embroidery.toSvg`); sehr große Muster (über 60 000 Stiche) als PNG mit bis zu 4096 px.

## Kein App-Symbol unter Linux – ✅ behoben
**Ort:** `src/main/main.js` (`new BrowserWindow`). **So tritt es auf:** App unter Linux starten (AppImage oder
`npm start`). **Folgen:** Titelleiste, Taskleiste und Alt+Tab zeigen statt des Pic2Laser-Symbols ein
Ersatzsymbol des Fenstermanagers. Unter Windows und macOS kommt das Symbol aus der Programmdatei, unter Linux
nicht; das Fenster bekam aber kein `icon`, und `build/icon.png` liegt gar nicht im Paket. **Lösung:** Unter
Linux setzt das Fenster `src/renderer/icons/icon-256.png` als Symbol.

## Messwerkzeuge am Handy unter der Vorschau-Leiste – ✅ behoben
**Ort:** `src/renderer/styles.css` (Handy-Ansicht bis 760 px), `src/renderer/app.js` (`setScaleTool`,
`setCheckTool`). **So tritt es auf:** Pic2Laser am Handy (oder schmales Fenster), Bild laden. **Folgen:** Die
Vorschau-Leiste (Geteilt/Original/Ergebnis, Zoom) schwebt am Handy oben über dem obersten Bild; die Knöpfe
**Maßstab**, **Maß prüfen** und **Radieren** und die Messkästen lagen genau darunter und waren verdeckt bzw.
nicht bedienbar. In „Geteilt“ verdeckte der Maßstab-Kasten zudem fast das ganze, dort sehr niedrige Original.
**Lösung:** Im obersten Bild rücken Knöpfe und Kästen unter die Leiste (wie das Bild selbst). Am Handy
schaltet **Maßstab** auf „Original“ und **Maß prüfen** auf „Ergebnis“ um.

## Maß prüfen rastet auf der Kante statt der Mitte einer Linie ein – ✅ behoben
**Ort:** `src/renderer/app.js` (`makeSnapper`, `resultSnapSource`). **So tritt es auf:** Ergebnis mit
Umrisslinie (Abstand 0), **Maß prüfen** mit Einrasten, Strecke von Linie zu Linie. **Folgen:** Das Einrasten
suchte die stärkste Hell-Dunkel-Kante; eine Linie hat zwei davon, gemessen wurde je nach Lage die Innen- oder
Außenkante. Ein 36 mm breites Rechteck maß auf der Umrisslinie 35,88 mm. **Lösung:** Im Ergebnis rasten
schmale Linien (bis 12 px der scharfen Kopie) auf ihre Mitte ein – jetzt 35,96 mm; die übrigen 0,04 mm sind
die Umrisslinie selbst (aus der Maske 799 statt 800 Bildpunkte breit). Größere Unterschiede zwischen Original
und Ergebnis kommen vom **Abstand** der Umrisslinie oder von der Freistellmaske, die neben der Kante liegt.

## Maß prüfen ließ „Ecken anpassen“ verdeckt weiterlaufen; Handy-Ansicht blieb nach dem Werkzeug – ✅ behoben
**Ort:** `src/renderer/app.js` (`setCheckTool`, `toolView`). **So tritt es auf:** „Ecken anpassen“ an, dann
**Maß prüfen**; bzw. am Handy in „Geteilt“ **Maßstab** oder **Maß prüfen** öffnen und mit **Fertig** beenden.
**Folgen:** Ecken anpassen blieb aktiv (am Handy im ausgeblendeten Original), das erste Esc beendete es statt
der Messung, das Original zeigte weiter das unveränderte Foto. Nach Fertig blieb das Handy auf „Original“ bzw.
„Ergebnis“, das andere Bild war erst nach Umschalten von Hand wieder zu sehen. **Lösung:** Maß prüfen beendet
Ecken anpassen; am Handy kommt nach dem Werkzeug die vorige Ansicht zurück (außer man hat selbst umgeschaltet).

## Entzerren-Punkte am oberen Bildrand unter dem Werkzeug-Kasten – ✅ behoben
**Ort:** `src/renderer/app.js` (`fitPanesUnderBoxes`, `setZoomValue`). **So tritt es auf:** Am PC Foto mit
Fläche bis an den oberen Rand laden, **Entzerren** öffnen (oder Maßstab, Maß prüfen, Radieren). **Folgen:**
Der Kasten liegt über dem oberen Teil des Bildes; Ecken und die gelben Mittelpunkte darunter waren nicht
greifbar. Kleiner als „Einpassen“ (100 %) ließ sich nicht zoomen. **Lösung:** Das Bild rückt jetzt auch am PC
unter einen offenen Kasten (vorher nur am Handy). Zoom geht bis 50 % herunter, das Bild bleibt dann mittig in
Original und Ergebnis, so liegen Punkte am Bildrand frei.

## Verschieben mit der mittleren Maustaste ersetzt das Original (Linux) – ✅ behoben
**Ort:** `src/renderer/app.js` (`bindDragDrop`, Einfügen aus der Zwischenablage). **So tritt es auf:** Unter
Linux ein Bild in der Zwischenablage (z. B. ein Screenshot), dann in der Vorschau mit der mittleren Maustaste
verschieben. **Folgen:** Beim Loslassen fügt Linux die Zwischenablage ein (Middle-Click-Paste); die App lud
dieses Bild als neues Original, die Arbeit am alten Bild (Ecken, Klickpunkte) war weg. **Lösung:** Einfügen
direkt nach dem Loslassen der mittleren Taste wird ignoriert; Strg+V lädt weiter ein Bild aus der
Zwischenablage.

## Kreis rastet bei Scheiben mit dunklem Rand zu groß ein – ✅ behoben
**Ort:** `src/renderer/app.js` (`makeSnapper` → `fit`, `rimCircle`). **So tritt es auf:** Maßstab → Kreis auf einer
schräg fotografierten Holzscheibe mit Brandkante (Einkaufswagen-Chip). **Folgen:** Um die Oberseite liegt ein dunkler
Rand aus Seitenkante, Brandkante und Schatten, unten bis 20 px breit, oben kaum sichtbar. Das Einrasten nahm die
häufigere Kantenrichtung, hier Rand → Hintergrund; dieser Umriss ist nicht rund, der Kreis lag unten und rechts
außerhalb der Scheibe, der Durchmesser war 1,5 % zu groß. **Lösung:** Je Strahl wird geprüft, ob vor der Außenkante ein
deutlich dunkleres Band liegt; dann gilt seine Innenkante (Oberseite → Rand). Helle Maserung oder Schrift bestehen
die Prüfung nicht.

## „Ruhige Linien“: kleine Kreise schrumpfen oder verschwinden – ✅ behoben
**Ort:** `src/renderer/processing.js` (`cleanLines`). **So tritt es auf:** Modus Linien → „Ruhige Linien“ mit
starkem „Linien glätten“, im Bild kleine geschlossene Linien (Kreise, Innenräume von Buchstaben). **Folgen:** Das
Glätten zieht geschlossene Linien nach innen; bei 8 px Glättung wurde ein Kreis mit 6 px Radius auf 2,5 px
zusammengezogen. War das Glättungsfenster länger als die Linie, wurde zusätzlich der Punktindex negativ, die
Koordinaten wurden `NaN` und die Linie verschwand ganz. **Lösung:** Die Glättung geschlossener Linien und von
Schlaufen, die an einer anderen Linie hängen (Bogen im „P“), ist auf ein Zwölftel ihrer Länge begrenzt (Kreise
werden höchstens rund 13 % kleiner); das Fenster ist damit immer kürzer als die Linie.
Offene Linien und große geschlossene Linien bleiben unverändert.

## Review von Zeichenstilen, G-Code und Filtern (vor der Veröffentlichung) – ✅ behoben
1. **Maschinenwerte zurückgesetzt** (`app.js`, `keepGcode`). **So tritt es auf:** eigenes Preset oder Historie-Eintrag ohne
   `gc…`-Werte laden. **Folgen:** S-Wert, Leistung und Nullpunkt sprangen auf die Standardwerte; bei `$30=255` lief der
   Laser mit voller Leistung. **Lösung:** Fehlende Werte kommen aus den aktuellen Einstellungen.
2. **Eigene Ebenenwerte trafen die falsche Ebene** (`gcode.js`, `layerSettings`). **So tritt es auf:** „Ton 1/4“ auf
   0 Durchgänge, dann nur noch eine Ebene. **Folgen:** leerer G-Code, Liste und Zurücksetzen ausgeblendet. **Lösung:**
   Werte hängen am Namen der Ebene; eine einzelne Ebene mit eigenen Werten bleibt sichtbar.
3. **Weiße Farbflächen wurden gelasert** (`gcode.js`). **So tritt es auf:** Modus Farben mit Hintergrund, Export als G-Code.
   **Folgen:** Der Laser fuhr auch die weißen Flächen mit voller Leistung ab. **Lösung:** Fast weiße Flächen haben
   0 Durchgänge, Graustufen-Ebenen bekommen ihren Anteil der Leistung.
4. **„Einzelner Punkt“ zu kurz** (`art.js`). **So tritt es auf:** Stil „Punkte (Stippling)“ mit Punktform „einzelner Punkt“.
   **Folgen:** Wege um 0,002 mm, es wurde nichts graviert. **Lösung:** 0,1 mm.
5. **Ausgeblendete SVG-Teile wurden gezeichnet** (`svg-geo.js`). **So tritt es auf:** „SVG-Zeichnung“ mit einer Datei, in der
   Teile über `display`, `opacity` oder `visibility` ausgeblendet sind, auch über Gruppen, Stil oder Klasse. **Folgen:**
   Unsichtbare Hilfslinien und Ebenen wurden mitgelasert. **Lösung:** berechnete Werte aller Gruppen darum prüfen.
6. **Stil am Wurzelelement ging verloren** (`svg-geo.js`). **So tritt es auf:** „SVG-Zeichnung“ mit Farbe und Linie im
   `style` des `<svg>`-Elements. **Folgen:** schwarze Fläche statt blauer Linie. **Lösung:** Nur die Lage wird überschrieben.
7. **Füllregel nicht beachtet** (`linework.js`, `hatch`). **So tritt es auf:** „SVG-Zeichnung“ mit Flächen aus überlappenden
   Teilpfaden. **Folgen:** Löcher in der Schraffur. **Lösung:** `nonzero`, wenn die Datei nichts anderes angibt.
8. **„Auto“ beim Schwellwert sah die Filter nicht** (`app.js`). **So tritt es auf:** Modus Fläche, Filter einschalten, dann
   „Auto“. **Folgen:** Der Schwellwert passte zum ungefilterten Bild, Flächen liefen zu oder verschwanden. **Lösung:** rechnet
   mit dem gefilterten Bild.
9. **Filter-Vorschau nach „Abbrechen“ veraltet** (`app.js`). **So tritt es auf:** Filterregler ändern und gleich Esc drücken.
   **Folgen:** Die kleine Vorschau zeigte den vorigen Stand. **Lösung:** Sie wird kurz danach neu gerechnet.

## Zweites Review (PR Zeichnung sticken, vor der Veröffentlichung) – ✅ behoben
1. **Maschinenwerte sprangen weiterhin zurück** (`app.js`, `keepGcode`). **So tritt es auf:** Historie-Eintrag oder eigenes
   Preset aus dieser Version laden, danach wurde „S bei 100 %“ geändert. **Folgen:** Einträge speichern alle G-Code-Werte, auch
   nie eingestellte; aus 255 wurde wieder 1000 und der Laser lief mit voller Leistung. **Lösung:** S-Wert, Lasermodus,
   Nullpunkt und Leerweg gehören zur Maschine und kommen immer aus den aktuellen Einstellungen.
2. **Punkte fehlten oben und an hellen Stellen** (`art.js`, `points`). **So tritt es auf:** Punkt-Stile, „Eine Linie“ und
   „Schlaufenlinie“ mit großem Punktabstand, vor allem mit den Grundwerten für Garn. **Folgen:** Die Fehlerdiffusion brauchte
   hunderte Zeilen Anlauf; helle Bilder blieben oben oder ganz leer. **Lösung:** Schwelle je nach Dichte, bei großem Abstand
   ein gröberes Raster.
3. **Titel der Testvorlage neben dem Werkstück** (`testsheet.js`). **So tritt es auf:** Ausrichtungstest, Höhe unter etwa 25 mm.
   **Folgen:** Der Laser fuhr bis 2 mm über den Rand und den Nullpunkt hinaus. **Lösung:** Schrift wird kleiner oder entfällt.
4. **Leeres Zahlenfeld galt als 0** (`app.js`, `bindControls`). **So tritt es auf:** G-Code-Leistung oder Durchgänge zum
   Schneiden löschen, um neu zu tippen. **Folgen:** 0 % Leistung bzw. keine Schnittlinie im G-Code. **Lösung:** Leere Felder
   ändern nichts und zeigen beim Verlassen wieder den geltenden Wert.
5. **Sehr bunte Farbkarte ohne Wirkung und Meldung** (`art.js`, `encodeMap`). **So tritt es auf:** Farbkarte, in der keine Farbe
   0,3 % der Fläche erreicht. **Folgen:** Fehler im Hintergrund, die Karte fehlte. **Lösung:** Die häufigste Farbe zählt immer,
   andere Fehler werden gemeldet.
6. **„Angepasst“ nach „Abbrechen“ veraltet** (`app.js`, `refreshLook`). **So tritt es auf:** Esc, während die Ansicht rechnet.
   **Folgen:** altes oder leeres Bild bis zum Wechsel der Ansicht. **Lösung:** Sie wird kurz danach neu gerechnet.
7. **„SVG-Zeichnung“ kombiniert leicht verschoben** (`art.js`, `render`). **So tritt es auf:** zusammen mit anderen Stilen.
   **Folgen:** Versatz um einen halben Bildpunkt gegenüber dem Stil allein. **Lösung:** gleiche Umrechnung für beide Fälle.

## Review der neuen Filter (PR #95, vor der Veröffentlichung) – ✅ behoben
1. **Pipette traf dünne Linien nicht** (`app.js`, `filterInput`). **So tritt es auf:** „Farbe ersetzen“, Pipette auf eine
   Karolinie im großen Foto. **Folgen:** Gelesen wurde die kleine Vorschau, die Linie war dort mit Papier gemischt; ersetzt
   wurde das Papier. **Lösung:** liest das Bild in voller Größe, vorgeschaltete Filter rechnet der Worker.
2. **Farbe landete beim falschen Filter** (`app.js`, `syncFilterUi`). **So tritt es auf:** Pipette scharf, dann die Filterliste
   ändern und ins Original klicken. **Folgen:** falscher Filter geändert oder Fehler im Hintergrund. **Lösung:** Jede Änderung
   der Liste schaltet die Pipette ab.
3. **„Farbstich entfernen“ erzeugte einen neuen** (`filters.js`, `autoLevels`). **So tritt es auf:** ein Farbkanal mit sehr
   wenig Umfang. **Folgen:** Nur die anderen wurden gestreckt, Dunkles wurde z. B. grün. **Lösung:** gemeinsame Entscheidung.
4. **Vergilbtes Dokument mit wenig Text wurde fleckig** (`app.js`, Vorlage). **So tritt es auf:** Tinte auf weniger als 2 % der
   Seite. **Folgen:** Der Schwarzpunkt lag im Papierton. **Lösung:** schneidet nur noch 0,2 % ab.
5. **Vorschau und Ergebnis ungleich bei freigestellten Bildern** (`filters.js`). **So tritt es auf:** weiche Maskenränder mit
   Auto-Tonwerten oder Lokalem Kontrast; „Tusche“ bei dunklem Motiv vor dunklem Grund. **Folgen:** anderer Kontrast, Kontur
   nur in der Vorschau. **Lösung:** Ränder zählen nicht mit, Tusche rechnet mit weißem Hintergrund.
6. **Kleineres:** „Lokaler Kontrast“ änderte auch bei Stärke 1 das Bild; „Größe“ bei „Hintergrund ausgleichen“ reagierte nur
   auf jeden vierten Schritt; „Flächen glätten“ brauchte bei Farbbildern dreimal so viel Speicher wie nötig.

## Review von „Striche folgen der Form“ und KI-Umrissen (PR #94, vor der Veröffentlichung) – ✅ behoben
1. **Freie Striche liefen auf ebenen Flächen waagerecht** (`art.js`, `strokes`). **So tritt es auf:** Wanderlinien und ähnliche
   Stile mit „Striche folgen der Form“, Bild mit Wand oder Hintergrund ohne Wölbung. **Folgen:** Ein waagerechtes Linienmuster,
   das niemand eingestellt hat. **Lösung:** Die Form zieht nur so stark, wie ihre Richtung dort deutlich ist.
2. **Eingestellter Winkel ging verloren** (`art.js`, `turner`, `tileAngle`, `field`). **So tritt es auf:** Kurze Striche, Strichraster,
   Kacheln oder Kantenlinien mit „Striche folgen der Form“ auf ebener Fläche. **Folgen:** Alle Striche lagen bei 0° (Kacheln 45°).
   **Lösung:** Dort gilt die eigene Richtung des Stils.
3. **KI-Umrisse „im Stil“ ohne Wirkung bei der SVG-Zeichnung** (`art.js`, `render`). **So tritt es auf:** SVG-Zeichnung allein mit
   „im Stil der Zeichnung“. **Folgen:** Das Modell wurde geladen und gerechnet, zu sehen war nichts. **Lösung:** Die Umrisse
   werden dort immer eine eigene Ebene.
4. **Tiefenkarte umsonst gerechnet** (`app.js`, `artFormOn`). **So tritt es auf:** Farbkarte mit wenigen Farben, auf einem
   unbenutzten Platz steht noch ein Stil mit Strichrichtung. **Folgen:** Download (99 MB) und Rechenzeit ohne Wirkung.
   **Lösung:** Es zählen nur Stile, die wirklich gezeichnet werden (`Art.usedStyles`).

## „Eine Linie“ mit langen Querstrichen – ✅ behoben

**Ort:** `src/renderer/art.js` (`route`)

**So tritt es auf:** Modus Zeichnung, Stil „Eine Linie“ (auch „Schlaufenlinie“) bei einem Foto mit großen hellen Flächen.
Entkreuzen allein (2-opt) bleibt in Anordnungen stecken, in denen zwei weit entfernte Punkte verbunden sind.

**Folgen:** Einzelne gerade Striche quer durchs Bild, oft mitten durchs Gesicht. Im Test bis 36 mm (Foto) bzw. 82 mm
(Testbild) bei 100 mm Breite.

**Lösung:** Danach folgen Lin-Kernighan-Schritte, beginnend bei den längsten Strichen. Längster Strich in denselben Tests
unter 8 mm, die Linie ist insgesamt 2–3 % kürzer; die Rechenzeit steigt um weniger als eine Sekunde.

## Schreibfehler beim Download wurden nicht abgefangen – ✅ behoben

**Ort:** `src/main/download.js` (`downloadFileInner`, vorher in `models.js`)

**So tritt es auf:** Die Platte läuft voll oder der Zielordner ist nicht beschreibbar, während ein KI-Modell geladen wird
(aus dem Code abgeleitet, nicht nachgestellt).

**Folgen:** Der Fehler des Schreibstroms hatte keinen Empfänger und landete als unbehandelte Ausnahme im Hauptprozess. Wartete
der Download gerade auf den Strom, endete er nie, und jeder weitere Versuch für dieselbe Datei hing mit.

**Lösung:** Geschrieben wird über ein Datei-Handle; Schreibfehler brechen den Download mit einer normalen Meldung ab.

## Review der zusätzlichen Schriften – ✅ behoben

**Ort:** `src/renderer/app.js` (`runProcess`, `artFonts`, `loadTestFont`, `setFontStatus`), `src/main/fonts.js`, `src/main/download.js`

1. **Endlose Neuberechnung:** Fehlte der letzten Zeichnung eine Schrift, die inzwischen geladen war, und scheiterte der
   nächste Durchlauf (z. B. Modell nicht ladbar), startete er sich immer wieder selbst, jedes Mal mit Fehlermeldung.
   Neu gezeichnet wird jetzt nur noch nach einem neuen Ergebnis.
2. **Schriften verdeckter Bereiche:** Bei „nach Farbkarte“ wurden auch Schriften von Bereichen geladen, die die aktuelle
   Karte gar nicht hat. Jetzt zählen nur die gezeichneten Stile.
3. **Testvorlagen:** Eine gescheiterte Schrift wurde nach einem Wechsel zur mitgelieferten und zurück nicht noch einmal
   geladen. Jetzt gibt es je Auswahl einen neuen Versuch.
4. **Hängende Verbindung:** Die Zeichnung wartete bis zu zwei Minuten (60 s je Quelle), nach „Abbrechen“ bei der nächsten
   Einstellung erneut. Jetzt sind es 8 s je Quelle, und ein Abbruch von Hand zählt als Fehlversuch.
5. **Beschädigte Schriftdatei:** Eine leere oder abgeschnittene Datei galt als installiert, die Schrift ließ sich erst nach
   „Entfernen“ wieder nutzen. Jetzt wird sie beim Lesen per SHA-256 geprüft und bei Bedarf neu geladen.
6. **Offene Verbindung nach Schreibfehler:** Der Download wurde gemeldet, aber nicht beendet; betraf auch KI-Modelle. Jetzt
   wird die Verbindung bei jedem Fehler geschlossen.
7. **Veralteter Stand bei PC und Handy:** Am einen Gerät geladene oder entfernte Schriften zeigte das andere erst nach einem
   Neustart. Jetzt bekommen beide die Änderung sofort, eine Zeichnung ohne ihre Schrift wird neu gezeichnet.

## Geprüft, kein Problem

- **Verarbeitungs-Worker:** Nach `Pipeline.cancel()` mit `worker = null` erzeugt `call()` ihn
  beim nächsten Durchlauf neu (`app.js:737`).
- **Esc:** Es gibt keinen weiteren Escape-Handler und keine `<dialog>`-Elemente, also keinen Konflikt.
- **Zwischengespeicherte Ergebnisse:** Abgebrochene Aufträge werden im `catch` wieder entfernt und
  bleiben nicht hängen. `isCancelled` erkennt die IPC-Meldung über `/cancelled$/`.
- **Abgebrochener Download:** Die `.part`-Datei wird gelöscht, die `downloads`-Map in `finally`
  aufgeräumt; ein erneuter Download ist möglich.
- **BMP/PNG mit Umrisslinie:** Die Bit-Konvention (1 = schwarz) passt zu `bmp1bit` und `resultCanvas`.
- **Vektorisierung nach Abbruch (seit 37bcfcb):** Der beendete Prozess wird abgekoppelt, neue
  Aufträge gehen an einen neuen Prozess; kein doppeltes Ablehnen, `next()` arbeitet korrekt.
- **KI-Prozess nach Abbruch:** Der beendete Prozess löst über `exit` keine Ablehnungen mehr aus,
  `trim`/`drop` laufen nicht ins Leere.
- **Umrisslinie in PNG/JPG/BMP, Historien-Vorschau, Drag-Symbol:** Lage und Größe stimmen mit dem
  SVG überein (außer im Sonderfall Nr. 13).
