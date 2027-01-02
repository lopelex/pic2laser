# Pic2Laser – Funktionen

Pic2Laser wandelt Bilder in Laser-Vorlagen für LightBurn um: Schwarz-Weiß-SVGs (Vektor) und
optional Rasterbilder (PNG, JPG, BMP) – in der richtigen Größe in mm und mit DPI. Der Modus
„Farben“ zerlegt Bilder in Farbflächen mit einer SVG-Ebene je Farbe (Stickerei, mehrfarbige Gravur).
Alle KI-Funktionen laufen lokal und offline.

---

## Bild laden & Vorschau

- **Bild laden:** Drag & Drop ins Fenster, Datei-Dialog („Bild öffnen…“, Strg/Cmd+O) oder
  Einfügen aus der Zwischenablage (Strg/Cmd+V). Formate: PNG, JPG, WebP, BMP, GIF, AVIF, ICO, SVG.
  SVG wird im Browser gerendert (ohne Skripte) und auf 3000 px an der längeren Seite gerastert,
  Transparenz bleibt erhalten; steht die Breite in mm, cm oder Zoll in der Datei, wird sie als
  Ausgabebreite übernommen.
- **Kamera:** „Kamera…“ (Strg/Cmd+K) öffnet einen Dialog mit Live-Vorschau der Webcam; „Aufnehmen“
  (oder Leertaste) übernimmt das Bild in voller Kameraauflösung verlustfrei als PNG als Originalbild.
  Bei mehreren Kameras lässt sich die Kamera wählen, die Auswahl bleibt gespeichert.
- **Vorschau:** Original und Ergebnis nebeneinander oder einzeln, aktualisiert sich bei jeder
  Änderung automatisch. *Angepasst* zeigt das Bild nach Freistellen, Filtern, Bildanpassung und Gesichtern in Farbe (Relief: die
  graue Tiefenkarte; Linien (KI): das Bild vor der KI, ohne Bildanpassung; gerechnet nur, solange
  die Ansicht offen ist), *Überlagert* das Ergebnis über dem blassen Original (Multiplizieren, Rand der Umrisslinie
  eingerechnet; statt der Stichvorschau liegen dort die Flächen).
- **Zoom:** Mausrad zoomt stufenlos (50–1600 %) auf die Mausposition; Trackpad: Pinch zoomt,
  zwei Finger verschieben. Knöpfe + / − / Einpassen.
- **Verschieben:** In Original und Ergebnis mit gedrückter linker (oder mittlerer) Maustaste.
  Beide Ansichten laufen synchron.
- **Statuszeile:** Pixelgröße, Endgröße in mm, DPI, SVG-Größe und Rechenzeit.
- **Info im Ergebnisfeld:** welche Dateien beim Herausziehen (Strg/Cmd + Ziehen) mitkommen, Größe in mm, DPI.

## Modi

| Modus | Wofür | Ergebnis |
|---|---|---|
| **Fläche** | Logos, Schrift, Silhouetten, Grafiken | Schwellwert + Vektorisierung (Potrace) → gefüllte Vektorpfade |
| **Linien** | Strichzeichnungen | KI-Strichzeichnung (wählbares Modell, s. u.) oder Kantenerkennung (Canny) → Linien als Vektor |
| **Foto** | Fotogravur | Dithering: Floyd-Steinberg, Atkinson, Jarvis, Stucki, Bayer 8×8 oder Schwellwert |
| **Zeichnung** | Fotos und SVG-Dateien als Linienkunst | 43 Zeichenstile → offene Vektorlinien, eine oder mehrere Ebenen; auch zum Sticken |
| **Farben** | Farbige Logos, Grafiken, Stickvorlagen | Farbreduktion (k-Means in Lab) → je Farbe eine vektorisierte Ebene, größte Fläche unten |
| **Relief** | 3D-Reliefgravur in Holz | KI-Tiefenkarte (Depth Anything V2) als Graustufenbild – hell = erhaben, dunkel = tief |

### Modus Zeichnung

- **Freie Striche:** Wanderlinien, Labyrinth, Kantenstriche, Kästchen und Ovale, Bogenstriche, Fließende Kurven,
  Kringel, Lange Schwünge, Wirbelstriche, Wellenstriche, Blütenstriche, Künstlerskizze.
- **Schraffur:** Schraffur in Lagen, Wellenzeilen (auch Zickzack, Sägezahn, Schlaufen), Schlaufenzeilen, Zickzackzeilen,
  Wellen (klassisch).
- **Gleichmäßige Linien:** Fingerabdruck, Strömung, Kantenlinien, Blütenringe.
- **Spiralen:** Wellenspirale, Schlaufenspirale, Zickzackspirale.
- **Raster:** Halbtonraster, Buchstabenzeilen (eigener Text), Strichraster.
- **Punkte:** Punkte (Stippling), Kurze Striche, Buchstaben, Formen, Blütenteppich, Quadratmosaik, Zellen,
  Dreiecksnetz, Verästelung, Eine Linie, Schlaufenlinie.
- **Schraffierte Kacheln:** Steine, Dreiecke, Rechtecke, Bildbereiche.
- **Vorlage:** SVG-Zeichnung.

- **Grundlage** ist eine Karte der Dunkelheit (höchstens 1400 px lang), auf Wunsch mit gestrecktem Kontrast. Freigestellter
  Hintergrund und radierte Stellen bleiben leer. Gleiche Einstellungen und gleicher Zufallswert ergeben dieselbe Zeichnung.
- **Regler je Stil** (`STYLES` in `art.js`) in mm; gespeichert wird nur, was von den Vorgaben abweicht (`artParams`).
- **Stile kombinieren:** übereinander (bis zu drei), nach Helligkeit (Grenzen bei 62 % und 30 % Dunkelheit) oder nach
  Farbkarte (bis zu sechs Farben, größte Fläche zuerst; gilt je Bild).
- **Ebenen nach Helligkeit** (1–6): Linien werden dort geteilt, wo sich der Ton ändert; sehr kurze Stücke bleiben beim Nachbarn.
- **Ebenenfarben** sind LightBurn-Farben ohne Rot, weil Rot der Umrisslinie gehört. Die Motivkontur ist die letzte Ebene.
  Rasterexporte und Historien-Vorschau zeigen alles schwarz. Beim Vereinigen wird die Zeichnung zu einer Ebene.
- **Linien werden geordnet** (kurze Leerwege) und auf 0,02 mm vereinfacht.
- **Schriften der Buchstaben-Stile:** mitgelieferte Strichschrift (Großbuchstaben) oder eine geladene (siehe
  [Schriften](#schriften)). Die Zeichen werden waagerecht nach ihren Linien zentriert und behalten eine gemeinsame Grundlinie;
  ist das breiteste oder höchste Zeichen größer als sein Feld, werden alle gleichmäßig kleiner.
- **SVG-Zeichnung:** `svg-geo.js` löst Stile, Transformationen und `<use>` im Browser auf (ohne Skripte und fremde
  Inhalte). Deckende Formen, auch weiße, verdecken, was darunter liegt. Nicht übernommen: Text, Bilder, Masken, Beschnitt.
- **Wellen (klassisch)** ist der frühere Modus Wellen: Sinuswellen-Schattierung in WebAssembly, dunkel = dichte Wellen. Intern
  bleibt es `mode: 'sine'` mit den `sine…`-Einstellungen, nur die Oberfläche führt es als Stil der Zeichnung. Presets, Historie
  und Ergebnisse ändern sich dadurch nicht. Nicht mit anderen Stilen kombinierbar.
- **Eine Linie, Schlaufenlinie:** kurzer Weg durch alle Punkte – Ketten aus kurzen Verbindungen, dann Entkreuzen (2-opt) und
  Lin-Kernighan-Schritte, die auch einzelne lange Querstriche auflösen.
- **Grundwerte für Laser | Garn** (`artUse`): `GARN` in `art.js` enthält je Stil gröbere Vorgaben (z. B. Wellenzeilen 1,4 mm
  Abstand und 0,9 Wellen/mm). Eigene Werte liegen getrennt unter `artParams['<Stil>:garn']`. Der Umschalter Lasern | Sticken
  über den Presets und der Wechsel in den Modus setzen `artUse`; die Strichbreite wechselt zwischen 0,15 und 0,4 mm, solange sie
  auf der Vorgabe steht. *Ebenen nach Helligkeit* wechselt bei Garn erst nach 8 mm statt 1 mm.
- **Stickdatei:** je Ebene offene Linien in einer Garnfarbe (`thread`): einzelne Ebene schwarz, Tonebenen, Helligkeitsbereiche
  und übereinanderliegende Stile Schwarz bis Hellgrau, Farbkarte und SVG-Zeichnung mit ihren eigenen Farben. Stile aus lauter
  Einzelteilen (`GARN_BAD`) bekommen einen Hinweis. Handeinstellungen hängen am Namen der Ebene (`art:…`).
- **Striche folgen der Form (KI)** (`artForm`): *um die Form herum* (das Gefälle der Tiefe hinab, wie Reifen um ein Fass) oder
  *an der Form entlang* (auf gleicher Tiefe). Grundlage ist die Tiefenkarte von Depth Anything V2 Small (518 px, derselbe
  Zwischenspeicher wie beim Relief), gerechnet aus dem Bild **vor** den Filtern. Gilt für die 16 Stile mit Strichrichtung
  (`FORM` in `art.js`): Wanderlinien, Kantenstriche, Bogenstriche, Fließende Kurven, Kringel, Lange Schwünge, Künstlerskizze
  (Schattenstriche, Gekritzel), Schraffur in Lagen, Kantenlinien, Strichraster, Kurze Striche, Quadratmosaik und die vier
  Kacheln. Sie ersetzt dort Winkel und Ausrichtung; bei anderen Stilen ist das Feld ausgeblendet, und es wird keine
  Tiefenkarte gerechnet. Wo die Fläche eben zum Betrachter steht, gelten die Umgebung und die
  eigene Richtung des Stils; freie Striche laufen dort wie ohne Form.
- **KI-Umrisse** (`artLines`): dieselben Modelle wie im Modus Linien (höchstens 1024 px, je nach Leistungsstufe), gerechnet aus dem
  gefilterten und freigestellten Bild; zu jedem Stil und jeder Kombination. Einbau (`artLinesUse`):
  - *als eigene Ebene* „KI-Umrisse“ (Garn schwarz): Mittellinien der Striche, breite dunkle Flächen wie Haare oder Pupillen als
    Rand. **Menge der Umrisse** legt fest, wie schwache Linien noch zählen, **Kürzester Umriss** die Mindestlänge in mm. Die
    Künstlerskizze lässt dann ihre eigenen Umrisse weg.
  - *im Stil der Zeichnung*: das Bild wird an den Umrissen dunkler, der Stil zeichnet sie mit seinen Strichen oder Punkten.
    Steht die SVG-Zeichnung allein, sind die Umrisse immer eine eigene Ebene (sie richtet sich nicht nach der Helligkeit).
- Scheitert ein Download oder eine KI-Berechnung, entsteht die Zeichnung ohne Umrisse bzw. ohne Form, mit einem Hinweis.
- Keine Schrifterkennung in diesem Modus.

## Einstellungen

- **Filter** (`filters.js`, Einstellung `filters`: Liste aus `{ t, on, p }`): laufen von oben nach unten, nach Freistellen und
  Aufhellen und vor dem Modus. Hinzufügen, verschieben, verdoppeln, ausschalten, entfernen.
  - *Helligkeit/Kontrast, Belichtung* (±3 Blendenstufen), *Gamma, Tonwertkorrektur* (Schwarzpunkt, Mitteltöne, Weißpunkt),
    *Auto-Tonwerte* (Schwarz-/Weißpunkt aus dem Bild, wahlweise mit Mitteltönen und je Farbkanal gegen Farbstich),
    *Lokaler Kontrast* (CLAHE auf der Helligkeit, 2–16 Felder), *Hintergrund ausgleichen* (teilt durch den geschätzten
    Untergrund, hell oder dunkel, höchstens vierfach aufgehellt), *Farbton/Sättigung, Farbe ersetzen* (Abstand in CIELAB, bei
    bunten Farben zählt die Helligkeit weniger; weicher Übergang), *Graustufen* (Farbfilter Rot/Grün/Blau), *Invertieren, Tonstufen* (2–16), *Schwelle, Weichzeichnen,
    Unscharf maskieren, Median, Flächen glätten* (Domain Transform: glättet unterhalb der Toleranz, Kanten bleiben), *Kanten finden,
    Tusche* (nach XDoG: dunkle Kantenseiten als Linien, dazu Schatten gefüllt).
  - **Vorschau:** kleines Bild im Abschnitt (höchstens 1000 px, eigener Worker, beim Ziehen nur der neueste Stand, nur
    gerechnet, solange der Abschnitt zu sehen ist), Gedrückthalten zeigt den Stand ohne Filter. Die Auswahl zeigt je Filter
    das eigene Bild. Freigestellter Hintergrund ist durchsichtig.
  - **Radien** gelten für 1000 px der längeren Bildseite – Vorschau und großes Bild sehen gleich aus.
  - Aufeinanderfolgende Kennlinien werden zu einer verrechnet, damit keine Tonwerte verloren gehen. Durchsichtige Pixel
    zählen als Weiß und bleiben durchsichtig.
  - **Freigestellte Bilder:** Gefiltert wird vor dem Freistellen. Filter, die das Bild auswerten (`area: true`: Auto-Tonwerte,
    Lokaler Kontrast, Hintergrund ausgleichen, Flächen glätten, Tusche), bekommen deshalb die Maske mit und messen nur im Motiv. Nur
    mit ihnen steht die Maske auch im Schlüssel des Zwischenspeichers.
  - **Pipette bei „Farbe ersetzen“:** liest das Bild, das bei diesem Filter ankommt (`filterInput`, volle Größe, mit vorgeschalteten
    Filtern im Worker), nicht das fertig gefilterte – dort wäre die gesuchte Farbe schon ersetzt.
  - Das gefilterte Bild liegt im Zwischenspeicher; KI-Strichzeichnung und „Glatte Konturen“ rechnen mit ihm. Relief: Filter auf
    die Tiefenkarte. Maske, Gesichts- und Schrifterkennung verwenden das ungefilterte Bild.
- **Bildanpassung:** Helligkeit, Kontrast, Gamma, Weichzeichnen, Schärfen, Invertieren.
  Doppelklick auf einen Regler setzt ihn zurück.
- **Vektorisierung:** Schwellwert (inkl. Automatik per Zauberstab-Knopf/Otsu), Flecken entfernen, Ecken glätten,
  Kurven-Toleranz, Arbeitsauflösung.
- **Linien:** Modell, Detailgrad, Linienschwelle, Linien verstärken (KI) bzw. Empfindlichkeit und
  Linienstärke in mm (Canny). Modelle der KI-Strichzeichnung:
  - *Feine Linien* (Informative Drawings, anime – mitgeliefert): viele Details und Schraffur.
  - *Kräftige Konturen* (Informative Drawings, contour): dicke, geschlossene Umrisse.
  - *Zarte Skizze* (Informative Drawings, opensketch): wenige, leichte Bleistiftstriche.
  - *Tusche-Porträt* (U²-Net Portrait): nur für Gesichter, Haare als Fläche; rechnet fest mit
    512 × 512 px, der Detailgrad ist dann ausgeblendet.
  - *Feine Kanten* (TEED): Kantendetektor, zeichnet auch Strukturen wie Holzmaserung mit.

  Mit „Gesichtszüge hervorheben“ wird jedes Gesicht mit dem gewählten Modell neu gezeichnet;
  die vergrößerte Nachzeichnung von Mund, Nase, Kinn und Wangen nutzt nur *Feine Linien* –
  die anderen Modelle malen dort Hautschattierung, die als Flecken erscheinen würde.
- **Dithering / Relief:** Verfahren, Auflösung in DPI, Tiefen-Detail. Relief: **Tiefenmodell** *Standard*
  (Depth Anything V2 Small, Apache-2.0), *Fein* (Base, ca. 2–3× langsamer) oder *Sehr fein* (Large, ca. 7–9×
  langsamer, 2–3,6 GB RAM); Base und Large stehen unter CC BY-NC 4.0 (nicht kommerziell). Reicht der Speicher
  nicht, wird automatisch das nächstkleinere Modell genommen (`DEPTH_FALLBACK` in app.js). „Weißen Hintergrund transparent“ –
  mit Freistellen gilt die Maske, sonst wird reines Weiß am Bildrand transparent (nur PNG/SVG, JPG/BMP bleiben weiß).
- **Relief – 3D-Ansicht** (`relief3d.js`, WebGL 2 ohne Bibliothek; Knopf im Abschnitt „Relief (3D)“ und im Ergebnis): liegt
  über dem Ergebnis, ändert selbst nichts daran und übernimmt nach jedem Durchlauf die neuen Daten (`state.reliefSrc`). Drehen bis
  ±60° / ±45°, Zoom 0,5–6-fach, verschieben, Pfeiltasten und +/−. Schließt sich mit Radieren, Maß prüfen und Ecken anpassen
  aus; nicht beim Vereinigen.
  - *Gravur*: die Graustufen des Ergebnisses als Platte (Weiß = Oberfläche, Schwarz = Tiefe in mm). Höhengitter mit
    höchstens 640 Punkten an der längeren Seite (Handy 384), gemittelt und leicht geglättet.
  - *Foto*: das Arbeitsbild auf der Tiefenkarte vor der Bildanpassung; von vorn deckungsgleich mit dem Foto.
  - *Hintergrund ergänzen (KI)*: LaMa füllt die Stelle hinter dem Motiv am ganzen Bild (längere Seite 512 px), Depth Anything V2
    Small schätzt die Tiefe des ergänzten Bildes; eine Ausgleichsgerade passt sie an die Umgebung an. Gezeichnet werden zwei Ebenen.
    Motivmaske: Freistellen, sonst automatisch das beste schon geladene Modell (MODNet bei Gesichtern, IS-Net, U²-Net).
    Das Ergebnis liegt im Zwischenspeicher des Bildes; Abbrechen schaltet die Option aus.
  - *Als Original übernehmen* (nur Foto): zeichnet die Ansicht in der Auflösung des Fotos (längere Seite höchstens 2048 px),
    schneidet auf den sichtbaren Inhalt zu (daneben durchsichtig) und lädt sie als neues PNG-Original „… 3D“. Perspektive,
    Restaurierung, KI-Vergrößerung und Gesichtsschatten sind schon enthalten und werden ausgeschaltet. Die Ausgabebreite
    wird im selben Verhältnis geändert wie der Bildausschnitt, der Maßstab bleibt also. In der Historie
    entsteht ein neuer Eintrag. *3D zurück* stellt das vorige Bild samt Breite, Klickpunkten, Strichen und diesen Schaltern wieder
    her, auch über mehrere Übernahmen; andere Einstellungen bleiben.
- **Wellen (klassisch):** Richtung (waagrecht/senkrecht), Linienabstand in mm, Wellenhöhe (in % des Abstands,
  100 % = Nachbarwellen berühren sich), Wellendichte dunkel und hell (Wellen je mm; hell 0 = gerade Linie),
  Strichbreite (Vorschau und Rasterexporte; im SVG zählt in LightBurn der Laserpunkt), Auflösung in DPI.
  „Kontrast automatisch strecken“ nutzt für hellste und dunkelste Stelle die volle Dichte, „Weiße Flächen
  auslassen“ setzt den Laser auch über rein weißen Stellen im Motiv ab; Lücken und Linienstücke unter
  0,8 mm werden dabei ignoriert. Freigestellter Hintergrund bleibt immer leer (Motiv intern höchstens
  Grauwert 253, Hintergrund 255, ausgelassen wird nur ≥ 253,5). Das SVG enthält offene Linien (`fill="none"`) – in
  LightBurn als **Linie** gravieren. Verfahren nach img2laser (Kyle Larsen, MIT), gerechnet in Rust/WebAssembly.
- **Farben:** *Anzahl Farben* (2–16 oder **Auto**: erhöht die Anzahl, bis fast jedes Pixel durch eine Farbe
  oder eine Mischung zweier Farben erklärt ist – höchstens 10), *Farbpalette* (Bildfarben,
  **Graustufen**: das Bild wird vor der Farbtrennung in Helligkeit nach Rec. 601 umgerechnet, die Ebenen
  sind grau und heißen nach ihrer Schwärze, „Grau 60 %“ = Anteil der Laserleistung; Umfärben rechnet die neue
  Farbe ebenfalls in Grau um; oder
  **Brother-Garne**: jede Farbe rastet auf das nächste der 61 PES-Standardgarne ein, gleiche Garne werden
  zusammengeführt; Farbwerte auf dem Bildschirm nur Näherung), *Kanten glätten* (Mehrheitsfilter, mm),
  *Kleinste Fläche* (mm² – kleinere Flächen gehen in der Nachbarfarbe auf, auch kleine Lücken),
  *Überlappung* (mm – untere Ebenen reichen unter die oberen, gegen Lücken durch Stoffverzug; Stickerei
  0,2–0,4 mm) und *Hintergrundfarbe weglassen* (die Farbe, die am Bildrand überwiegt, wird nur dort
  entfernt, wo sie mit dem Rand verbunden ist – weiße Schrift im Logo bleibt). *Pixel-Look* rastert das
  Ergebnis der Farbtrennung (nach Glätten und Kleinster Fläche) auf ein Raster quadratischer Felder mit
  *Pixelgröße* in mm (gebrochene Pixelbreiten erlaubt, damit das mm-Maß genau stimmt; Randfelder werden
  beschnitten). Jedes Feld bekommt die überwiegende Farbe, bei Gleichstand gewinnt eine Farbe vor „leer“.
  Die Pfade entstehen direkt aus dem Raster (`Colors.pixelate`/`pixelPath`), ohne Potrace: ohne *Fuge*
  als Umriss der zusammenhängenden Felder je Farbe (exakt gerade Kanten, Löcher als Gegenpfad, nur
  diagonal berührende Felder bleiben getrennt), mit Fuge als einzelne Quadrate, ringsum um die halbe Fuge
  eingerückt (höchstens 90 % der Feldgröße). *Überlappung* wirkt nur ohne Fuge: Kanten zu Feldern einer
  höheren Ebene rücken um das Maß nach außen (höchstens eine halbe Feldgröße). Die Motivkontur rastet mit ein:
  ein Feld wird Kontur, wenn sie darin mindestens halb so viel abdeckt wie eine mittig durchlaufende Linie –
  sie hat Vorrang vor den Farben und liegt als eigene Ebene obenauf, die Farben sparen diese Felder aus.
  Farben, die kein Feld gewinnen, bleiben mit 0 % in der Farbliste (ohne Pfad). Wechsel zwischen Graustufen
  und einer Farbpalette verwirft die Farbbearbeitungen (sie hängen an den Farben der jeweiligen Trennung). Gerechnet wird mit den
  Farben nach der Bildanpassung (Weichzeichnen, Schärfen, Helligkeit, Kontrast, Gamma je Kanal);
  transparente und freigestellte Bereiche bleiben leer.
  - Kantenglättung und JPEG-Farbsäume erzeugen Mischfarben; schmale Säume, die zwischen zwei anderen
    Farben liegen (Gerade in RGB oder Lab), werden aufgelöst und nicht als eigene Farbe ausgegeben.
  - **Ebenenliste** (unten → oben = Reihenfolge im SVG bzw. Stickreihenfolge): Häkchen = Farbe ausgeben,
    Farbfeld = Farbe ändern (bei Garnpalette rastet sie auf das nächste Garn ein), ⇢ = mit einer
    anderen Farbe zusammenführen, ↺ = Änderungen dieser Farbe zurücknehmen. Die Änderungen gelten nur
    für das Bild (`colorEdits`, nicht in Presets) und hängen an der ursprünglichen Bildfarbe – sie
    bleiben beim Verstellen der Regler erhalten, solange die Farbe ähnlich bleibt (ΔE < 12).
  - **Eigener Farbwähler** (`ColorPop` in `app.js`, nur in der App): Electron zeigt für
    `<input type="color">` den Farbwähler von Chromium, dessen Pipette `OpenEyeDropper` braucht – das setzt
    Electron nicht um, der Knopf tat nichts. Ein Klick auf ein Farbfeld wird deshalb abgefangen
    (`preventDefault` in der Capture-Phase) und öffnet einen eigenen Wähler (HSV-Fläche, Farbton, R/G/B,
    Hex). Er übergibt die Farbe beim Schließen per `input` + `change` ans Farbfeld, die vorhandenen
    Handler bleiben gleich. Im Browser bleibt der eingebaute Wähler, dort funktioniert seine Pipette.
  - **Pipette und Lupe** (`Eyedrop`, `eyedropSample`, `showLoupe`): Die Pipette des Farbwählers schaltet
    `Eyedrop.target` scharf, der nächste Klick ins Original setzt das Farbfeld. Gelesen wird das echte Bild
    (`state.lastViewBase`, sonst das Original), nicht die Vorschau mit Schraffur und Rahmen; die Farbe ist
    das Mittel der deckenden Pixel im 3×3-Feld. Ohne Pipette markiert ein Klick ins Original (Modus
    Farben) die Ebene, deren ursprüngliche Farbe (`from` und zusammengeführte) im Lab-Raum am nächsten
    liegt (Graustufen: nur L). Vorrang: scharfe Pipette > Klickpunkte fürs Freistellen > Farbe zeigen.
    Esc oder Rechtsklick brechen ab. Die Lupe (11 × 11 Pixel, 12-fach) erscheint nur mit der Maus.
  - Vektorisierung je Farbe mit Potrace (Regler unter „Vektorisierung“, auch „Formen begradigen“),
    alle Ebenen in einem Auftrag. Rasterexporte zeigen genau die vektorisierten Flächen (BMP 24 Bit).
  - „Vereinigen“ mit einem Farb-Ergebnis (als aktuelles Ergebnis oder als Historie-Eintrag): siehe Historie.
  - Schrift & Logos: Jedes zusammenhängende Teil (Buchstabe, Ziffer, Logo-Element) bekommt eine
    einheitliche Farbe (Mittel der Hälfte seiner Pixel, die sich am stärksten vom angrenzenden Grund
    abheben – der Kern der Striche); ähnliche Farben eines Blocks werden zusammengefasst, rote Zahlen
    neben einem schwarzen Logo-Symbol bleiben also rot. Im schmalen Saum bekommen nur Kantenpixel
    (Mischung aus Schrift- und Grundfarbe) die Farbe des direkt angrenzenden Grundes; andere Farben im
    Saum (z. B. ein weißer Streifen zwischen Kontur und Linie, das Innere einer „8“) bleiben. Diese Pixel behalten beim
    Glätten und beim Entfernen von Kleinstflächen ihre Farbe. Bei automatischer Farbanzahl bekommt
    jede Schriftfarbe eine eigene Farbe (ΔE > 10 zu allen anderen), und eine Farbe, die überwiegend
    aus Schrift besteht, gilt nie als Kantenmischung.
  - Gesichtszüge hervorheben wirkt auf die Helligkeit (Änderung gleich auf R, G, B – Farbton bleibt).
  - Motivkontur: eigene schwarze Ebene „Motivkontur“ ganz oben; die Farbflächen sparen den Ring aus.
- **Formen verbessern** (Abschnitt unter „Vektorisierung“). Mit „Schrift & Logos“ wählbar:
  *Reihenfolge* nach der Schrift-/Logoerkennung (Standard: die Verbesserungen gelten auch für die
  erkannte Schrift – sie wird aus dem KI-vergrößerten Bild gerechnet, mitbegradigt bzw. bei „Ruhige
  Linien“ mitgeglättet) oder davor (die Schriftbereiche samt einbezogener Logo-Elemente bleiben so,
  wie die Schrifterkennung sie zeichnet).
  - *Formen begradigen* (Fläche und Linien): Kanten, die innerhalb der Toleranz (mm) gerade bzw.
    rund sind, werden zu exakten Geraden, Kreisbögen, Kreisen und Ellipsen, Ecken werden scharf.
    „Winkel einrasten“ richtet fast waagrechte/senkrechte/diagonale Kanten exakt aus (0°/45°/90°)
    und macht fast rechte Winkel zwischen Nachbarkanten exakt rechtwinklig. Was zu keiner
    Grundform passt (feine, unregelmäßige Details), bleibt die Potrace-Kurve. Rasterexporte und
    Vereinigen zeigen dieselben Formen wie das SVG.
  - *Glatte Konturen (KI)* (Fläche): vergrößert Bilder unter 2048 px per Real-ESRGAN (mitgeliefert,
    nur für die Fläche, ohne „KI-Vergrößerung“ einschalten zu müssen) und verwischt die
    Treppenstufen vor dem Schwellwert – runde, ruhige Umrisse statt Zacken bei kleinen Vorlagen.
  - *Ruhige Linien* (Linien): jede Linie wird auf ihre Mittellinie reduziert, Ausläufer und
    kurze Striche entfallen („Kurze Striche entfernen“ in mm), die Mittellinie wird geglättet
    („Linien glätten“ in mm) und mit gleichmäßiger Breite (Median je Strich) neu gezeichnet –
    vor „Linien verstärken“ bzw. der Linienstärke. Kleine geschlossene Linien (Kreise, Innenräume von
    Buchstaben) werden schwächer geglättet, damit sie nicht schrumpfen oder verschwinden.
- **Ausgabegröße:** Breite oder Höhe in mm (Seitenverhältnis bleibt erhalten); Weiß optional
  transparent. Für die **Stickdateien** (PES, DST, EXP, JEF, VP3) gilt die Breite für das gestickte Motiv ohne Rand
  und Hintergrund – die Stiche werden auf genau diese Breite gebracht (Zugausgleich kann bis ca. 0,6 mm
  dazugeben); SVG und Rasterbilder behalten die Bildbreite. Die Größe der Stickdatei steht unter
  „Stickdatei“, die Höhe ergibt sich aus dem Motiv.

## Freistellen (Hintergrund entfernen)

| Methode | Modell | Hinweis |
|---|---|---|
| Motiv – schnell | U²-Net | mitgeliefert |
| Motiv – präzise | IS-Net | Download bei Bedarf |
| Motiv – gut & sparsam | BEN2 Base (int8) | Download; ca. 3 GB RAM, etwa doppelt so schnell wie BiRefNet; bei sauberen Fotos fast gleich gut, bei alten/verrauschten Fotos deutlich schwächer; weicht bei zu wenig Speicher auf IS-Net aus |
| Motiv – beste Qualität | BiRefNet lite | Download; braucht ca. 6,7 GB RAM, weicht sonst automatisch auf BEN2, notfalls IS-Net aus |
| Motiv – Porträt & Haare | MODNet | Download |
| Objekt anklicken – schnell | MobileSAM | Linksklick = Motiv (+), Rechtsklick/Alt+Klick = ausschließen (−) |
| Objekt anklicken – genau | SAM 2.1 Small (Download ca. 180 MB) | wie MobileSAM, genauere Objektgrenzen; erstes Erkennen je Bild einige Sekunden, ca. 0,9 GB RAM |
| Himmel entfernen – schnell | – | Himmel (blau, Wolken, Dunst) vom oberen Bildrand aus, folgt dem Farbverlauf bis zum Horizont und stoppt an harten Kanten; Landschaft, Fahrzeuge und Gebäude bleiben. Toleranz = erlaubter Farbsprung je Pixel, Klickpunkte für Himmel zwischen Ästen oder hinter Scheiben |
| Himmel entfernen – Motiv geschützt | BEN2 Base (int8), Download | wie „Himmel entfernen – schnell“, zusätzlich schützt BEN2 das Hauptmotiv: helle, weiße oder bläuliche Teile von Fahrzeugen, Gebäuden oder Personen werden nie als Himmel entfernt. Ist BEN2 nicht nutzbar, wird der Himmel ohne Schutz entfernt (mit Hinweis) |
| Nach Farbe | – | Hintergrund vom Bildrand aus + zusätzliche Klickpunkte, Farbtoleranz |

- **Maskenschwelle** für die KI-Methoden.
- **Maske verfeinern** (für alle Methoden, auch „Nach Farbe“, „Objekt anklicken“ und „Himmel entfernen“):
  - *Kante verschieben* (−3…+3 mm): Plus lässt einen Rand um das Motiv stehen, Minus schneidet
    Hintergrundreste und Lichtsäume weg.
  - *Kante glätten* (0…3 mm): rundet Zacken und kleine Ausbuchtungen ab, für ruhigere Vektoren.
  - *Flecken entfernen* (0…5 % der Bildfläche): lose, fälschlich erkannte Motivteile.
  - *Löcher füllen* (0…5 % der Bildfläche): Lücken im Motiv; Hintergrund am Bildrand bleibt weg.
  - *Nur das größte Motiv behalten.*
  - Reihenfolge: Flecken → Löcher → Glätten → Kante verschieben. Die neue Kante wird leicht
    kantengeglättet. Rechnet im Verarbeitungs-Worker (2048 × 2048 px: unter 1 s mit allen Optionen);
    die Rohmaske bleibt zwischengespeichert, beim Verstellen wird nur neu verfeinert.
- **Klickpunkte** (Plus/Minus) werden immer gut sichtbar angezeigt; ein Klick auf einen Punkt
  entfernt ihn wieder.
- **Vorschau:** Der entfernte Hintergrund wird rot schraffiert mit Schnittlinie markiert, das
  Original bleibt sichtbar. Optional ausblenden (Schachbrett). Reine Anzeige – ohne Einfluss
  auf das Ergebnis.

## Altes Foto restaurieren

Eigene Checkbox; die Optionen klappen erst auf, wenn sie aktiv ist. Läuft vor allen anderen
Schritten (Arbeitsgröße je nach Rechner 1024–1600 px) oder mit **Reihenfolge „Nach dem
Freistellen“** erst danach: Dann wird aus dem unbearbeiteten Original freigestellt und nur
Gesichter und Kratzer im Motiv werden bearbeitet.

- **Rauschen & Körnung entfernen** (SCUNet).
- **Kratzer & Staub entfernen:** klassische Erkennung dünner Linien und Flecken, Auffüllen per
  KI (LaMa). Augen mit Brauen, Nase und Mund bleiben geschützt. Regler „Empfindlichkeit“.
  **Gesichtsschutz:** *Geschätzt* (Ellipsen aus den 5 Gesichtspunkten) oder *Genau* (Face Parsing,
  nicht kommerziell): die Zonen liegen dann genau auf Augen/Brauen, Nase und Mund; nicht gefundene
  Merkmale fallen auf die Schätzung zurück.
- **Gesichter restaurieren:** Gesicht über 5 Gesichtspunkte (YuNet) ausgerichtet, restauriert und
  mit den Tonwerten des Originals zurückgesetzt. Regler „Stärke“. **Modell:** *RestoreFormer++*
  (Apache-2.0) oder *CodeFormer* (S-Lab License, nicht kommerziell) mit Regler **„Treue zum
  Original“** (niedrig = stärker restauriert, hoch = Person bleibt besser erkennbar; Standard 70 %).
- Die Originalansicht zeigt das restaurierte Bild; darunter steht, was gemacht wurde.

## Verbesserung

- **Verzerrung korrigieren** (`perspective.js`, ohne KI): entzerrt eine schräg fotografierte (flache)
  oder gewölbte Fläche (Zylinder: Etikett auf Flasche/Becher), bevor irgendein anderer Schritt läuft.
  - **Flach:** Homographie aus den vier Ecken auf ein Rechteck. **Gewölbt:** obere und untere Kante
    sind quadratische Kurven durch Ecken und Mittelpunkt (zwei zusätzliche Ziehpunkte); waagrecht
    wird über den Bogen abgewickelt (Bildlage ~ sin(Winkel), Regler **Wölbung** 0–180°), senkrecht
    zwischen den Kurven linear verbunden.
  - **Auf die Fläche zuschneiden** (`perspCrop`, Standard an). Aus: `Perspective.extent` sucht auf einem
    400 × 400-Raster in Flächeneinheiten (bis 3 Flächen weit daneben), welche Punkte im Foto liegen, und
    entzerrt deren umschließendes Rechteck. Flach: Punkte hinter dem Horizont (w ≤ 0) entfallen;
    Zylinder: höchstens bis ±90° um die Mitte. Dafür bis zum 3-Fachen der Originalpixel (max. 36 MP).
  - **Ausgabegröße:** Mittel der gegenüberliegenden Kantenlängen in Bildpixeln, beim Zylinder als
    Bogenlänge (Sehne × Bogen/sin) und mit der Höhe in der Mitte; höchstens 36 MP bzw. das 1,5-Fache
    des Originals. Bilinear abgetastet, Bereiche außerhalb des Fotos bleiben durchsichtig.
  - **Ecken automatisch:** Bild auf 800 px, Abstand jeder Farbe zur Randfarbe (Median), Schwelle nach
    Otsu, größte zusammenhängende Fläche, konvexe Hülle, größtes einbeschriebenes Viereck (muss ≥ 85 %
    der Fläche decken, sonst „nichts erkannt“). Danach je Kante eine Ausgleichsgerade durch die
    Randpunkte (ohne die Eckbereiche) – die Ecken sind die Schnittpunkte, abgerundete Ecken liegen
    also dort, wo sich die Kanten treffen.
  - **Kanten verfeinern** (`refinePerspPoints`, Häkchen „Kanten“ = `state.snapEdges` wie beim Maßstab): Die
    Erkennung läuft auf 800 px; danach werden die Ecken auf dem unveränderten Foto in voller Auflösung
    angepasst (`rawSnapSource`, `makeSnapper().across`): je Seite 20 Proben (t 0,12–0,88), jede sucht
    senkrecht zur Seite die stärkste Kante (Suchweite 0,6 % der Diagonale, mind. 6 px), nur Kanten der
    vorherrschenden Richtung, Ausgleichsgerade mit Ausreißer-Entfernung (2,5 × Median); Ecke = Schnittpunkt
    der beiden Seiten, höchstens 2,5 × Suchweite vom alten Punkt. Zylinder: Seiten links/rechts als Gerade,
    jede Ecke rückt auf ihrer Seite entlang der Seite an die gebogene Kante; die Mitten rücken senkrecht auf
    die Kante (Mittel dreier Proben); nicht selbst angepasste Mitten wandern halb mit den Ecken ihrer Kante
    (wie beim Ziehen), damit sich die Biegung nicht ändert. Testbilder: 3600 × 2700 Ecken vorher ~3 px
    daneben, danach 0,06–0,19 px, ~25 ms; 8000 × 6000 (48 MP) vorher ~7 px, danach 0,2–0,45 px, ~27 ms – es
    liest nur ~80 kleine Fenster, deshalb bewusst im UI-Thread. Beim Loslassen einer Ecke wird nur diese
    angepasst (Suchweite 12 bzw. Touch 20 Bildschirmpunkte), Alt hält es an, eine abgebrochene Geste
    (`pointercancel`) rastet nicht ein. Hinweis im Kasten: `state.perspSnapNote` (gilt nur für diese Punkte;
    Form, Wölbung, Aus/Ein oder „Kanten“ aus löschen ihn).
  - **Ecken anpassen:** Das Original zeigt das unveränderte Bild mit Ziehpunkten, Umriss und
    Hilfslinien (über `Perspective.mapper` gezeichnet). Loslassen setzt `perspPoints`; Klickpunkte
    fürs Freistellen werden dabei verworfen, weil sie zum alten Arbeitsbild gehören. Knopf **Entzerren**
    oben rechts im Original (`togglePerspQuick`): schaltet `perspective` ein und startet das Anpassen; der
    Kasten `#persp-quick-box` nutzt dieselben `data-key`-Regler wie die Seitenleiste (Wölbung, Zuschneiden)
    plus Flach/Gewölbt, Neu erkennen, Aus und Kanten. Lupe (`perspLoupe`) aus dem unveränderten Foto mit
    32 Bildschirmpunkten Ausschnitt (Touch 40): Maus beim Überfahren, Finger beim Ziehen über dem Finger;
    auch knapp außerhalb des Fotos (Ecken dürfen bis 5 % hinaus, außerhalb durchsichtig).
    Ansicht der Werkzeuge (`toolView`): am Handy schalten Entzerren und Maßstab auf „Original“, Maß prüfen und
    Radieren auf „Ergebnis“; beim Beenden kommt die vorige Ansicht zurück (außer man hat selbst umgeschaltet).
    Am Desktop wird nur aus der Ansicht ohne das nötige Bild auf „Geteilt“ gewechselt. Offene Kästen schieben
    das Bild am Handy nach unten (`fitPanesUnderBoxes`, auch nach Ansichtswechsel und Drehen), damit sie keine
    Ecken verdecken. Maß prüfen beendet Ecken anpassen (wie Maßstab und Radieren).
  - Einstellungen: `perspective`, `perspShape` ('flat'/'cylinder'), `perspArc`, `perspCrop`, `perspPoints`
    (je Bild: sechs Punkte als Anteil der Bildgröße – vier Ecken, Mitte oben, Mitte unten; wird nicht
    in Presets gespeichert, wohl aber in der Historie).
- **KI-Vergrößerung 4×** (Real-ESRGAN) für kleine oder unscharfe Bilder – kachelweise.

## Bereiche aufhellen

- **Hauptschalter** *Bereiche aufhellen/abdunkeln* (`lightOn`, Abschnitt zugeklappt, bis er an ist).
  Aus: Striche bleiben gespeichert, wirken aber nicht; laufendes Malen endet.
- **Pinsel im Original:** *Malen* schaltet das Original in einen Mal-Modus (wie *Ecken anpassen*):
  Linke Maustaste bzw. ein Finger malt Striche statt zu verschieben; Mausrad zoomt weiter, die
  mittlere Maustaste verschiebt. Gelb = aufhellen, blau = abdunkeln; ein Kreis zeigt die Pinselgröße.
  *Fertig* oder Esc beendet das Malen, Strg/Cmd+Z bzw. *Rückgängig* nimmt den letzten Strich zurück,
  *Alle löschen* entfernt alle.
- **Wirkung:** Gamma je Pixel – Schwarz und Weiß bleiben, Grautöne verschieben sich (Exponent
  `(1 + 2,2·Stärke_Abdunkeln·dunkel) / (1 + 2,2·Stärke_Aufhellen·hell)`). Die Pinselmaske wird auf höchstens 512 px
  berechnet (innen voll, zum Radius weich auslaufend) und bilinear hochgerechnet. **Weicher Rand**
  (`lightFeather`, 0–100 %, Standard 55 %) ist der Anteil des Radius, über den der Strich ausläuft
  (0 = harte Kante, mindestens ein Rasterfeld Übergang gegen Treppen); er gilt für alle Striche der Art.
  Die Pinselspitze zeigt den vollen Kern als gestrichelten inneren Ring, die Striche über dem Original
  sind entsprechend unscharf. Überlappende Striche
  derselben Art addieren sich nicht (Maximum).
- **Getrennte Einstellungen:** Aufhellen und Abdunkeln haben je eigene **Pinselgröße** (0,5–20 % der
  längeren Bildseite), **Stärke** und **Weicher Rand**; die Seitenleiste zeigt die Regler der unter
  **Pinsel** gewählten Art. Stärke und weicher Rand gelten für alle Striche dieser Art und lassen sich
  nachträglich ändern; Pinselart und -größe gelten für neue Striche und lösen keine Neuberechnung aus.
  Eine Art mit Stärke 0 wirkt nicht (die andere schon).
- Läuft im Pipeline-Worker (`light.js`) nach der Gesichtserkennung und vor dem Modus – wirkt so in allen
  Modi außer Relief, auch auf die Eingabe der KI-Strichzeichnung. Ergebnis zwischengespeichert
  (Schlüssel `light:…` mit Prüfsumme der Striche); KI-Strichzeichnung, Glatte Konturen und Tiefenkarte
  hängen an diesem Schlüssel.
- Einstellungen: `lightOn`, `lightBrushMode`, `lightStrokes` (je Bild: `[{ m: 1 | -1, r, p: [[x, y], …] }]`,
  Anteile der Bildgröße; nicht in Presets, wohl aber in der Historie; wird beim Entzerren verworfen).
  Ein Preset, das die übrigen Pinsel-Einstellungen nicht selbst setzt, lässt sie unverändert (Häkchen bleibt an).
  Pipette und Farbklick im Modus Farben lesen das aufgehellte Bild. Weitere Einstellungen –
  Aufhellen: `lightStrength`, `lightFeather`, `lightBrushSize`; Abdunkeln: `darkStrength`, `darkFeather`,
  `darkBrushSize`.

## Gesichter

- **Schatten im Gesicht aufhellen** (Regler *Aufhellen*, 0–100 %): je erkanntem Gesicht (Ellipse um den
  Gesichtsrahmen) wird die großflächige Helligkeit der Haut geschätzt – stark weichgezeichnet (σ = 6 %
  der Gesichtsbreite) und nur aus Hautpixeln (normierte Faltung). Haut erkennt die App an den
  Farbanteilen der beleuchteten Wangen/Stirn (unabhängig von der Helligkeit) und daran, dass sie nicht
  fast schwarz ist. Liegt die geschätzte Helligkeit unter der beleuchteten Haut (75-%-Quantil),
  wird mit `(Referenz / Helligkeit)^Stärke` (höchstens 3×) multipliziert – auf R, G und B gleich, der
  Farbton bleibt. Feine dunkle Details (Augen, Brauen, Nasenlöcher, Lippenfuge) bleiben dunkel, Haare,
  Bart und Mütze werden kaum mit aufgehellt. Läuft wie der Pinsel vor dem Modus, vor den Pinselstrichen.
  Einstellungen: `faceShadow`, `faceShadowStrength`.
- **Gesichtszüge hervorheben:** Gesichtserkennung (UltraFace), dann lokaler Kontrast für Augen,
  Brauen und Gesamtgesicht. Im Modus Linien wird jedes Gesicht zusätzlich in hoher Auflösung
  nachgezeichnet. Die Verstärkung ist begrenzt: Schwache Konturen (Lippen, Lidfalte) werden
  deutlich betont, ohnehin dunkle Falten und Schatten nur wenig – so entstehen bei faltiger Haut
  keine schwarzen Flecken.
- Erkannte Gesichter werden im Original-Fenster orange gestrichelt umrahmt (wie die Schriftbereiche
  in Blau) – nur in der Vorschau, nie im Ergebnis oder Export.
- **Reihenfolge:** vor dem Freistellen (ganzes Bild) oder danach (nur Gesichter im Motiv).
- **Merkmale finden:** *Geschätzt* (feste Anteile des Gesichtsrahmens) oder *Genau* (Face Parsing,
  BiSeNet, nicht kommerziell): jedes Gesicht wird in Haut, Augen, Brauen, Nase und Lippen zerlegt;
  Mund, Nase, Kinn und Wangen werden genau dort verstärkt bzw. nachgezeichnet.
- Eigene Regler für **Mund, Nase, Kinn und Wangen** (0 = aus). Auf glatter Haut werden Poren
  und Sommersprossen nicht mitverstärkt.

## Schrift & Logos

- **Schrift erkennen und sauber darstellen** (PaddleOCR-Textdetektor): Schriftzüge werden scharf
  und gefüllt dargestellt statt gerastert oder nachgezeichnet. Ersetzt werden nur die Buchstaben
  selbst (Flächen, die ganz im Schriftbereich liegen); der Hintergrund behält seine Darstellung,
  es entsteht kein Kasten. Farbige Schrift mit ähnlicher Helligkeit wie der Grund (z. B. gelb vor
  Wolken) wird über ihre Farbe abgegrenzt und schwarz gezeichnet; deutlich hellere Schrift auf
  dunklem Grund wird hell gezeichnet. Die Farbe gewinnt auch, wenn sie die über die Helligkeit
  gefundenen Buchstaben fast ganz enthält und deutlich weiter entlang der Zeile reicht (farbige
  Schrift vor einem Verlauf, bei der die Helligkeit nur einen Teil der Buchstaben trennt).
- **Modell:** *Standard* (PP-OCRv4, mitgeliefert), *Genauer* (PP-OCRv5 mobil, 5 MB) oder *Beste
  Qualität* (PP-OCRv5 Server, 88 MB, etwa 7-mal langsamer, ca. 1,5 GB Arbeitsspeicher bei 1280 px).
  Die PP-OCRv5-Modelle werden beim ersten Gebrauch geladen.
- Bereiche auf erkannten Gesichtern (häufiger Fehltreffer des Textdetektors) und riesige Schrift
  (Zeile über ein Viertel der Bildhöhe – bleibt auch ohne Sonderbehandlung sauber) werden ignoriert.
  Ausnahme: lange, flache Zeilen (Kern mindestens 3× so breit wie hoch), z. B. der Schriftzug eines
  Logo-Banners, gelten immer als Schrift.
- **Erweitert** (aufklappbar): **Empfindlichkeit** (0–100, Standard 50: Schwelle der Wahrscheinlichkeitskarte
  0,5–0,1 und Mindestsicherheit 0,85–0,25), **Auflösung** (640–2560 px, Standard 1280), **Mehrere Größen
  prüfen** (zusätzlicher Durchlauf in doppelter Auflösung, bis 2560 px; reicht der Speicher dafür nicht,
  bleibt das Ergebnis der normalen Auflösung), **Rahmen um die Schrift** (1–3, Standard 1,5),
  **Zeilen zusammenfassen** (0–2 × Zeilenhöhe, Standard 0,6), **Kleinste Schrifthöhe** (0–5 % der
  Bildhöhe), **Größte Zeilenhöhe** (10–100 %, Standard 25 %, 100 = keine Grenze), **Gesichter
  ausschließen** (Standard an). Die Voreinstellungen entsprechen dem bisherigen Verhalten.
- **Logos einbeziehen:** Grafikelemente, die an dunkle Schrift grenzen (z. B. ein Logo-Symbol),
  werden schrittweise mit übernommen.
- **Schriftstärke** (fetter/feiner). Erkannte Bereiche werden im Original blau markiert.
- **Erkennung** vor dem Freistellen (ganzes Bild) oder danach (Schrift im Hintergrund wird ignoriert).

## Konturen

- **Motivkontur:** dünne Linie innen entlang der Grenze zwischen Motiv und Hintergrund – dort,
  wo beide ineinander verschwimmen (z. B. helle Haut vor hellem Hintergrund). Linienstärke in mm.
  Auch in Wellen (Ring als gefüllte Fläche im SVG, Steppstich in der Stickdatei) und Farben
  (eigene schwarze Ebene).
- **Umrisslinie (Randkontur):** Kontur um das ganze Motiv mit Abstand in mm, „Lücken
  schließen“, optional nur die Umrisslinie ohne Gravur.
  - im SVG als **rote Linie** (eigene Ebene in LightBurn, z. B. zum Ausschneiden)
  - in PNG/JPG/BMP als **schwarze Linie** – mit gleicher Größe und Lage wie das SVG

## Ergebnis radieren

- **Radierer im Ergebnis:** *Radieren* (Abschnitt „Ergebnis radieren“ unter Schrift & Konturen oder der
  Knopf oben rechts in der Ergebnis-Vorschau, dazu ein Kasten `#erase-box` im Ergebnis mit Größe, Rückgängig,
  Alle löschen und Strichzahl; am Handy auf „Ergebnis“) schaltet das Ergebnis in einen Radier-Modus: Linke Maustaste
  bzw. ein Finger radiert statt zu verschieben, Mausrad zoomt weiter, die mittlere Maustaste verschiebt.
  Radierte Stellen sind rot markiert, ein roter Kreis zeigt die **Radiergröße** (0,25–15 % der längeren
  Bildseite, gilt für neue Striche, keine Neuberechnung). *Fertig* oder Esc beendet, Strg/Cmd+Z bzw.
  *Rückgängig* nimmt den letzten Strich zurück, *Alle löschen* entfernt alle. Gedacht für störende Reste
  wie schwarze Kanten oder Flecken vom Hintergrund.
- **Wirkung:** harte Maske in Arbeitsgröße (`eraseMask` im Pipeline-Worker), direkt nach der
  Bildverarbeitung des Modus: Binärbild aus, Graustufen weiß, Relief-Transparenz und Freistell-Alpha 0
  (zählt damit auch für die Umrisslinie als Hintergrund); Motivkontur wird an radierten Stellen ebenfalls
  entfernt. Wellen: radierte Stellen bleiben ohne Wellen. Farben: radierte Pixel gelten als durchsichtig
  (`opaque = 0`) vor der Farbtrennung und werden danach wieder geleert (Glätten und Kleinstflächen füllen
  leere Lücken sonst auf). Hinweis: Potrace verwirft auch Löcher unter `turdSize` – ein winziges radiertes
  Loch in einer schwarzen Fläche kann im SVG zulaufen. SVG, Rasterexporte, Vereinigen und Stickdateien folgen dem Ergebnis.
- **Koordinaten:** Anteile am Ergebnis **ohne** den Rand der Umrisslinie (die Vorschau zeigt ihn mit, die
  Umrechnung berücksichtigt `outline.pad`). Beim Vereinigen mit einem Historie-Eintrag ist Radieren aus
  (andere Maße); während des Radierens zeigt die Vorschau die Flächen statt der Stiche.
- Einstellungen: `eraseStrokes` (je Bild: `[{ r, p: [[x, y], …] }]`; nicht in Presets, wohl aber in der
  Historie; wird beim Entzerren und bei einem neuen Bild verworfen), `eraseBrushSize`.

## Maßstab (Größe nach bekanntem Maß) und Maß prüfen

- **Bedienung:** *Maßstab* (Abschnitt „Ausgabegröße“ oder Knopf oben rechts im Original) schaltet das
  Original in einen Mess-Modus: Linke Maustaste bzw. ein Finger zieht eine Strecke (statt zu verschieben),
  ein Griff an einem Ende verschiebt dieses Ende (Trefferradius 12 px, Touch 22 px), Shift rastet auf
  Vielfache von 45° ein (Länge bleibt). Die Lupe der Pipette zeigt die Umgebung des Zeigers – mit der Maus
  immer, mit Finger oder Stift beim Setzen und Ziehen eines Punkts (`loupe(e, dragging)`), dann über dem Finger
  (sonst verdeckt; oben kein Platz: darunter) und mit größerem Ausschnitt (`loupeSize`: 40 Bildschirmpunkte
  statt 11 Bildpunkte, höchstens 81 Bildpunkte), weil der Finger nicht pixelgenau trifft. Ein Kasten
  oben rechts im Original zeigt die aktuelle Länge und nimmt das Sollmaß (*Skalieren* oder Enter).
  **Kreis** (Umschalter im Kasten, `state.scaleKind` – Werkzeug, nicht in Einstellungen/Presets): drei Klicks auf den Kreisrand, der Umkreis
  (`circleThrough`) liefert den Durchmesser; nach zwei Punkten Vorschau mit dem Zeiger als drittem Punkt,
  Esc verwirft einen angefangenen Kreis. Fast kollineare Punkte (|d| < 2 % der längsten Seite²) gelten
  als „auf einer Linie“ – kein Maß. Gemessen wird in Bildpixeln (Anteile × Bildgröße), damit der Kreis
  auch bei nicht quadratischen Bildern rund bleibt.
  *Fertig* oder Esc beendet; Klickpunkte fürs Freistellen, Pipette, Malen, Radieren und Ecken anpassen
  schließen sich gegenseitig mit dem Maßstab aus. Beim Vereinigen aus (andere Maße).
- **Rechnung:** neue Breite = Breite × Soll ÷ aktuelle Länge (auf 0,01 mm gerundet, 0,1–2000 mm).
  Lasern: aktuelle Länge = Streckenlänge in Pixeln des (entzerrten) Arbeitsbildes × Breite ÷ Bildbreite –
  braucht kein Ergebnis. Sticken (`embFormats`): „Breite“ gilt für das gestickte Motiv, der Stich-Worker
  skaliert mit dem Faktor `f`; aktuelle Länge = Länge in Ergebnis-Pixeln × `emb.mmPerPx` × `embCache.f`.
  Dafür muss das Ergebnis aktuell sein und die Stiche für die aktuelle Breite geplant (`planStitches`);
  solange steht „Länge wird berechnet …“.
- **Anzeige:** die Beschriftung an der Strecke zeigt immer die Länge in der Ausgabe (auch zum reinen
  Nachmessen) und folgt Breitenänderungen und neuen Stichplänen.
- **Einrasten an Kanten** (`makeSnapper`, Häkchen „Kanten“ = `state.snapEdges`, Alt hält es an): Graustufen
  des Ausschnitts per `readGrayFrom` (auf Weiß gelegt). Kreispunkte: Sobel-Betrag im Umkreis (10 bzw.
  16 Bildschirm-Pixel), stärkste Kante mit leichter Bevorzugung der Nähe, Mindeststärke 0,04 und 2,5 × Mittel,
  Unterpixel per Parabel entlang des Gradienten. Strecken-Enden: Profil nur entlang der Strecke (der Anfang
  wird beim Loslassen eingerastet, wenn die Richtung feststeht) – Kante-zu-Kante-Abstand wie mit einem
  Messschieber. Schmale Linien (`src.lineMaxPx`, nur im Ergebnis: bis 12 Pixel der scharfen Kopie, z. B. die
  2 px breite Umrisslinie): gehört die gefundene Kante zu einer Linie, deren dunkle Seite nach höchstens dieser
  Breite wieder hell wird, gilt deren Mitte (`lineMid`, halber Weg zwischen den Durchgängen durch die halbe
  Helligkeit) – sonst würde je nach Seite die Innen- oder Außenkante gemessen (Rechteck 36 mm: vorher 35,88,
  jetzt 35,96 mm; der Rest ist die Umrisslinie selbst). Im Original nicht, dort sind schmale dunkle Streifen
  oft Schatten an der Kante. Beim Kreis zählen dann die Linienmitten statt einer Kantenrichtung. Fertiger Kreis (`fit`): 96 Strahlen vom Mittelpunkt, je Strahl stärkste Kante im Band
  ± max(25 % r, Suchradius), nur Kanten der vorherrschenden Richtung (hell→dunkel bzw. umgekehrt),
  Kreis nach kleinsten Quadraten (Kåsa) mit Ausreißer-Entfernung, zweiter Durchgang eng um den Kreis;
  danach Rand-Prüfung (`rimCircle`): je Strahl vor der Außenkante die stärkste Kante der Gegenrichtung (bis 8,5 % r
  innen); ist das Band dazwischen deutlich dunkler als die Fläche (Seitenkante, Brandkante, Schatten – bei schräg
  fotografierten Scheiben unten breiter als oben), gilt dessen Innenkante, sonst die Außenkante. Holzscheibe mit
  Brandkante: Ø vorher 1,5 % zu groß. Helle Maserung oder Schrift bestehen die Prüfung nicht (Band wie die Fläche);
  verworfen bei > 35 % Abweichung. Die drei Punkte werden mit ihren Winkeln auf den angepassten Kreis
  gesetzt (Datenformat bleibt). Bildquelle im Original: das Arbeitsbild (`lastLitBase`/`lastViewBase`/Quelle),
  im Ergebnis eine einmal je Vorschau-Adresse in voller Größe gerenderte Kopie (`resultSnapSource`, SVG
  scharf, höchstens 4096 px).
- **Stichplanung fürs Messen:** `scaleLineLength(line, { plan })` plant nur bei offenem Werkzeug, verzögert
  (`requestScalePlan`, 300 ms), nicht nach einem Abbruch durch den Nutzer und nicht erneut nach einem
  Fehlschlag für denselben Stand (`r.embScaleFail`); *Skalieren* plant ausdrücklich. Ohne Stickdatei
  (leeres Ergebnis) wird wie beim Lasern gemessen. Solange die Entzerrung noch nicht angewendet ist
  (`src.perspSig`), gilt das Maß als „wird berechnet“.
- **Maß prüfen** (Knopf oben rechts im Ergebnis, `setCheckTool`): dieselbe Bedienung (`bindMeasureTool`,
  gemeinsam mit dem Maßstab) im Ergebnis, nur zum Nachmessen. Koordinaten sind Anteile am Ergebnis ohne
  Rand der Umrisslinie (wie beim Radieren) und damit dieselben Anteile wie im Arbeitsbild, daher rechnet
  `scaleLineLength` auch hier (Lasern: Breite, Sticken: gestickte mm). Während des Messens zeigt die
  Vorschau die Flächen statt der Stiche. Lupe (`resultLoupeSample`, Maus immer, Finger beim Ziehen) wie im Original: bei
  Raster-Ergebnissen (PNG-Vorschau, volle Auflösung) Pixel für Pixel ohne Glättung aus dem angezeigten Bild,
  bei SVG als Vektor: das SVG wird einmal geladen (`resultVecSource`) und in der Lupe als Ausschnitt per
  `viewBox` gezeigt – scharf ohne neu zu rastern, Ausschnitt wie bei 4096 px Rasterbreite; bis es geladen ist,
  bleibt die Lupe aus. Durchsichtiges erscheint weiß. SVG und Kopie fürs Einrasten werden beim Beenden
  von „Maß prüfen“ freigegeben; ein neues Ergebnis blendet die Lupe aus, bis die Maus sich bewegt. Zustand nur in `state.checkLine/checkKind` (nicht gespeichert,
  beim neuen Bild verworfen); beim Vereinigen aus; schließt sich mit Radieren aus.
- Einstellungen: `scaleLine` (je Bild: Strecke `{ a: [x, y], b: [x, y], mm }` oder Kreis
  `{ kind: 'circle', p: [[x, y] × 3], mm }`, Anteile am entzerrten Bild, dazu `snapped`/`fit` fürs Einrasten; nicht in
  Presets, wohl aber in der Historie; ändert das Ergebnis nicht und löst keine Neuberechnung aus; wird beim
  Entzerren und bei einem neuen Bild verworfen).

## Presets

- **114 Vorlagen**, getrennt nach **Lasern** und **Sticken** (Umschalter über der Preset-Liste; die App
  startet immer mit *Lasern*). Jede Vorlage hat eine kurze Beschreibung.
  - *Lasern* (80), gegliedert nach Eingangsbild: Logos, Schrift & Grafik · Porträts & Personen · Tiere ·
    Fotos & Landschaft · Material (Holz, Schiefer/Glas/Alu, Leder, Acryl) · Schneiden & Relief · Zeichnung (12) · Farben.
  - *Sticken* (36): nach Stoff · Linien, Tusche & Skizze · Fläche & Wellen · Zeichnung · Farben (4–16) · Pixel-Look – der Vorsatz
    „Stickerei – “ entfällt in dieser Liste. Dazu am Ende die beiden Farben-Vorlagen „Farbiges Logo“ und
    „Comic / Illustration – 8 Farben“ als SVG-Ebenen für Stickprogramme (stehen in beiden Listen).
  - Ähnliche Vorlagen gibt es bewusst in beiden Varianten (z. B. Porträt als Tuschezeichnung zum Lasern
    und als Tusche-Porträt mit PES zum Sticken).
  - Unter *Sticken* sind die Modi Foto und Relief ausgegraut (sie liefern keine Stickdatei); steht der
    Modus beim Umschalten auf einem davon, wechselt er auf Fläche. Wird ein solcher Modus z. B. aus
    der Historie geladen, springt die Liste zurück auf *Lasern*.
  - Eigene Presets erscheinen in der Liste, in der sie gespeichert wurden (`use` in `presets.json`). Ältere
    Presets ohne diese Angabe: unter *Sticken*, wenn ein Stickformat (PES, DST, EXP, JEF, VP3) gewählt ist und der Modus eine
    Stickdatei liefert, sonst unter *Lasern*.
- **Stickerei-Vorlagen** (Farbflächen auf Brother-Garne, PES-Export, Stoff und Motivbreite):
  T-Shirt/Jersey (90 mm, Überlappung 0,4 mm), Polo/Piqué (80 mm, kleinste Fläche 3 mm²),
  Fleece/Sweatshirt (100 mm), Handtuch/Frottee (100 mm, kleinste Fläche 4 mm², stärker geglättet),
  Jeans/Canvas/Tasche – Webware (100 mm), Leder/Kunstleder-Patch (70 mm, Überlappung 0,2 mm) und
  Schriftzug/Silhouette einfarbig (Modus Fläche). Breiten nach üblichen Platzierungsmaßen
  (Brustlogo 75–100 mm, Sweatshirt-Front bis etwa 240 mm). Anders als die übrigen Vorlagen setzen sie
  Breite, Exportformat PES und Stoff; die übrigen Exportformate bleiben.
- **Stickerei-Vorlagen nach Stil** (setzen Breite und PES, der gewählte Stoff bleibt):
  - *Linien, Tusche & Skizze:* Linienzeichnung mit freigestelltem Motiv bzw. Porträt (Kräftige Konturen,
    ruhige Linien, kurze Striche unter 3 mm entfernt, 0,3 mm verstärkt → ca. 0,9 mm breite Linien, wenige
    Sprünge), Gebäude/Fahrzeug mit Formen begradigen (120 mm), Tusche-Porträt (U²-Net), Tusche-/Comiczeichnung
    als Scan (Modus Fläche, haarfeine Striche automatisch als Kontur), Bleistiftskizze für Porträt und Tier.
  - *Fläche & Wellen:* gefüllte Silhouette (BEN2, 90 mm), Stencil-Porträt, kleiner Schriftzug/Monogramm
    (55 mm, z. B. Mütze), Wellen für Porträt (120 mm), Haustier (110 mm), Landschaft (1,8 mm Abstand) und
    Logo/Silhouette – höchstens etwa 1 Welle/mm, damit der Steppstich der Welle folgt.
  - *Zeichnung* (Grundwerte für Garn): Porträt als eine Linie (120 mm), Haustier als Kritzelzeichnung (BEN2, 110 mm), Motiv
    als Spirale (120 mm) und als Schlaufenlinie (BEN2, 110 mm).
  - *Farben (4–16):* 4 Farben (Logo/Wappen, 90 mm), 6 (Comic/Clipart), 6 kräftige (Pop-Art, BEN2), 8 (Illustration), 10 (Foto vereinfacht,
    freigestellt), 12 (Foto/Landschaft, 110 mm) und 16 (Porträt/Foto, freigestellt) auf Brother-Garne; mehr
    Farben werden stärker geglättet (kleinste Fläche 2–4 mm²). Gleiche Garne werden zusammengelegt.
  - *Pixel-Look:* Pixel-Logo/Icon (Felder 2,5 mm, 90 mm) und Pixel-Motiv für Tier/Figur (BEN2, 6 Farben,
    Felder 3 mm, 100 mm), jeweils ohne Fuge (zusammenhängende Felder als eine Fläche, wenige Fadenschnitte)
    und mit 0,3 mm Überlappung. Kleinere Felder ergeben beim Sticken nur Krümel; Gesichter gehen bei 3 mm verloren.
- **Laser-Vorlagen Graustufen und Pixel-Look** (Gruppe Farben, Überlappung aus, damit Ränder nicht doppelt
  graviert werden): Graustufen-Gravur mit 6 Stufen als Ebenen für LightBurn (Leistung je Ebene), Pixel-Logo/Icon
  (Retro, Felder 1,5 mm, Schrift sauber), Pixel-Porträt in 6 Graustufen (MODNet, Felder 1,5 mm) und Mosaik mit
  Fuge (5 Graustufen, Quadrate 2 mm, Fuge 0,3 mm).
- **Vorlagen mit Filtern** (15, tragen ihre Filterliste unter „Vorbereitung → Filter“ ein; Helfer `presetFilter` in `app.js`):
  helles farbiges Logo (Farbfilter Blau), Kreidetafel/helle Schrift auf Dunkel (Invertieren), Skizze/Notiz mit Schatten
  (Hintergrund ausgleichen), Porträt mit heller, glatter Haut (Farbfilter Rot),
  Linolschnitt für Porträt und Haustier, flaues/nebliges Foto (Auto-Tonwerte, Lokaler Kontrast), verrauschtes/dunkles Handyfoto und
  vergilbtes Foto/Dokument (Auto-Tonwerte),
  Landschaft mit dramatischem Himmel, leuchtende Konturen für Schiefer/Glas (Kanten finden), Relief in Höhenstufen
  (Tonstufen), Comic-Raster (Zeichnung), Pop-Art zum Lasern (8 Farben) und zum Sticken (6 Brother-Garne, beide mit Flächen glätten).
  Vorlagen ohne Filter leeren die Liste. `test/presets.test.js` prüft alle Vorlagen auf gültige Werte.
- Darunter Vorlagen für Schilder/Piktogramme (Formen begradigen), pixelige Logos (Glatte Konturen),
  Gummistempel (invertiert), Fahrzeuge mit Schriftzug, Gebäude mit geraden Linien, Ausmalbilder,
  Porträt als Tuschezeichnung oder Bleistiftskizze, freigestelltes Relief als transparentes PNG
  und Relief mit maximalen Details (Depth Anything V2 Large, nicht kommerziell),
  Himmel entfernen als Fotogravur oder Strichzeichnung.
- **Eigene Presets** speichern (Icon-Knopf Diskette blendet das Namensfeld ein), überschreiben und
  löschen (Papierkorb). Der kompakte Preset-Bereich – Lasern | Sticken, Icon-Knöpfe Speichern, Löschen,
  Zurücksetzen und Alle auf-/zuklappen, darunter die Auswahl – bleibt oben
  immer sichtbar; nach Änderungen erscheint ein Hinweis.

## Export & Weitergabe

- **Exportieren** (Strg/Cmd+E): SVG (Maße in mm) und optional PNG, JPG, BMP (mit DPI; 1-Bit-BMP
  bzw. 8-Bit-Graustufen beim Relief, 24 Bit im Modus Farben) – alle Dateien mit gleichem Namen in einem Ordner.
  Nur eine bekannte Endung im eingegebenen Namen wird ersetzt, Punkte im Namen bleiben („Version 1.2“).
  Der Dialog öffnet im zuletzt benutzten Ordner und nennt alle Formate (z. B. „SVG + PES + EXP + INF“).
  Geschrieben wird alles oder nichts: schlägt eine Datei fehl (Platte voll, Datei in einem anderen Programm
  geöffnet), bleiben vorhandene Dateien unverändert und es entsteht keine halbe Gruppe.
- **SVG im Modus Farben:** je Farbe eine Gruppe als Inkscape-Ebene (`inkscape:groupmode="layer"`,
  Name „Nr. Farbname (#rrggbb)“) mit gefülltem Pfad in der Farbe, Reihenfolge von unten nach oben.
  LightBurn legt je Farbe eine Ebene an; Stickprogramme (Ink/Stitch, Hatch, Wilcom, Embrilliance
  StitchArtist) übernehmen Farben und Reihenfolge – dort werden die Sticharten zugewiesen.
- **G-Code (GRBL)** (`gcode.js`, Endung `.gcode`), in allen Modi und für vereinigte Ergebnisse, gerechnet im Web Worker aus
  dem fertigen SVG:
  - Kopf `G21`, `G90`, `M4 S0` (oder `M3`), Leerwege `G0` mit `S0`, Ende `M5`, zurück zum Nullpunkt, `M2`.
  - **Linien** mit `G1`, Kurven auf 0,01 mm genau in Geraden zerlegt, Reihenfolge nach kurzen Leerwegen.
  - **Flächen** als waagerechte Zeilen (gerade-ungerade, Zeilenabstand), als Kontur oder beides.
  - **Rasterbilder** in ihrer eigenen Auflösung, Leistung nach Dunkelheit in 64 Stufen.
  - **Überlauf** vor und nach jeder Zeile ohne Leistung; Lücken über 10 mm (bzw. vierfacher Überlauf) im Eilgang.
  - **Ebenen** in der Reihenfolge des SVG mit eigener Leistung, Tempo und Durchgängen (`gcLayers`, je Bild). Ebenen
    „Ton i/n“ sind von 100 % bis 50 % der Grundleistung abgestuft, Graustufen-Ebenen nach ihrem Anteil; Farbflächen mit
    weniger als 10 % Dunkelheit haben 0 Durchgänge. Die Umrisslinie kommt zuletzt. Eigene Werte hängen am Namen der
    Ebene (`slot`), nicht an ihrer Nummer.
  - Fehlen geladenen Presets oder Historie-Einträgen die `gc…`-Werte, gelten die aktuellen weiter (`keepGcode`).
  - Angezeigt werden geschätzte Laserzeit (ohne Beschleunigung), gebrannte Länge, Zeilenzahl und Fahrbereich, mit Hinweis,
    wenn der Überlauf links über den Nullpunkt hinausfährt.
  - „An LightBurn“ sendet keinen G-Code, sondern das SVG.
- **Testvorlagen** (⚙ → Testvorlagen…, `testsheet.js`): Ausrichtungstest und Linienabstandstest als SVG, G-Code oder an
  LightBurn, mit eigener oder geladener Strichschrift (Maße nach den echten Linien, damit nichts über den Rand ragt). Werte liegen in `localStorage` (`pic2laser.testsheet`).
- **Stickdateien PES, DST, EXP, JEF und VP3** (Exportformate „PES (Sticken)“, „DST (Sticken)“, „EXP (Sticken)“,
  „JEF (Sticken)“, „VP3 (Sticken)“; Hersteller und Maschinen stehen im Tooltip; Modi Fläche, Linien,
  Zeichnung und Farben, auch mit Umrisslinie und beim Vereinigen zweier Vektor-Ergebnisse; in den Modi Foto
  und Relief sind die Stickformate ausgegraut und werden nicht exportiert):
  - Flächen als **Füllstich (Tatami)**: Reihen im Stichwinkel, Einstiche je Reihe um ¼ der Stichlänge
    versetzt, Reihenenden um den Zugausgleich verlängert. Darunter eine **Unterlage** quer zur
    Stichrichtung (Reihenabstand 4 × Deckstich, mind. 1,2 mm; 0,4 mm vom Rand eingezogen).
    Die Fläche wird in Blöcke zerlegt, die sich in einem Zug hin und her sticken lassen; je
    zusammenhängender Fläche erst die Unterlage, dann der Deckstich, Blöcke nach kürzestem Weg.
  - **Wege** zwischen Blöcken werden innerhalb der Fläche mitgestickt (Wegsuche A* auf einem Raster der
    Stichreihen, schon gestickte Stellen werden gemieden – die Wege liegen unter dem späteren Deckstich).
    Gibt es keinen Weg (getrennte Flächen) oder wäre er ein großer Umweg: Sprung, ab „Faden schneiden ab“
    mit Vernähen (je zwei kurze Rückstiche) und Fadenschnitt.
  - **Zeichnung** (offene Linien) als Steppstich wie die Wellen, Stiche 0,6–2,5 mm bei ±0,12 mm. Lücken bis 2,5 mm zur
    nächsten Linie werden überstickt, statt abzusetzen („Lücken übersticken bis“ im Dialog, bei Wellen (klassisch) aus).
  - **Wellen (klassisch)** als Steppstich oder Dreifachstich: Einstieg am näheren Ende jeder Linie,
    Stiche folgen der Welle mit höchstens ±0,1 mm Abweichung, 0,5–2 mm lang (kürzere Stücke werden
    zusammengefasst; einstellbar im Dialog als „Längster/Kürzester Stich“ und „Genauigkeit“). Dichte Wellen
    (über ca. 1 Welle/mm) werden dadurch zum Zickzack – für runde Wellen die Wellendichte senken.
  - Umrisslinie als **Steppstich** (2,5 mm) in Schwarz, nach den Flächen. Gleiche Farbe hintereinander
    (schwarze Fläche + Umrisslinie) ohne Farbwechsel.
  - **Stiche entlang der Kontur** (je Farbe im Dialog wählbar, Automatik unverändert):
    - Grundlage ist ein **Abstandsfeld** der Fläche (Raster 0,05–0,3 mm, höchstens ca. 2,5 Mio. Punkte,
      exakte euklidische Abstände nach Felzenszwalb, innen positiv, außen negativ). Höhenlinien daraus
      (Marching Squares) sind die nach innen versetzten Konturen.
    - **Konturfüllung:** Stichreihen sind die Höhenlinien im Reihenabstand (erste Reihe ½ Abstand vom
      Rand), Steppstich mit höchstens 3 mm Stichlänge, von außen nach innen; zur nächsten Reihe am nächsten
      Punkt (Einstiege etwa jeden Millimeter) mit einem kurzen Stich, weitere Wege als Sprung. Die Unterlage
      ist dieselbe wie beim Füllstich.
    - **Satinkante** (0,5–5 mm, zu Füllstich und Konturfüllung): Zickzack entlang aller Ränder (außen und
      Löcher), jeder Stich quer zur über ±½ Kantenbreite geglätteten Kontur, Spitze zu Spitze 1,8 ×
      Reihenabstand (0,3–0,8 mm, Webware 0,4 mm wie Ink/Stitch). Innen reicht die Kante bis zur
      eingestellten Breite oder – an schmalen Stellen – bis zur Mitte (dort wächst der Abstand zum Rand
      nicht mehr), außen um den halben Zugausgleich über den Rand. Darunter ein Steppstich in der Mitte der
      Kante (ab 1 mm Breite); bei engen Innenbögen wird jeder zweite Stich auf 60 % gekürzt. Die Fläche
      darunter wird um die Kantenbreite − 0,3 mm verkleinert (0,3 mm Überlappung), Splitter unter 0,25 mm
      fallen weg. Reihenfolge: Fläche, dann Kante.
    - **Satinstich** für Umrisslinie und Motivkontur (Breite 0,5–5 mm, Zugausgleich): eine Bahn mittig über
      dem Ring, entlang seiner Außenkontur.
    - **Satinsäule** (Automatik, „Schmale Teile als Satinsäule bis“, Vorgabe Webware 6 mm, sonst 5 mm):
      Teilflächen mit mittlerer Breite (2 × Fläche / Umfang) ab „Schmale Stellen als Kontur“ und halbem
      Umfang ≥ 2,5 × Breite sind Kandidaten. Entschieden wird über die Strichbreite = 2 × 90-%-Wert der
      Kammpunkte des Abstandsfelds (Verdickungen an Kreuzungen zählen nicht), mindestens 0,5 mm. Mittellinien
      per Zhang-Suen-Verdünnung; Verzweigungen trennen die Züge, Seitenäste kürzer als 1,1 × Randabstand
      + 0,3 mm entfallen, Züge an Knoten mit zwei Enden werden verbunden, Ringe ohne Verzweigung bleiben
      geschlossen. Mittellinie geglättet (±3 Rasterpunkte), freie Enden bis 0,12 mm vor den Rand verlängert,
      Abtastung alle ½ Satindichte, Stiche quer zur Mittellinie bis zum Rand (gemessen im Abstandsfeld, höchstens
      2 × Randabstand + 0,3 mm; Breite über 5 Stellen geglättet), plus halber Zugausgleich je Seite. Stellen, die
      keine Säule dicht genug deckt (Randabstand der Stiche > 1,5 × Dichte, z. B. gefächerte Knicke), werden
      vorher als Füllstich ohne Unterlage gestickt (Reste ab 0,8 mm²). Einstieg an einem der beiden Enden,
      nächster Nachbar. Nur gleichmäßig breite Gebiete (90-%-Wert der Kammpunkte ≤ 2 × 25-%-Wert) werden
      Satin – Haare, Körper, Flecken in Fotos nicht. An Verzweigungen endet die Säule 0,8 × Randabstand vor
      dem Knoten (sonst fächert sie sternförmig), Züge kürzer als 1,2 × ihre Breite entfallen; beides deckt
      die Reste-Füllung.
    - **Fortschritt der Stichplanung:** Der Worker meldet je Farbe den Anteil nach geschätztem Aufwand
      (Fläche, Punkte, Abstandsfelder) und den Gesamtaufwand; die Oberfläche zeigt nach 0,7 s den Balken oben
      („Stiche planen – Farbe · noch ca. … s“). Restzeit aus der gelernten Dauer je Aufwandseinheit (Timing
      `stitch`, Start 40 ms), ab 10 % Fortschritt aus dem bisherigen Tempo. Eine laufende Bildberechnung hat
      Vorrang; „Abbrechen“ beendet auch die Stichplanung.
    - **Satin allgemein:** Satindichte 0,25–1 mm Spitze zu Spitze (Vorgabe 1,8 × Reihenabstand, 0,3–0,8 mm).
      Unterlage automatisch nach Breite (< 1 mm keine, < 3 mm Mittellauf, < 4,5 mm Kantenlauf bei 20 %/80 %
      der Breite, darüber Kantenlauf + Zickzack alle ca. 2 mm) oder fest gewählt. Stiche über 7 mm werden in
      gleich lange, von Stich zu Stich um eine halbe Teilung versetzte Teile zerlegt. Auf der gestauchten Seite
      enger Bögen (Abstand < 60 % der Gegenseite) wird jeder zweite Stich auf 60 % gekürzt.
    - **Gespiegelte Füllung:** Fläche an der senkrechten Mittelachse des ganzen Motivs geteilt
      (Sutherland-Hodgman je Ring), links Stichwinkel, rechts 180° − Stichwinkel; jede Hälfte beginnt am
      Block-Einstieg nächst der Motivmitte. Mit Satinkante kombinierbar.
    - **Konturfüllung „aus der Mitte“:** innerste Höhenlinie (bei mehreren die nächste zur Motivmitte)
      zuerst, dann nächster Nachbar – endet mit der Reihe am Rand.
    - **Aufnäher-Rand** (Abschnitt Stickdatei, eigene letzte Ebene `patch`): Vereinigung aller Flächen
      (ohne Wellenlinien) als Abstandsfeld, um Abstand + Überbrückung nach außen versetzt und um die
      Überbrückung wieder zurück (schließt Lücken bis 2 × Überbrückung), nur äußerste Ringe ab 1 mm². Satin
      außen an dieser Linie, Breite 3 mm (0,5–8), 0,3 mm nach innen über die Motivkante.
    - Planung im Worker; ein Abstandsfeld kostet je Farbe etwa 50–300 ms.
  - Reihenfolge der Farben wie in der Ebenenliste; Motiv in der Datei zentriert, Einheit 0,1 mm.
  - **PES** Version 1 mit PES-Teil (Stichgruppen und Farbnummern für PE-Design u. a.) und PEC-Teil für die
    Maschine (Brother-Farbnummern 1–64, Stiche, Sprünge mit Schnitt-Kennung, Vorschaubilder 48 × 38).
    Jede Farbe bekommt das nächstliegende noch freie Brother-Garn (Farbabstand „redmean“).
  - **DST** (Tajima): ohne Farben (Farbwechsel als Stopp), Fadenschnitt als drei Sprünge ohne Bewegung.
  - **EXP** (Melco): ohne Farben, ohne Kopf; Sprung, Farbwechsel und Fadenschnitt als Melco-Steuerbefehle.
    Für **Melco DesignShop** (Datei → Öffnen, kommt als Stichdatei ohne bearbeitbare Objekte an) und
    Melco-Maschinen; ein Hinweis im Abschnitt „Stickdatei“ verweist darauf. Das eigene DesignShop-Format
    OFM ist nicht offengelegt und wird nicht geschrieben.
  - **INF** (immer zusammen mit EXP, gleicher Dateiname): Farbliste je Farbblock mit genauer Farbe (RGB),
    Name (ASCII, Umlaute umschrieben), Nadel 1, 2, … und Garnkarte „RGB“. Melco DesignShop ab Version 12
    liest sie zu EXP und DST mit gleichem Namen und zeigt die Farben statt Standardfarben.
  - **JEF** (Janome, Elna): Kopf mit Datum, Farbzahl, Stichzahl, kleinstem passenden Janome-Rahmen
    (50 × 50, 110 × 110, 126 × 110, 140 × 200, 200 × 200 mm) und Randabständen; je Farbe das nächstliegende
    noch freie Janome-Garn (Nummern 1–78, wie bei PES). Stiche 2 Byte, Sprung und Farbwechsel als
    Steuerbefehle. JEF kennt keinen Schnittbefehl: der Schnitt steht als drei Sprünge ohne Bewegung vor dem
    Weg (wie in Janome-Software); Janome-Maschinen schneiden außerdem lange Sprünge selbst ab.
  - **VP3** (Husqvarna Viking, Pfaff): Blockformat mit genauer RGB-Farbe und Farbname je Farbblock (kein
    Garn-Ersatz), Lagen in 1/1000 mm. Sprünge als Weg ohne Einstich (16 Bit, bis 327 mm in einem Schritt),
    Fadenschnitt als eigener Befehl. Jeder Farbblock beginnt am ersten Stich (der Weg dorthin steht als
    Startpunkt im Blockkopf, nicht als langer Stich). Höchstens 255 Farbblöcke.
  - Abschnitt „Stickdatei“ (nur mit einem Stickformat): **Stoff**, Faden schneiden ab, „Je Farbe einstellen…“;
    Anzeige von Stichzahl, Farben, Fadenschnitten, Größe und passendem Rahmen (100 × 100 / 130 × 180 mm).
    „Stiche in der Vorschau zeigen“ zeichnet die geplanten Stiche in Fadenfarbe (als SVG, `Embroidery.toSvg` –
    bleibt beim Zoomen scharf; über 60 000 Stiche als PNG mit bis zu 4096 px, damit Anzeige und Zoom flüssig bleiben). Diese Einstellungen
    ändern nur die Stickdatei (keine Neuberechnung) und bleiben wie die Exportformate beim Anwenden einer
    Vorlage erhalten.
  - **Stickparameter je Farbe (Automatik):** Der Stoff liefert die Grundwerte (Reihenabstand /
    Stichlänge / Zugausgleich, Unterlage): Webware 0,22/4,0/0,20 mm normal, Strick/Jersey und Piqué
    0,25/4,0/0,35 mm kräftig, Fleece/Sweat 0,26/4,0/0,40 mm kräftig, Frottee/Handtuch 0,20/4,0/0,40 mm
    kräftig (Hinweis auf Topping), Leder/Kunstleder 0,33/4,5/0,10 mm leicht (Hinweis auf spitze Nadel).
    - Reihenabstand = tatsächlicher Abstand benachbarter Reihen wie in Ink/Stitch (Vorgabe 0,25 mm) und
      PE-Design (Vorgabe 4,5 Linien/mm = 0,22 mm); im Dialog zusätzlich als Linien/mm. Wilcom/Hatch messen
      zwischen zwei Hinreihen – deren übliche 0,38–0,45 mm entsprechen etwa 0,2 mm hier. Ergebnis:
      rund 1.000–1.500 Stiche je Quadratzoll Füllfläche, wie die gängigen Faustregeln.
    - Abgeglichen mit der Wilcom-Dokumentation (Tatami 4 mm Stichlänge, Versatz ¼; Zugausgleich
      Baumwolle 0,20, T-Shirt 0,35, Fleece 0,40 mm), den Ink/Stitch-Vorgaben (Stichlänge 4 mm,
      4 Versätze, Unterlage +90° mit der Stichlänge des Deckstichs, Wege 2,5 mm innerhalb der Fläche)
      und Fachartikeln (Strick/Polo/Fleece lockerer, Frottee 10–15 % dichter, Leder etwa 50 % lockerer
      mit 4–5 mm Stichlänge und wenig Unterlage). Schnitt ab 3 mm (Wilcom: kürzere Verbindungen sind
      meist unsichtbar).
    - Stichwinkel aus 30/45/60/120/135/150°: die wenigsten Blöcke (= Wege und Sprünge), Diagonalen
      bevorzugt, mindestens 45° Unterschied zur Fläche darunter, möglichst 90° (gleiche Winkel
      benachbarter Flächen verzahnen und öffnen Lücken).
    - Teilflächen schmaler als 0,35 mm werden als Kontur im Steppstich gestickt (zwei Linien am Rand
      decken nur, solange die Fläche kaum breiter als der Faden ist; breitere deckt der Füllstich); besteht eine Farbe fast
      nur aus solchen Linien, wird die ganze Farbe Kontur.
    - Unterlage je Teilfläche höchstens: unter 1,5 mm aus, unter 3 mm leicht, unter 5 mm normal.
      Leicht = Reihen alle max(2 mm, 8 × Abstand), normal = max(1 mm, 5 × Abstand), kräftig =
      max(0,8 mm, 3,5 × Abstand) plus Steppstich entlang der Kanten (Ink/Stitch: 3 × Abstand).
  - **Dialog „Stickparameter je Farbe“:** links Stoff, Schnittlänge und die Farben in Stickreihenfolge
    (Häkchen = sticken, Kurzfassung und Stichzahl je Farbe, „von Hand“-Markierung), Mitte die
    Stichvorschau (Mausrad = Zoom, Ziehen = Verschieben, Doppelklick = Einpassen, andere Farben
    abblenden, „Auf gewählte Farbe zoomen“: beim Auswählen sanfter Zoom auf die Stiche der Farbe, mindestens
    15 mm Ausschnitt, nie kleiner als das ganze Motiv, Einstellung in `pic2laser.ui` gemerkt), rechts die gewählte Farbe: Begründung der Automatik, Stichart (Füllstich, Konturfüllung, Kontur als
    Steppstich oder Dreifachstich, nicht sticken, dazu gespiegelt; Umrisslinie/Motivkontur: Steppstich,
    Dreifachstich, Satinstich; Aufnäher-Rand: Satin, Steppstich, Dreifachstich), Stichwinkel (nicht bei
    Konturfüllung), Richtung der Konturfüllung, Reihenabstand, Stichlänge, Zugausgleich, Unterlage,
    „Schmale Stellen als Kontur“, Satinkante, „Schmale Teile als Satinsäule bis“, Satindichte,
    Satin-Unterlage bzw. Satinbreite, Abstand und „Lücken schließen bis“. Geänderte Werte gelten nur für dieses Bild (`embLayers`,
    Schlüssel = ursprüngliche Bildfarbe, bleiben beim Umfärben erhalten); Doppelklick auf einen Regler,
    „Automatik für diese Farbe“ bzw. „Alle Farben auf Automatik“ nehmen sie zurück, „Auf alle Farben
    übertragen“ kopiert sie.
  - Nicht möglich (Hinweis statt Datei): andere Modi, leeres Ergebnis, Motiv größer als 400 mm.
  - Grenzen: Teile einer Fläche werden nur als Ganzes Satinsäule oder Füllstich – eine breite Fläche mit
    schmalen Ausläufern (z. B. Tier mit Schwanz) wird insgesamt Füllstich.
- **Drag & Drop:** Ergebnisbild mit gedrückter Strg-Taste (Mac: Cmd) herausziehen – direkt in LightBurn, Finder oder
  Explorer. Mitgezogen werden die gewählten Exportformate (auch die Stickdateien).
- **An LightBurn senden** (Strg/Cmd+L): fügt das Ergebnis direkt ins offene LightBurn-Projekt ein
  (Mitte der Arbeitsfläche) – über die UDP-Schnittstelle von LightBurn (`PING`, dann `IMPORT:<pfad>`
  an `127.0.0.1:19840`, Antwort auf Port 19841). Gesendet werden die gewählten Exportformate wie beim
  Herausziehen (ohne Stickdateien); der Dateiname enthält nur ASCII-Zeichen. Meldungen, wenn LightBurn nicht läuft, gerade
  ein Dialog offen ist oder der Import fehlschlägt. Ist Port 19841 von einem anderen Programm belegt,
  wird ohne Bestätigung gesendet. Wird wie der Export in der Historie festgehalten.
- **Optimiertes Original herausziehen:** Mit gedrückter Strg-Taste (Mac: Cmd) das Bild im
  Originalfeld herausziehen – als PNG so, wie es in die Umwandlung geht: restauriert,
  KI-vergrößert und freigestellt (Hintergrund transparent), ohne Schraffur und Markierungen.
  Eine kleine Info unten im Originalfeld zeigt Größe und Bearbeitungsschritte.
- Für LightBurn: kein weißes Hintergrund-Rechteck im SVG, Größe wird beim Import übernommen.

## Historie

- Jede exportierte oder herausgezogene Umwandlung wird mit Original, Einstellungen, SVG, PNG
  und Vorschaubild gespeichert.
- **In Historie speichern** (Knopf oder Strg/Cmd+S): sichert das aktuelle Ergebnis ohne Export.
- Ein Klick öffnet sie mit allen Einstellungen wieder. Das gespeicherte Ergebnis wird sofort
  angezeigt, während im Hintergrund neu gerechnet wird (KI-Schritte kommen aus dem
  Festplatten-Cache); Export und Herausziehen stehen bereit, sobald die Berechnung fertig ist. Suche, SVG erneut speichern,
  Speicherordner öffnen, Eintrag duplizieren, einzelne Einträge oder alles löschen.
- **Umbenennen:** ✎ oder Doppelklick auf den Namen; Enter oder Klick daneben übernimmt, Esc bricht ab.
  Nur der Name in `meta.json` ändert sich (Datum bleibt); beim erneuten Speichern bleibt er erhalten.
  Dateiname aller Ausgaben (`baseName`): Name des geöffneten Eintrags (`state.historyName`, gesetzt beim
  Öffnen, Speichern und Umbenennen), sonst der Name der Bilddatei – Export, Herausziehen, An LightBurn
  senden, Name in PES/DST.
- **Sortieren:** neueste oder älteste zuerst (zuletzt gespeichert) bzw. Name A–Z / Z–A (natürliche
  Reihenfolge, „Bild 2“ vor „Bild 10“). Die Wahl wird gemerkt.
- **Vereinigen (⊕):** legt das gespeicherte Ergebnis eines Eintrags über das aktuelle Ergebnis,
  z. B. „Linien“ über „Foto“ desselben Bildes. Oben in der Seitenleiste erscheint dann der Bereich
  „Vereinigt mit“:
  - **Oben liegt:** Historie-Eintrag oder aktuelles Ergebnis.
  - **Überblenden:** Deckkraft der oberen Ebene – 0 % = nur die untere Ebene, 100 % = beide voll.
    Weiß ist durchsichtig, Schwarz addiert sich (Doppelklick = 100 %).
  - **SVG mit Ebenen** (wie im Modus Farben): je Bild eine eigene Inkscape-Ebene, von unten nach oben
    in der gewählten Reihenfolge – „Aktuelles Ergebnis“ und der Historie-Eintrag unter seinem Namen; ein
    Farb-Ergebnis mit allen Farbebenen (Historie-Eintrag mit „Name: “ davor). Anzeige, SVG-Export und
    PNG/JPG/BMP zeigen die Originalfarben (Schwarz-Weiß-Ergebnisse schwarz). Rasterbilder (Foto/Relief)
    bleiben Bilder in ihrer Ebene. Bei 0 % entfällt die obere Seite; bei Zwischenwerten wird eine obere
    Schwarz-Weiß-Seite abgeschwächt gerastert (Relief: Graustufen), Farbebenen bleiben voll. Wo sich
    Ebenen überdecken, wird zweimal graviert. Ein vereinigter Eintrag lässt sich erneut vereinigen
    (Schwarz-Weiß: alle Ebenen als eine; „Farben + …“ behält seine Ebenen).
  - **An LightBurn senden:** eigenes SVG (`lightBurnSvg`), in dem jede Ebene eine eigene LightBurn-
    Ebenenfarbe (Palette 00–29) bekommt – LightBurn ordnet importierte Farben der nächstliegenden
    Ebenenfarbe zu, ähnliche Farben landeten sonst in einer Ebene. Schwarz-Weiß-Ebenen: schwarz, dann
    blau usw. (neben Farben blau); Farbebenen: die nächstliegende freie Farbe. Gilt auch im Modus
    Farben ohne Vereinigung. Herausziehen und Export liefern das SVG in Originalfarben.
  - **Stickdatei:** je Ebene ein eigener Farbblock (`own`: Farbwechsel auch bei gleicher Garnfarbe),
    Schwarz-Weiß-Ebenen mit schwarzem Faden, Flächen als Füllstich, Linien als Steppstich. Rasterbild-
    Ebenen (Foto, abgeschwächte Ebene) entfallen – die Stickinfo nennt sie.
  - Ohne Farben zeigen PNG/JPG/BMP das zusammengerechnete Bild: Zwei Vektor-Ergebnisse
    (Fläche/Linien) bei 0 % oder 100 % ergeben wieder einen Vektor; Zwischenwerte und Foto-Ergebnisse
    werden als Punktmuster gerastert, mit Relief entsteht ein Graustufenbild.
  - Ändert man Einstellungen, wird das eigene Ergebnis neu berechnet und wieder vereinigt.
    Gleiches Seitenverhältnis → deckungsgleich, sonst mittig eingepasst. Die Umrisslinie kommt
    vom aktuellen Ergebnis, die des Eintrags entfällt (außer bei „nur Umrisslinie“).
  - Beim Speichern merkt sich der Eintrag die Vereinigung (`merge` in `meta.json`); beim Öffnen
    wird sie wiederhergestellt, solange der andere Eintrag noch existiert. „Aufheben“ löst sie.

## Einführungstour

- Läuft beim **ersten Start** automatisch und erklärt in 18 Schritten Funktionen und Ablauf
  (Bild laden → Modus → Feinschliff → Größe & Formate → Exportieren, dazu Lasern oder Sticken (Vergleich), Presets, Modus Farben,
  Freistellen, Vorschau, Sticken, Satinstich (Satinsäule, Satinkante, Aufnäher-Rand als Skizze), Dialog „Je Farbe einstellen…“ als nummerierte Skizze mit Erklärung je Bereich, Historie und KI-Modelle). Das jeweilige Bedienelement wird hervorgehoben.
  Liegt es weiter unten in der Einstellungsspalte, scrollt die Spalte langsam dorthin (0,6–2 s, sanft an- und
  auslaufend), der Rahmen wandert mit; bei „Bewegung reduzieren“ im System springt die Ansicht sofort.
- **Am Handy** (schmale Ansicht, unter 760 px) läuft eine eigene, kürzere Tour mit 11 Schritten
  (`MOBILE_STEPS` in `tour.js`). Sie erklärt Kamera und Bild öffnen, die Leiste unten, Lasern/Sticken und
  Presets, Modi, Regler mit dem Finger, Vorschau mit zwei Fingern, Größe, Export als Download/ZIP und
  „An LightBurn“ zum PC sowie die abgeglichene Historie. Die Tour schaltet dafür selbst zwischen
  *Bearbeiten* und *Vorschau* um. Die Karte steht in voller Breite über oder unter dem hervorgehobenen
  Element. Gesehen wird je Browser gemerkt, sie erscheint also auf dem Handy einmal von selbst – im
  Browser erst, wenn die Verbindung mit gültigem Zugangscode steht (`window.api.whenConnected`).
- **Abbrechen** jederzeit über ×, „Tour beenden“ oder Esc; Pfeiltasten blättern.
- **Neu starten** über „Tour starten“ im Handbuch (? oben rechts oder F1). Bei späteren Starts erscheint sie nicht mehr
  (gilt ab dem Anzeigen als gesehen, auch bei Abbruch).
- Am Ende lädt „Beispielbild laden“ eine Beispiel-Plakette (SVG, 80 mm breit) zum Ausprobieren.
- Alle Illustrationen und das Beispielbild sind im Code selbst gezeichnet (`tour.js`) – keine
  fremden Bilder, keine Lizenzfragen.

## Handbuch (F1)

- **?** oben rechts öffnet das Handbuch, **F1** öffnet und schließt es ([HANDBUCH.md](HANDBUCH.md), wird mit der App ausgeliefert) als
  Dialog: links Inhaltsverzeichnis (folgt beim Scrollen), rechts der Text; Abschnittslinks springen im Dialog.
- **Suche** mit Markierung aller Treffer, Enter/Umschalt+Enter = nächster/voriger, Strg/Cmd+F = Suchfeld.
- „Tour starten“ startet die Einführungstour. Eigener kleiner Markdown-Renderer (`manual.js`), keine
  zusätzliche Abhängigkeit.

## Bedienkomfort & Leistung

- **Nicht blockierend:** Bildverarbeitung im Hintergrund-Thread, KI und Vektorisierung in
  eigenen Prozessen – die Oberfläche bleibt jederzeit bedienbar. Neue Einstellungen brechen
  veraltete Berechnungen automatisch ab.
- **Fortschritt mit Restzeit** oben in der Kopfzeile; die Schätzung lernt aus den echten
  Laufzeiten auf dem jeweiligen Rechner. Bei Downloads Restzeit aus der Datenrate.
- **Abbrechen** (Knopf im Fortschrittsfeld oder Esc): stoppt Berechnungen, KI, Vektorisierung
  und Downloads; das letzte Ergebnis bleibt erhalten.
- **Übersichtliche Seitenleiste:** Längere Erklärungen sind eingeklappt und lassen sich je Abschnitt
  über das ⓘ in der Überschrift einblenden (Zustand wird gemerkt). Statusmeldungen bleiben sichtbar.
  Reihenfolge wie die Verarbeitung: Modus, dann **Vorbereitung** (Restaurieren, Verzerrung korrigieren, KI-Vergrößerung,
  Freistellen, Filter, Bildanpassung, Gesichtszüge; anfangs zu), die Regler des Modus (eigener Bereich, benannt nach dem Modus wie „Linien“
  oder „Zeichnung“; eingeklappt zeigt die Kopfzeile das Verfahren; im Modus Fläche ausgeblendet), **Vektorisierung** und
  **Formen verbessern** (Kopfzeile zeigt geänderte Werte), **Schrift & Konturen** (Schrift & Logos,
  Motivkontur, Umrisslinie als kompakte Checkboxen; wirken auf das Ergebnis) und **Ausgabe**
  (Größe, Formate, Stickdatei). Jeder Bereich ist zur Orientierung leicht in einer eigenen Farbe getönt
  (Vorbereitung blau, Modus rosa, Vektorisierung violett, Formen türkis, Schrift & Konturen orange, Ausgabe grün; Kopfzeile
  mit Farbstreifen links, `--tint` in `styles.css`). Alle sind einklappbar. Eingeklappt zeigt die Kopfzeile, was eingeschaltet ist, ein Punkt
  markiert Abweichungen vom Standard. Bei jedem Start der App (Handy und PC) sind alle Bereiche
  eingeklappt. **Zurücksetzen** klappt überall alle Bereiche ein. Ein Icon-Knopf im festen Preset-Kopf
  klappt alle Bereiche auf bzw. ein. Die Tour klappt Bereiche
  bei Bedarf auf. KI-Modelle und Leistung liegen im Zahnrad-Menü oben rechts; die Historie-Spalte
  bleibt eingeklappt, solange sie leer ist.
- **KI-Modelle verwalten** (Zahnrad ⚙ oben rechts → „KI-Modelle…“): Dialog mit allen Modellen nach
  Gruppen, Größe, Lizenz und RAM-Bedarf; Modelle laden oder entfernen.
- **Zwischenspeicher:** KI-Ergebnisse werden pro Bild gemerkt – Umschalten geht sofort.
- **Festplatten-Cache** (Zahnrad ⚙ oben rechts → „Leistung…“, abschaltbar): jedes KI-Ergebnis wird mit einem
  Fingerabdruck der Eingabe gespeichert (max. 2 GB, älteste Einträge fliegen zuerst raus).
  Ein erneut geöffnetes Bild oder ein Historie-Eintrag muss nicht neu berechnet werden, auch
  nach einem Neustart. „Cache leeren“ löscht ihn.
- **GPU-Beschleunigung** (Zahnrad ⚙ oben rechts → „Leistung…“, Standard an außer unter Linux): Windows → DirectML, Mac mit
  Apple-Chip → CoreML. Scheitert ein Modell auf der GPU, rechnet es automatisch auf der CPU
  weiter und wird dafür dauerhaft vorgemerkt (Einschalten der GPU setzt das zurück).
  **Absturzschutz:** Stürzt der KI-Prozess während einer GPU-Berechnung ab, wird sie sofort auf
  der CPU wiederholt. Reißt ein Absturz die ganze App mit, steht das Modell noch als
  `gpuInFlight` in `prefs.json`; beim nächsten Start wird es auf die CPU verlegt und ein
  Hinweis angezeigt. Die
  Anzeige nennt, welche Modelle auf der GPU liefen. Linux: WebGPU über Vulkan, experimentell
  und standardmäßig aus (auf schwachen integrierten Grafikkarten nicht schneller als die CPU).
  Intel-Macs: nur CPU.
- **Updates:** Beim Start (nach 5 s) und danach alle 24 Stunden fragt Pic2Laser die neueste
  GitHub-Release ab. Ist sie neuer, erscheinen ein Hinweis und „Update x.y.z“ in der Kopfzeile; der
  Dialog zeigt die Release-Notizen. Geladen wird erst nach „Aktualisieren“ – dann aber ohne weiteres
  Zutun: Die passende Datei (Windows-Installer bzw. portable EXE, Mac-ZIP für Apple Silicon/Intel,
  Linux-AppImage; SHA-256 aus der GitHub-API geprüft, abbrechbar) landet in `<userData>/updates` und wird
  per „Jetzt neu starten“ sofort oder beim nächsten Beenden installiert:
  Windows-Installer still (`/S --updated`, bei Installation für alle Benutzer mit UAC-Abfrage),
  portable EXE wird ersetzt (alte als `.old`, beim nächsten Start gelöscht), macOS tauscht das
  `.app`-Paket nach dem Beenden aus, AppImage wird ersetzt. Geht das nicht (Entwicklung, App direkt aus
  „Downloads“ gestartet, kein Schreibrecht), lädt der Dialog die Datei in den Download-Ordner und
  zeigt sie bzw. startet den Windows-Installer. Fehlt eine passende Datei, öffnet sich die
  Download-Seite. Klick auf die Versionsnummer = sofort prüfen.
- **Kacheln überlappend:** Bei KI-Vergrößerung und Entrauschen wird die nächste Kachel schon
  angefragt, während die vorige ausgewertet wird.
- **Schnelle Vektorisierung:** Das Binärbild geht direkt an Potrace (kein PNG-Umweg), Füllung und
  Umrisslinie laufen parallel in eigenen Prozessen. Vektorisierungs- und KI-Prozess werden beim
  Start vorgestartet. `trace-worker.js` enthält eine ergebnisgleiche Neufassung des npm-Pakets
  `potrace` (Typed Arrays statt Objekten, Bild als Bitfeld); die Reihenfolge der Rechenschritte
  darf nicht geändert werden, sonst weichen die Pfade in den letzten Stellen ab (`npm test` vergleicht mit dem Paket).
- **Schnelle Bildverarbeitung und Stichplanung:** Verbreitern, Glätten, Mittellinien, Farbtrennung
  und Abstandsfelder rechnen über Zeilenabschnitte und nur dort neu, wo sich etwas geändert hat.
  Die Ergebnisse sind gleich wie bei der ausführlichen Rechnung.
- **Farbtrennung in WebAssembly:** Histogramm, k-Means, Glätten, Kleinstflächen und Ebenenmasken des
  Modus Farben laufen als Rust-Code (`wasm/colors`). `colors.js` steuert den Ablauf und entscheidet über
  Garne, Bearbeitungen und Namen. Nach sehr großen Bildern wird der WASM-Speicher wieder freigegeben.

## Handy-Zugriff (Browser im Heimnetz)

- **⚙ → Handy-Zugriff…** schaltet einen kleinen Webserver im Hauptprozess ein (`src/main/web-server.js`,
  nur Node `http`, keine Abhängigkeit). Er liefert die Oberfläche aus `src/renderer` aus und bietet
  dieselben Endpunkte wie `preload.js` an. Am Handy laufen Oberfläche, Bildverarbeitung und
  Stichplanung (Web Worker), Vektorisierung, KI-Modelle, Historie, Presets und „An LightBurn“ am PC.
- **Verbinden:** Der Dialog zeigt einen QR-Code mit `http://<PC-Adresse>:47811/#t=<Zugangscode>`.
  Der Code steht im #-Teil (wird nie an einen Server geschickt), das Handy merkt ihn sich und
  entfernt ihn aus der Adresszeile. Bei mehreren Netzwerken ist die Adresse wählbar.
  Port belegt → ein freier Port.
- **Ohne QR-Code:** Der Dialog zeigt die Adresse und den Zugangscode (in Vierergruppen), beides mit
  „Kopieren“. Öffnet das Handy die Adresse ohne gespeicherten Code, fragt die Seite danach.
  Striche, Leerzeichen und Großschreibung sind egal, O und I/L werden als 0 und 1 gelesen.
  Ein falscher oder veralteter Code führt wieder zur Eingabe.
- **QR-Code abfotografieren:** Unter dem Eingabefeld für den Code steht „📷 QR-Code fotografieren“. Praktisch,
  wenn die Seite schon offen ist (Lesezeichen, Home-Bildschirm) und nach einem neuen Code fragt. Ein Live-Kamerabild
  (`getUserMedia`, `BarcodeDetector`) gibt es nur über HTTPS, darum nimmt das Handy über `<input capture>` ein
  Foto auf. `web-api.js` lädt dann erst `vendor/qr-decode.js` (Leser aus dem Paket „qr“ von Paul Miller, MIT,
  als klassisches Skript gebündelt) und sucht den QR-Code im Foto in mehreren Größen (längste Seite 1200, 2000,
  800, 3000 px). Gelesen wird der Code aus `#t=…`, die Adresse im QR-Code selbst ist egal. Ohne passenden
  QR-Code erscheint ein Hinweis, das Eingabefeld bleibt.
- **Sicherheit:** Standardmäßig aus. Nur Gegenstellen aus privaten Netzen (10/8, 172.16/12,
  192.168/16, 169.254/16, fc00::/7, fe80::/10, localhost). Jeder API-Aufruf braucht den Zugangscode
  (`Authorization: Bearer`, Vergleich in konstanter Zeit). Der Code hat 20 Zeichen aus Ziffern und
  Kleinbuchstaben ohne i, l, o, u (Crockford-Base32, 100 Bit) und lässt sich so auch abtippen. Keine CORS-Freigaben.
  Ausgeliefert werden nur Dateien unterhalb von `src/renderer` mit bekannter Endung.
  Dateidialoge, Dateimanager, Drag & Drop, „Download-Seite öffnen“ am PC und die Freigabe selbst sind im
  Browser gesperrt (`DESKTOP_ONLY` in `main.js`). „Neuer Zugangscode“ macht alte QR-Codes ungültig.
- **Updates vom Handy:** `update-state/check/download/cancel/install` sind auch im Browser frei, der
  Hauptprozess schickt `update-state` zusätzlich ans Handy. Dort erscheinen derselbe Knopf und Dialog wie am PC.
  Ans Handy geht der Status ohne Pfade am PC (`webUpdateState` in `main.js`: ohne `file`/`staged`, Pfade in
  Fehlermeldungen durch „…“ ersetzt, auch bei abgelehnten Aufrufen), dazu `remoteInstall` und `installing`.
  - Installieren vom Handy nur, wenn es ohne Klick am PC durchläuft und Pic2Laser selbst neu startet:
    automatisches Update ohne Administratorrechte (`remoteInstallable`). Mit UAC-Abfrage (`elevate`),
    Windows-Installer-Fenster oder Datei von Hand lädt das Handy nur herunter, installiert wird am PC; der
    Hauptprozess lehnt `update-install` vom Handy dann ab.
  - Vor dem Neustart meldet der PC „Das Update wird vom Handy aus installiert …“ (`update-remote-install`)
    und wartet 3 s, damit jemand am PC es mitbekommt.
  - Nur ein Installer: `updater.install()` läuft nur einmal, weitere Aufrufe (PC und Handy gleichzeitig,
    doppelt getippt, auch während der 3 s) tun nichts.
  - `web-hello` enthält die App-Version. Das Handy merkt sich die Version beim ersten Verbinden und lädt die
    Seite neu, sobald nach einem Neuverbinden eine andere Version läuft (auch nach einem Update am PC).
    Kommt nach „Jetzt neu starten“ dieselbe Version zurück und installiert der PC nicht (`installing`), meldet
    das Handy, dass nichts installiert wurde. Als „wird aktualisiert“ gilt eine Unterbrechung erst, wenn der PC
    die Installation angenommen hat; ein Netzwerkfehler beim Anstoßen erzwingt ein Neuverbinden, das es klärt.
  - Nach jedem Neuverbinden holt das Handy den Update-Status neu (Ereignisse während der Unterbrechung fehlen).
  - „Download-Seite“ öffnet die Release-Seite im Browser des Handys (nur `github.com/lopelex/pic2laser/`).
- **Symbol und Home-Bildschirm:** `index.html` verweist auf `icons/` (aus `logo/icon.svg` gerendert) und auf
  `manifest.webmanifest` (`display: standalone`, `start_url: ./`). Favicons: SVG, 32 px und 192 px
  (Chrome nimmt für Verknüpfungen das größte Raster-Favicon). `apple-touch-icon.png` (180 px) und
  `icon-maskable-*.png` füllen die ganze Fläche ohne durchsichtige Ecken, das Motiv liegt bei den
  maskable-Symbolen im sicheren Kreis (78 %). Im Manifest stehen die PNGs (192/512, any + maskable) vor dem SVG. Kein Service Worker: Der braucht HTTPS
  (oder localhost), der Server läuft aber über HTTP im Heimnetz. Eine installierbare PWA bietet Chrome
  deshalb nicht an; Android legt nur eine Verknüpfung an (öffnet im Browser), iOS öffnet die Seite vom
  Home-Bildschirm ohne Browserleisten, mit eigenem Speicher (Zugangscode dort einmal eingeben).
- **Historie abgeglichen:** Nach jedem Speichern, Duplizieren, Umbenennen, Löschen oder Leeren
  schickt der Hauptprozess `history-changed` an das Fenster und an das verbundene Gerät. Beide laden die
  Liste neu (`HISTORY_CHANGES` in `main.js`, `onHistoryChanged` in `app.js`). Ein am Handy gesicherter
  Eintrag erscheint so sofort am PC und umgekehrt. Wurde der gerade geöffnete Eintrag anderswo gelöscht,
  gilt das Bild wieder als ungespeichert.
- **Ein Gerät gleichzeitig:**
  - Wer den Ereignisstrom zuletzt öffnet, ist aktiv. Andere Sitzungen bekommen 409, das vorige Gerät
    einen Hinweis mit „Neu laden“, um wieder zu übernehmen. Der Dialog am PC zeigt, welches Gerät
    verbunden ist.
  - Ist gerade kein Strom offen (Bildschirm gesperrt, WLAN gewechselt), antwortet der Server mit 503.
    `web-api.js` verbindet dann neu und wiederholt den Aufruf, statt „anderes Gerät“ zu melden.
- **Getrennte Vektorisierung:** Das Handy hat eigene Potrace-Prozesse (`webTracers` in `main.js`).
  Aufträge von PC und Handy verdrängen sich nicht, „Abbrechen“ stoppt nur die Vektorisierung des
  eigenen Geräts. Der KI-Prozess ist gemeinsam: Dort stoppt „Abbrechen“ auch die Berechnung des
  anderen Geräts.
- **Sitzungsende:**
  - Wird das Handy abgelöst, die Freigabe ausgeschaltet oder ein neuer Code erzeugt, bricht seine
    Vektorisierung sofort ab.
  - Nach einem Verbindungsabbruch erst, wenn es nicht innerhalb von 30 s mit derselben Sitzung
    zurückkommt. Verbindet in dieser Frist ein anderes Gerät oder geht die Freigabe aus, sofort.
  - Ein Ersatzprozess wird dann nicht vorgestartet.
  - KI-Berechnungen des Handys laufen im gemeinsamen KI-Prozess zu Ende, ihr Ergebnis wird verworfen.
  - Nach „Neuer Zugangscode“ fragt das Handy direkt nach dem neuen Code
    (Ereignis `web-token-changed`, nicht „anderes Gerät“).
- **Port gemerkt:** War 47811 belegt, wird der stattdessen genutzte Port gespeichert. Lesezeichen und
  gespeicherter Code am Handy passen so auch nach einem Neustart.
- **Im Browser anders:**
  - „Bild öffnen“ nutzt die Dateiauswahl, „Kamera“ die Kamera-App des Handys
    (`<input capture>`, ohne HTTPS möglich).
  - „Exportieren“ lädt herunter, mehrere Formate als ZIP (ohne Kompression, in `web-api.js`).
  - „SVG speichern“ in der Historie lädt das SVG herunter.
  - „Historie leeren“ fragt im Browser nach.
  - Herausziehen, Speicherordner und Updates gibt es nicht.
- **Handy-Ansicht** (unter 760 px Breite, auch im Fenster):
  - Kopfzeile nur mit Symbolen, Vorschau oben, Einstellungen darunter.
  - Leiste unten: *Bearbeiten* · *Vorschau* (groß) · *Historie* (ganze Seite).
  - Startfläche ohne „Bild hierher ziehen“: zwei große Knöpfe **Foto aufnehmen** und **Bild auswählen**.
  - Presets in einer Zeile: *Lasern | Sticken*, Auswahl, **⇕** (alle Bereiche auf/zu) und **⋯**, beide
    Knöpfe so hoch wie die Auswahl. Hinter ⋯ liegen Preset speichern, Preset löschen und Einstellungen
    zurücksetzen als Menü mit Beschriftung.
  - Die Vorschau-Leiste (Geteilt · Original · Ergebnis, Zoom, Einpassen) schwebt halbtransparent oben
    über dem Bild. Das oberste Bild beginnt darunter, die Beschriftungen „Original“/„Ergebnis“ entfallen.
  - Die Statuszeile (Pixel, mm, DPI, Größe, Rechenzeit) steht als kleines Schild unten links in der
    Vorschau; `bindMobileTabs` hängt sie dafür in die Vorschau um.
  - Kopfzeile 42 px, Leiste unten 42 px mit Text neben dem Symbol.
  - Historie: Suche, Sortierung und „Leeren“ in einer Zeile. Einträge mit größerem Bild, Name bis zwei
    Zeilen und den Knöpfen (SVG, Umbenennen, Duplizieren, Vereinigen, Löschen) in einer Reihe darunter.
  - Ansicht je Seite: *Bearbeiten* zeigt **Geteilt** (Original und Ergebnis übereinander),
    *Vorschau* nur das **Ergebnis**. Wer umschaltet, behält die Wahl für diese Seite bis zum Neuladen
    (`mobileViewModes` in `app.js`).
  - Zwei Finger zoomen, ein Finger verschiebt. Der Bildpunkt zwischen den Fingern bleibt dabei fest
    (absolut gerechnet, nicht schrittweise – sonst laufen gerundete Scrollpositionen weg).
  - Fortschritt und „Abbrechen“ unten über der Leiste.
- **Regler mit dem Finger** (alle Touch-Geräte, `pointer: coarse`): Der Regler selbst nimmt keine
  Berührung an. Nur waagrechtes Ziehen verstellt ihn, und zwar relativ, ohne Sprung an die Fingerposition.
  Senkrecht wird gescrollt, bloßes Antippen tut nichts. −/+ zählen beim Loslassen, nicht schon beim
  Aufsetzen (gedrückt halten wiederholt). So verstellt Scrollen durch die Einstellungen nichts mehr
  (`bindTouchSliders` in `app.js`).
  - Größere Bedienelemente.
  - **Vollbild** (⚙ → Vollbild, nur im Browser): blendet Adress- und Navigationsleiste aus, unter
    Android auch die Systemleiste (`requestFullscreen` mit `navigationUI: 'hide'`, geht ohne HTTPS).
    Eingeschaltet gemerkt (localStorage). Nach dem Neuladen geht der erste Tipp wieder ins Vollbild,
    denn ohne Nutzeraktion lässt der Browser es nicht zu. Verlassen per Zurück-Geste oder Menü schaltet
    das ab. Auf dem iPhone kennt Safari die API für Seiten nicht, dort fehlt der Menüpunkt.
  - Dialog „Stickparameter je Farbe“: oben die Stichvorschau (zwei Finger zoomen, ein Finger verschiebt,
    der Stichpunkt zwischen den Fingern bleibt fest), darunter umschaltbar **Farben** (Stoff, Faden
    schneiden, Farbliste) oder **Gewählte Farbe** (Automatik-Begründung und Regler). Ein Tipp auf eine
    Farbe öffnet direkt ihre Einstellungen, das Häkchen schaltet sie nur ein oder aus.
  - Handbuch: Kopf mit ✕ oben rechts, darunter **Inhalt** · Suche · **Tour starten**. Das
    Inhaltsverzeichnis liegt über dem Text und schließt sich nach Antippen eines Kapitels.
    Beim Öffnen springt der Cursor nicht ins Suchfeld (sonst verdeckt die Tastatur das Handbuch).
- **Übertragung:** `src/renderer/wire.js` bildet den Structured Clone von IPC nach. Ein JSON-Kopf,
  dahinter die Typed Arrays roh (8-Byte-ausgerichtet), dazu BigInt, NaN und Infinity. Ereignisse
  (`model-progress`) kommen über einen offenen `POST /api/events`-Strom
  (`[Länge][Wire-Nachricht]`, alle 25 s ein Lebenszeichen). Bricht die Verbindung ab, verbindet
  `web-api.js` neu. Bis dahin warten neue Aufrufe.
- **Firewall:** Windows und macOS fragen beim ersten Einschalten eventuell, ob Pic2Laser Verbindungen
  annehmen darf.

## Anpassung an den Rechner

- Gesamter und **tatsächlich verfügbarer Arbeitsspeicher** wird je System ermittelt (macOS
  `vm_stat`, Linux `MemAvailable`, Windows) und angezeigt.
- **Leistungsstufe** niedrig / mittel / hoch bestimmt Arbeits- und Kachelgrößen, maximale
  Bildgröße, gleichzeitig geladene Modelle und Threads.
- Vor jeder KI-Berechnung wird der freie Speicher mit dem **gemessenen Bedarf des Modells**
  verglichen. Reicht er nicht, wird stufenweise Speicher freigemacht: zuerst alle anderen
  geladenen Modelle freigeben, dann den KI-Prozess neu starten (gibt wirklich allen Speicher
  an das System zurück). Erst wenn auch das nicht reicht, gibt es eine verständliche Meldung
  statt eines Absturzes.
- Geht beim Rechnen doch der Speicher aus oder beendet das System den KI-Prozess, wird er
  frisch gestartet und die Berechnung einmal wiederholt.
- „Motiv – beste Qualität“ (BiRefNet, ca. 6,7 GB) weicht nur dann auf „Motiv – gut & sparsam“
  (BEN2, ca. 3 GB) aus, wenn trotz aller Freigaben nicht genug Speicher frei wird; reicht auch
  das nicht, auf „Motiv – präzise“ (IS-Net, ca. 0,75 GB). Ein Hinweis nennt das tatsächlich verwendete
  Modell. Die Kette steht in `SEG_FALLBACK` (src/renderer/app.js).

## KI-Modelle

| Mitgeliefert | Download bei Bedarf (geprüft per SHA-256) |
|---|---|
| U²-Net, Informative Drawings (anime), Real-ESRGAN, MobileSAM, UltraFace, YuNet, PaddleOCR-Detektor | Informative Drawings (contour, opensketch), U²-Net Portrait, TEED, MODNet, IS-Net, BiRefNet lite, BEN2 Base, SAM 2.1 Small, Depth Anything V2 Small, SCUNet, LaMa, RestoreFormer++; **nicht kommerziell:** Depth Anything V2 Base/Large, CodeFormer, BiSeNet Face Parsing |

- Mitgelieferte Modelle und die Standard-Auswahl sind für kommerzielle Nutzung lizenziert (MIT, Apache-2.0, BSD-3).
- Modelle mit nicht-kommerzieller Lizenz sind nur zusätzlich wählbar (nie Standard), werden nicht mitgeliefert,
  sondern bei Bedarf von der Quelle geladen, und sind in der Auswahl („· NC“ mit orangem Hinweis) und im
  Modell-Dialog (orange Lizenz) gekennzeichnet. In der Registry (`src/main/models.js`) tragen sie `nc: true`.
- Im Bereich „KI-Modelle“: Status, Größe, Speicherbedarf; Laden und Entfernen per Klick.

## Schriften

- **31 zusätzliche Strichschriften** (Zahnrad ⚙ → „Schriften…“) zum Laden und Entfernen wie die KI-Modelle: Dialog mit
  Schriftprobe, Lizenz und Größe je Schrift. Mitgeliefert wird nur die eigene Strichschrift.
- **Quelle** ist [svg-fonts](https://gitlab.com/oskay/svg-fonts) (Hershey Text). Geladen wird zuerst eine bitgleiche Kopie
  über jsDelivr, weil GitLab nach wenigen Downloads je IP-Adresse sperrt (HTTP 429), sonst das Original; beide auf einen
  Commit festgelegt und per SHA-256 geprüft. Lizenzen: SIL Open Font License 1.1 bzw. die freie Hershey-Lizenz, beide erlauben gewerbliche Nutzung.
- **Laden bei Bedarf:** Braucht eine Zeichnung (auch aus Preset oder Historie) oder eine Testvorlage eine fehlende Schrift,
  wird sie geladen. Ohne Netz zeichnet die mitgelieferte, mit Hinweis unter dem Stil; der nächste Versuch folgt
  frühestens nach 30 s, auch nach „Abbrechen“. Eine Quelle, die 8 s lang nichts schickt, gilt als nicht erreichbar.
  Testvorlagen zeigen dann nur die Vorschau in der mitgelieferten Schrift, Speichern und Senden brechen
  mit einer Meldung ab. Wird die Schrift später geladen, zeichnet die App neu. „Abbrechen“ stoppt auch Schrift-Downloads.
- **Beschädigte Dateien** (Größe im Status, SHA-256 beim Lesen geprüft) werden beim nächsten Gebrauch neu geladen.
- **PC und Handy** zeigen denselben Stand: Nach Laden und Entfernen geht `fonts-changed` an Fenster und Handy.
- **Gelesen** werden die SVG-Schriften in `fonts.js` (`Fonts.parse`), gemessen in Versalhöhen. Kerning und Ligaturen werden
  nicht ausgewertet, Zeichen, die es in der Schrift nicht gibt, entfallen.

## Plattformen

- Windows (Installer und portable EXE), macOS (Apple Silicon und Intel), Linux.
- Auf Rechnern ohne native KI-Laufzeit (z. B. Intel-Macs) laufen die Modelle automatisch über
  WebAssembly.

---

# Für Entwickler: direkt weitermachen

Dieser Teil erklärt, wie die App aufgebaut ist und wo man was ändert. Einstieg, Build und
Modell-Lizenzen stehen in der [README](README.md), offene und behobene Fehler in [BUGS.md](BUGS.md).

## Schnellstart

```bash
npm install
npm start                      # App starten (Electron)
PIC2LASER_SIMULATE_RAM_MB=8192 npm start   # kleineren Rechner simulieren
PIC2LASER_GPU_EP=webgpu npm start          # anderen GPU-Beschleuniger erzwingen (Test, z. B. unter Linux)
npm run dist:win | dist:mac | dist         # Installer bauen → dist/
```

Es gibt keinen Build-Schritt für den eigenen Code (kein Bundler, kein TypeScript) und keine
automatischen Tests: Änderungen werden durch Starten der App geprüft. Unter Windows/Linux ist
das Anwendungsmenü ausgeblendet (`Menu.setApplicationMenu(null)` in main.js); für DevTools dort
vorübergehend `mainWindow.webContents.openDevTools()` einfügen.

## Prozesse und Dateien

```
Main-Prozess (src/main/main.js)
 ├─ Utility-Prozess trace-worker.js   Potrace-Vektorisierung
 │   └─ shape-fit.js                  „Formen begradigen“: Geraden/Bögen/Kreise/Ellipsen anpassen
 ├─ Utility-Prozess model-worker.js   KI-Inferenz (onnxruntime-node mit DirectML/CoreML oder CPU,
 │                                    sonst onnxruntime-web/WASM)
 ├─ models.js                         Modell-Registry, Downloads, Steuerung des KI-Prozesses
 ├─ fonts.js                          Zusätzliche Schriften: Download, Status, Entfernen
 ├─ download.js                       Geprüfter, abbrechbarer Download für Modelle und Schriften
 ├─ result-cache.js                   Festplatten-Cache der KI-Ergebnisse (SHA-256 der Eingabe)
 ├─ prefs.js                          App-Vorlieben: GPU, Cache, auf der GPU gescheiterte Modelle
 ├─ resources.js                      RAM/CPU → Leistungsstufe und Grenzen
 ├─ updater.js                        Update-Prüfung (GitHub-Releases), Download, Installation je System
 ├─ web-server.js                     Handy-Zugriff: Oberfläche + Endpunkte über HTTP im Heimnetz
 └─ preload.js                        window.api (contextIsolation + sandbox)
Renderer (src/renderer/index.html, klassische <script>-Tags, globale Module)
 ├─ app.js            Oberfläche, Zustand, Ablauf eines Durchlaufs, Export, Historie
 ├─ processing.js     Bildverarbeitung (Anpassungen, Schwellwert, Dithering, Kanten, Umriss)
 ├─ segmentation.js   Masken, Freistellen nach Farbe, Himmel entfernen, Klickpunkte
 ├─ perspective.js    Verzerrung korrigieren: Entzerren (flach/Zylinder), Ecken erkennen (Fenster, Worker, Tests)
 ├─ colors.js         Modus Farben: Farbreduktion, Garnpalette, Aufräumen, Ebenenmasken (nur im Worker)
 ├─ linework.js       Linien-Werkzeuge: SVG-Pfade auflösen, Schraffur, Beschneiden, Ordnen, Strichschrift (Fenster, Worker, Tests)
 ├─ fonts.js          Zusätzliche Schriften: Katalog und Leser für SVG-Schriften (Fenster, Worker, Tests; Katalog auch im Main-Prozess)
 ├─ font-previews.js  Schriftproben für den Dialog, erzeugt mit `npm run build:fonts`
 ├─ filters.js        Filter vor der Umwandlung (Worker; im Fenster nur die Liste der Filter und Regler)
 ├─ art.js            Modus Zeichnung: alle Zeichenstile mit ihren Reglern (Worker; im Fenster nur die Liste der Stile)
 ├─ svg-geo.js        Formen einer SVG-Datei für „SVG-Zeichnung“ (nur im Fenster, braucht das DOM)
 ├─ gcode.js          G-Code aus dem Ergebnis-SVG (Worker), Ebenenliste und Testvorlagen (Fenster)
 ├─ testsheet.js      Testvorlagen: Ausrichtung und Linienabstand
 ├─ ai.js             Vor-/Nachbereitung aller KI-Modelle, ruft window.api.models.run
 ├─ restore.js        Altes Foto restaurieren
 ├─ encoders.js       SVG/PNG/JPG/BMP mit mm/DPI
 ├─ embroidery.js     Stickdateien: SVG-Pfade → Füllstich/Konturfüllung/Satin/Steppstich, PES-, DST-, EXP-, JEF- und VP3-Ausgabe, Stichvorschau
 ├─ pipeline-worker.js  Web Worker: führt processing/encoders/segmentation im Hintergrund aus
 ├─ wire.js           Übertragungsformat (Typed Arrays) für den Handy-Zugriff, auch im Main-Prozess
 ├─ web-api.js        im Browser: window.api über fetch statt preload.js (im Fenster wirkungslos)
 ├─ vendor/qrcode.js  QR-Code-Erzeugung (qrcode-generator, MIT) für den Dialog „Handy-Zugriff“
 ├─ vendor/delaunator.js  Delaunay-Triangulierung (Mapbox, ISC) für Netz, Zellen, Dreiecke (nur im Worker)
 └─ vendor/qr-decode.js  QR-Code lesen (qr von Paul Miller, MIT) für „QR-Code fotografieren“ im Browser
```

Neue `ipcMain`-Endpunkte in `main.js` immer über `ipc.handle(…)` anlegen: Das registriert sie für das
Fenster und für den Handy-Zugriff. Was nur im Fenster Sinn ergibt, kommt in `DESKTOP_ONLY`. Im Browser
braucht ein neuer Kanal außerdem einen Eintrag in `web-api.js`.

Die Renderer-Module sind IIFEs, die ein globales Objekt anlegen (`Processing`, `AI`,
`Segmentation`, `Restore`, `Encoders`). `processing.js`, `encoders.js` und `segmentation.js`
werden sowohl im Fenster als auch im Web Worker geladen (`importScripts`) – dort also kein DOM
verwenden, nur `OffscreenCanvas`. Die Content-Security-Policy erlaubt nur lokale Skripte.

## Ablauf eines Durchlaufs (`runProcess` in app.js)

Jede Einstellungsänderung ruft `setSetting` → `scheduleProcess` (120 ms entprellt) → `runProcess`.

1. `state.generation` wird erhöht; jeder Schritt prüft danach `stale()` und bricht ab, wenn
   inzwischen ein neuerer Durchlauf begonnen hat. `syncPerspective` sucht bei „Verzerrung korrigieren“
   fehlende Ecken und entzerrt das Bild im Pipeline-Worker (eigene Spur `persp`). Das Ergebnis ersetzt
   `state.source.bitmap`/`url` (das unveränderte Bild bleibt in `state.source.raw`) und leert den
   Cache – alle folgenden Schritte sehen nur noch das entzerrte Bild.
2. `refreshSystem` + `applyLimits`: Grenzen der Leistungsstufe anwenden.
3. `planSteps` plant die Schritte mit geschätzter Dauer für Fortschritt und Restzeit (`Run`, `Timing`).
4. `workingBitmap`: Restaurieren (`restore.js`) und KI-Vergrößerung.
5. Texterkennung → Freistellen (`ensureMask`) → Originalansicht → Gesichtserkennung.
6. `contentSource`: je nach Modus KI-Strichzeichnung, Tiefenkarte oder das Bild selbst. Im Modus Zeichnung liefert
   `artMaps` dazu die KI-Karten für Umrisse und Form.
7. `Pipeline.render` im Web Worker: Rasterergebnis, PNG für Potrace, Silhouette für die Umrisslinie.
8. `window.api.trace` (Potrace im Utility-Prozess) für Fläche/Linien und die Umrisslinie.
9. `Encoders.svgDocument` baut das SVG; das Ergebnis landet in `state.baseResult`.
10. `composeMerged`: ist ein Historie-Eintrag zum Vereinigen gewählt (`state.merge`), legt der
    Web Worker (`merge` in pipeline-worker.js) beide Ebenen übereinander, ggf. folgt Potrace.
    Das angezeigte Ergebnis steht in `state.result`; Vorschau und Statuszeile werden
    aktualisiert, Drag-Dateien vorbereitet (`scheduleDragPrepare`). Reihenfolge und Deckkraft
    rufen nur `scheduleMerge` → `composeMerged` auf, ohne neue Umwandlung.

KI-Zwischenergebnisse liegen pro Bild in `state.cache` (Promise je Schlüssel, siehe `KEYS` und
`cached()`); sie werden beim Laden eines neuen Bildes geleert. Abbrüche werden als Fehler mit
der Meldung `cancelled` weitergereicht und von `isCancelled()` still ignoriert.

**Abbrechen** (`cancelAll`): erhöht `state.generation`, beendet den Web Worker
(`Pipeline.cancel`) und ruft `window.api.cancelAll` → Main bricht Vektorisierung,
laufende KI-Jobs (nur wenn der Prozess rechnet) und Downloads ab.

## Zustand und Einstellungen

- `DEFAULTS` (Anfang von app.js) enthält alle Einstellungen mit Standardwerten. Sie werden in
  `localStorage` (`pic2laser.settings`) gespeichert, UI-Zustand unter `pic2laser.ui`, ob die
  Einführungstour schon lief unter `pic2laser.tourSeen` (`tour.js`).
- Bedienelemente in `index.html` mit `data-key="<einstellung>"` werden von `bindControls`
  automatisch angebunden (Checkbox → bool, Range/Number → Zahl, sonst Text).
  Anzeige-Formatierung der Regler in `FORMATTERS`.
- `state` hält Bild, Ergebnis, Cache, Modelle, Systemprofil, Presets und Historie.
- Klickpunkte (`bgSeeds`, `samPoints`) gehören zum Bild, nicht zum Preset (`PER_IMAGE_KEYS`).

## Daten auf der Platte (`<userData>`)

| Pfad | Inhalt |
|---|---|
| `presets.json` | eigene Presets |
| `history/<uuid>/` | `meta.json` (inkl. `merge`), `original.<ext>`, `result.svg`, `result.png`, `thumb.png` |
| `models/` | heruntergeladene Modelle (`.part` während des Downloads) |
| `fonts/` | heruntergeladene Schriften (`<id>.svg`) |
| `ai-cache/` | Festplatten-Cache der KI-Ergebnisse (`<sha256>.bin`) |
| `updates/` | geladenes Update bis zur Installation (beim nächsten Start gelöscht) |
| `prefs.json` | GPU an/aus, Cache an/aus, Modelle, die nur auf der CPU laufen, Zeit der letzten Update-Prüfung |
| `<temp>/pic2laser-drag/` | vorbereitete Dateien für Drag & Drop |
| `<temp>/pic2laser-lightburn/` | zuletzt an LightBurn gesendete Dateien (beim nächsten Senden und beim Beenden gelöscht) |

## Typische Erweiterungen

**Neue Einstellung**
1. Standardwert in `DEFAULTS` (app.js).
2. Bedienelement mit `data-key` in `index.html`, ggf. Formatierung in `FORMATTERS`.
3. Auswerten in `processing.js` (Worker) oder im passenden Schritt von `runProcess`.
4. Ändert sie ein KI-Ergebnis, muss sie in den Cache-Schlüssel (`KEYS`) und in `planSteps`.

**Neues Preset:** Eintrag in `BUILTIN_PRESETS` (app.js) mit `group`, `name`, `desc` und
`settings` (nur die vom Standard abweichenden Werte).

**Neuer Filter:** Eintrag in `FILTERS` (filters.js) mit `id`, `name`, `desc`, `params` und entweder `tone(p)` (Kennlinie je
Kanal) oder `pixels(data, w, h, p, seen)`. Wertet der Filter das ganze Bild aus, `area: true` setzen und nur Pixel mit
`seen` (Motiv, `null` = alles) messen. Regler, Auswahl und Vorschau entstehen daraus von selbst.

**Neuer Zeichenstil:** Eintrag in `STYLES` (art.js) mit `id`, `group`, `name`, `desc`, `params` und `draw(ctx, p)`. `draw`
liefert Linienzüge `[x0, y0, x1, y1, …]` in Pixeln der Dunkelheitskarte (`ctx.T`, `ctx.mm` = mm je Pixel). Regler, Auswahl
und Tests entstehen daraus von selbst. Hat der Stil eine Strichrichtung, die id in `FORM` eintragen und `ctx.form(x, y, Ersatzwinkel)`
verwenden, wenn es gesetzt ist.

**Neues KI-Modell**
1. Eintrag in `MODELS` (src/main/models.js): `label`, `file`, `license`; für Downloads zusätzlich
   `url` (auf einen festen Commit gepinnt), `size`, `sha256`, ggf. `extra` für externe Gewichte.
   Mitgelieferte Modelle liegen in `models/`.
2. Vor-/Nachbereitung als Funktion in `ai.js`, Aufruf über `AI.run(id, feeds, outputs)`.
3. Im Ablauf (`runProcess`/`planSteps`) mit eigenem Cache-Schlüssel einbinden.
4. Lizenz muss kommerzielle Nutzung erlauben; README-Tabelle ergänzen.

**Neue Schrift:** Eintrag in `LIST` (fonts.js) mit `id`, `group`, `name`, `path`, `license`, `from`, `size`, `sha256`. Es muss eine
SVG-Schrift aus Linien mit freier Lizenz sein. Danach `npm run build:fonts` (prüft alle Downloads und schreibt die Schriftproben).

**Neuer IPC-Aufruf:** `ipcMain.handle` in main.js bzw. `register()` in models.js, dazu eine
Funktion in `preload.js` unter `window.api`.

## Konventionen

- Oberfläche, Kommentare und Commit-Meldungen auf Deutsch.
- Schwere Arbeit nie im Main- oder Fenster-Thread: Bildverarbeitung in den Web Worker,
  KI und Potrace in die Utility-Prozesse.
- Maße intern in Pixeln, ausgegeben in mm; SVG mit `width/height` in mm, Rasterbilder mit DPI.
- Bit-Konvention der Schwarz-Weiß-Ergebnisse: 1 = schwarz (wird gelasert).
- Version in `package.json` hochzählen und im Commit nennen („Version 1.1.3: …“); README,
  FUNCTION.md und BUGS.md mitpflegen.
