# Release Notes

Alle Änderungen an Pic2Laser, neueste Version zuerst. Ausführliche Beschreibung aller Funktionen:
[FUNCTION.md](FUNCTION.md), bekannte und behobene Fehler: [BUGS.md](BUGS.md).

---

## 1.34.0 – 02.01.2027

### Neu
- **Striche folgen der Form (KI):** In der „Zeichnung“ legt sich die Schraffur um Gesicht, Körper oder Gegenstand,
  wahlweise um die Form herum oder an ihr entlang. Das geht bei 16 Stilen mit Strichrichtung (einmaliger Download,
  99 MB, derselbe wie fürs Relief).
- **KI-Umrisse zu jeder Zeichnung:** Fünf KI-Modelle zeichnen klare Konturen, als eigene Ebene mit eigener
  Laserleistung oder mit den Strichen des gewählten Stils. Nur „Wellen (klassisch)“ ist ausgenommen. Dazu gibt es das
  neue Preset „Zeichnung – Stich, der der Form folgt (KI)“.
- **31 zusätzliche Schriften:** Unter **⚙ → Schriften…** lassen sich Strichschriften mit Schriftprobe herunterladen,
  von schlicht über Handschrift bis Fraktur, auch mit Kleinbuchstaben. Sie gelten für die Zeichenstile „Buchstaben“
  und „Buchstabenzeilen“ und für die Testvorlagen. PC und verbundenes Handy zeigen immer denselben Stand.
- **Sechs neue Filter:** Auto-Tonwerte, Lokaler Kontrast, Hintergrund ausgleichen (Schatten auf Papier), Flächen
  glätten, Farbe ersetzen (mit Pipette) und Tusche.

### Geändert
- Die Presets für Skizzen und Notizen, für flaue, dunkle und vergilbte Fotos und beide Pop-Art-Presets nutzen die
  neuen Filter. Ihre Ergebnisse sehen deshalb anders aus als in 1.33.0.

### Behoben
- **Downloads:** Ist die Festplatte voll oder der Ordner nicht beschreibbar, meldet Pic2Laser das jetzt, statt beim
  Laden hängen zu bleiben. Der Download wird dann auch wirklich beendet.

## 1.33.0 – 01.01.2027

### Neu
- **Modus „Zeichnung“:** 43 Zeichenstile machen aus einem Bild Linien – Kritzeln, Schraffur, Spirale, eine einzige
  Linie, Punkte, Mosaik und mehr. Stile lassen sich übereinander, nach Helligkeit oder nach Farben kombinieren.
  Geladene SVG-Dateien werden auf Wunsch direkt aus ihren Pfaden nachgezeichnet.
- **Zeichnungen sticken:** Jede Zeichnung gibt es auch als Stickdatei (PES, DST, EXP, JEF, VP3) mit Stichvorschau
  und einer Garnfarbe je Ebene. „Grundwerte für Laser | Garn“ stellt passende Abstände ein. Stile, die zu oft
  absetzen, bekommen einen Hinweis.
- **Filter mit Vorschau:** 13 Filter unter „Vorbereitung → Filter“, am eigenen Bild ausgesucht und in beliebiger
  Reihenfolge, zum Beispiel Tonwertkorrektur, Tonstufen, Unscharf maskieren und Kanten finden.
- **G-Code für GRBL-Laser:** Export in allen Modi mit Leistung, Tempo und Durchgängen je Ebene und geschätzter
  Laserzeit. Bitte zuerst auf einem Reststück testen.
- **Testvorlagen (⚙):** Ausrichtungstest und Linienabstandstest als SVG, G-Code oder direkt an LightBurn.
- **Zwei neue Ansichten:** „Überlagert“ legt das Ergebnis über das blasse Original, „Angepasst“ zeigt das Bild nach
  Freistellen, Filtern und Bildanpassung in Farbe.
- **29 neue Presets**, zum Beispiel Linolschnitt, Comic-Raster, Pop-Art, Skizze mit Schatten und „Porträt als eine
  Linie“ zum Sticken. Insgesamt sind es jetzt 113.

### Geändert
- **„Wellen“ ist jetzt ein Zeichenstil:** Der Knopf entfällt, den Stil gibt es unter „Zeichnung“ als „Wellen
  (klassisch)“. Gespeicherte Presets und die Historie liefern dasselbe Ergebnis wie vorher.
- Die **Starttour** und das **Handbuch** erklären die neuen Funktionen.

## 1.32.5 – 31.12.2026

### Verbessert
- **Schnellere Berechnung:** Pic2Laser rechnet deutlich schneller, in unseren Messungen zusammen rund 65 % weniger
  Rechenzeit (ohne KI-Modelle). Farben aus einem Foto: 0,7 statt 3,6 Sekunden, ein Logo mit Garnfarben: 0,2 statt
  1,6 Sekunden. Die Ergebnisse bleiben gleich.

### Behoben
- **Ruhige Linien:** Kleine Kreise und Innenräume von Buchstaben schrumpfen beim **Linien glätten** nicht mehr
  zusammen und verschwinden auch bei starker Glättung nicht.

## 1.32.4 – 11.12.2026

### Neu
- **Zoom bis 50 %:** Die Vorschau lässt sich kleiner als „Einpassen“ zoomen (Knöpfe, Mausrad, Pinch). Das Bild
  steht dann mittig in Original und Ergebnis, Punkte am Bildrand liegen frei.

### Behoben
- **Werkzeug-Kästen am PC:** Ist Entzerren, Maßstab, Maß prüfen oder Radieren offen, rückt das Bild unter den
  Kasten – Ecken und Punkte am oberen Rand sind wieder greifbar. Original und Ergebnis bleiben gleich groß, die
  Bildmitte bleibt beim Öffnen stehen.
- **Mittlere Maustaste (Linux):** Verschieben mit der mittleren Taste ersetzt nicht mehr das Original durch
  ein Bild aus der Zwischenablage.
- **Kreis einrasten:** Bei Scheiben mit dunklem Rand (Seitenkante, Brandkante, Schatten) rastet der Kreis auf
  der Kante der Oberseite ein; vorher war der Durchmesser bei schräg fotografierten Scheiben etwa 1,5 % zu groß.

## 1.32.3 – 10.12.2026

### Neu
- **Entzerren im Original:** Knopf **Entzerren** oben rechts im Original schaltet „Verzerrung korrigieren“
  ein und startet gleich das Anpassen der Ecken. Ein Kasten bietet Flach/Gewölbt, Wölbung, Zuschneiden,
  Neu erkennen, Aus und Kanten. Eine **Lupe** zeigt die Ecke vergrößert.
- **Ecken an die Kanten anpassen:** Die automatisch gefundenen Ecken werden in voller Auflösung genau an die
  Kanten der Fläche gelegt (auf Bruchteile eines Pixels), eine losgelassene Ecke rastet dort ein, wo sich die
  Kanten treffen – wie beim Maßstab. **Alt** setzt frei.
- **Radieren:** Kasten im Ergebnis mit **Größe**, **Rückgängig** und **Alle löschen**.
- **Handy:** Beim Ziehen von Messpunkten (Maßstab, Maß prüfen) und Ecken erscheint eine Lupe über dem Finger.

### Behoben
- **Maß prüfen** beendet jetzt „Ecken anpassen“ (blieb sonst verdeckt aktiv).
- **Handy:** Nach Maßstab, Maß prüfen, Entzerren und Radieren kommt die vorige Ansicht zurück; offene
  Werkzeug-Kästen verdecken das Bild nicht mehr.

## 1.32.2 – 10.12.2026

### Neu
- **Maß prüfen mit Lupe:** Wie im Original zeigt eine Lupe neben dem Mauszeiger die Stelle im Ergebnis
  vergrößert – bei SVG als Vektor, also auch stark vergrößert scharf; bei Rasterbildern Pixel für Pixel.

### Behoben
- **Maß prüfen auf Linien:** Auf der roten Umrisslinie und auf Konturstrichen rasten die Punkte jetzt auf
  die Mitte der Linie ein (dort fährt der Laser) statt auf ihre Innen- oder Außenkante. Messungen auf der
  Umrisslinie sind dadurch genauer.

## 1.32.1 – 10.12.2026

### Behoben
- **Handy:** Die Knöpfe **Maßstab**, **Maß prüfen** und **Radieren** lagen unter der Vorschau-Leiste und waren
  verdeckt. Sie sitzen jetzt darunter. **Maßstab** schaltet am Handy auf „Original“, **Maß prüfen** auf
  „Ergebnis“ um, damit der Messkasten das Bild nicht verdeckt.

## 1.32.0 – 10.12.2026

### Neu
- **Maßstab:** Größe nach einem bekannten Maß im Bild statt über die Gesamtbreite. **Maßstab** drücken (unter
  „Ausgabegröße“ oder oben rechts im Original), eine **Strecke** ziehen – etwa einen Lochabstand – oder beim
  **Kreis** drei Punkte auf den Rand einer Bohrung oder Münze setzen, das echte Maß bzw. den Durchmesser
  eintragen und **Skalieren** drücken. Die Breite wird passend gesetzt. Gemessen wird im entzerrten Bild; mit
  Stickformat gilt das Maß für die gestickte Länge.
- **Maß prüfen:** Knopf oben rechts im Ergebnis. Strecken und Kreise im Ergebnis nachmessen, ohne etwas zu
  ändern – angezeigt wird das Maß in der Ausgabe bzw. gestickt.
- **Einrasten an Kanten:** Messpunkte rasten an der nächsten Kante ein. Strecken-Enden rücken entlang der
  Strecke auf die Kante (Kante zu Kante wie ein Messschieber), ein Kreis wird ringsum an den Rand angepasst –
  auch bei Schrift oder Holzmaserung im Kreis. **Alt** gedrückt halten setzt einen Punkt frei.

## 1.31.0 – 03.12.2026

### Neu
- **Update vom Handy:** Gibt es eine neue Version, zeigt auch das Handy den Knopf **Update …**. Damit lädt der
  PC die neue Version, **Jetzt neu starten** installiert sie dort und startet Pic2Laser neu. Die Verbindung ist
  kurz unterbrochen, danach lädt die Seite am Handy von selbst die neue Version. Am PC erscheint vorher ein
  Hinweis. Braucht das Update eine Bestätigung am PC (z. B. Administratorrechte unter Windows), lädt das Handy
  es nur herunter – installiert wird dann am PC. Gilt ab dem nächsten Update; auf 1.31.0 selbst einmal am PC
  aktualisieren.

### Behoben
- Update-Dialog: Download-Fortschritt und Hinweis bleiben bei langen Release-Notes sichtbar (nicht mehr im
  Scrollbereich).

## 1.30.1 – 03.12.2026

### Behoben
- **Browser-Zugriff:** Auf dem Home-Bildschirm des Handys (v. a. Android) und in der installierten Web-App
  erscheint wieder das Pic2Laser-Symbol statt eines Buchstabens. Eine schon angelegte Verknüpfung einmal
  löschen und neu hinzufügen.

## 1.30.0 – 03.12.2026

### Neu
- **Ergebnis radieren:** Störende Reste wie schwarze Gehäusekanten oder Flecken vom Hintergrund lassen sich
  direkt in der Ergebnis-Vorschau wegradieren – Knopf **Radieren** oben rechts im Ergebnis oder im Abschnitt
  „Ergebnis radieren“ unter *Schrift & Konturen*. Was wegfällt, ist rot markiert. **Radiergröße** einstellbar,
  **Rückgängig** bzw. Strg/Cmd+Z, **Alle löschen**, Esc beendet. Wirkt in allen Modi auf SVG, Rasterbilder und
  Stickdateien; die Striche bleiben beim Ändern von Einstellungen erhalten und werden in der Historie gespeichert.

### Geändert
- **Scharfe Stichvorschau:** Die Stiche in der Ergebnis-Vorschau bleiben beim Hineinzoomen scharf, einzelne
  Stiche sind gut zu erkennen.
- In der Kopfzeile eines Bereichs steht nur noch ein **i**, es blendet alle Erklärungen darin ein.

### Behoben
- In der Kopfzeile „Modus“ standen mehrere **i** nebeneinander.
- „Bereiche aufhellen“: Regler einer Pinselart mit Stärke 0 lösten eine unnötige Neuberechnung samt
  KI-Strichzeichnung aus.

## 1.29.1 – 03.12.2026

### Geändert
- Beim Start der App sind alle Bereiche der Seitenleiste eingeklappt, jetzt auch am PC.
- Am Handy und in der Web-App steht der Knopf **⇕** (alle Bereiche auf-/zuklappen) direkt neben der
  Preset-Auswahl statt im Menü **⋯**. Beide Knöpfe sind so hoch wie die Auswahl.

### Behoben
- Unter Linux zeigen Titelleiste, Taskleiste und Alt+Tab wieder das Pic2Laser-Symbol statt eines
  Ersatzsymbols.

## 1.29.0 – 03.12.2026

### Neu
- **Schatten im Gesicht aufhellen** (Vorbereitung → Gesichter): Schlagschatten auf der Haut, z. B. unter
  Nase und Kinn, werden an die beleuchtete Haut angeglichen und beim Umwandeln nicht mehr zu schwarzen
  Flecken. Augen, Brauen, Nasenlöcher, Lippen, Haare und Bart bleiben dunkel. Regler **Aufhellen**.
- **Bereiche aufhellen** (Vorbereitung, eigenes Häkchen): Mit dem Pinsel im Original einzelne Stellen
  aufhellen (gelb) oder abdunkeln (blau). Aufhellen und Abdunkeln haben je eigene **Pinselgröße**,
  **Stärke** und **Weicher Rand**. Stärke und Rand lassen sich nachträglich ändern. **Rückgängig** bzw.
  Strg/Cmd+Z nimmt den letzten Strich zurück, Esc beendet das Malen. Am Handy malt ein Finger, zwei
  Finger zoomen.
- Beides wirkt in allen Modi außer Relief, auch auf die KI-Strichzeichnung. Neuer Tour-Schritt und Abschnitt
  im Handbuch.

## 1.28.0 – 02.12.2026

### Neu
- **QR-Code abfotografieren** (Handy-Zugriff): Fragt die Seite im Browser nach dem Zugangscode, z. B.
  nach „Neuer Zugangscode“ am PC oder vom Home-Bildschirm aus, öffnet **📷 QR-Code fotografieren** die
  Kamera. Den QR-Code im Dialog am PC aufnehmen, schon ist das Handy verbunden – kein Abtippen mehr.
- **Farbige Bereiche in der Seitenleiste:** Jeder Bereich ist leicht in einer eigenen Farbe getönt
  (Vorbereitung blau, Modus rosa, Vektorisierung violett, Formen verbessern türkis, Schrift & Konturen
  orange, Ausgabe grün), die Kopfzeile hat links einen Farbstreifen. So sieht man in der langen Leiste
  sofort, wo man ist.
- **Einstellungen des Modus als eigener Bereich:** Die Regler von Linien, Wellen, Farben, Relief und
  Dithering lassen sich jetzt wie die anderen Bereiche einklappen. Die Kopfzeile trägt den Namen des
  Modus und zeigt eingeklappt das gewählte Verfahren.

### Behoben
- Am Ende der Seitenleiste standen zwei Trennlinien übereinander.

## 1.27.0 – 01.12.2026

### Neu
- **Verzerrung korrigieren** (Vorbereitung → Verbesserung): zieht schräg fotografierte oder gewölbte
  Flächen gerade, bevor alle anderen Schritte laufen – Schilder, Blätter, Etiketten, Gravuren auf
  Flaschen und Bechern.
  - **Form der Fläche:** *Flach (schräg fotografiert)* oder *Gewölbt (Zylinder)* mit Regler
    **Wölbung (Bogen)**.
  - Die Ecken werden **automatisch erkannt**, auch bei abgerundeten Ecken. **Ecken anpassen** zeigt das
    unveränderte Foto mit Ziehpunkten und Hilfslinien; beim Zylinder zusätzlich Punkte auf der Mitte
    der gebogenen Kanten.
  - **Auf die Fläche zuschneiden** (Standard an): ausgeschaltet wird das ganze Foto mit entzerrt.
  - Die Ecken gelten je Bild und werden in der Historie gespeichert.
- Der Abschnitt „KI-Verbesserung“ heißt jetzt **Verbesserung**.

## 1.26.2 – 01.12.2026

### Neu
- **Farbwähler mit Pipette** (App): Ein Klick auf ein Farbfeld (Ebenenliste im Modus Farben, Aufnäher-Rand)
  öffnet einen eigenen Farbwähler mit Farbfläche, Farbton, R/G/B und Hex.
  - Die **Pipette** übernimmt die Farbe per Klick aus dem Original; eine **Lupe** zeigt dabei die Pixel
    vergrößert. Bei Garnpaletten rastet die Farbe auf das nächste Garn ein.
  - Enter oder Klick daneben übernimmt, Esc verwirft.
- **Farbe im Original anklicken** (Modus Farben): markiert die passende Farbe in der Ebenenliste.
- **Browser-Zugriff:** Symbol im Browser-Tab und auf dem Home-Bildschirm des Handys; am iPhone öffnet
  Pic2Laser vom Home-Bildschirm ohne Browserleisten.

### Behoben
- Die Pipette im Farbwähler tat in der App nichts (Electron unterstützt sie nicht). Im Browser bleibt der
  eingebaute Farbwähler, dort funktioniert seine Pipette.

## 1.26.1 – 01.12.2026

### Behoben
- **Sticken – Dialog „Je Farbe einstellen…“:** Die Stichvorschau reagiert deutlich schneller.
  - Nach dem Verstellen eines Reglers sind die Stiche etwa viermal so schnell neu geplant, besonders
    bei Satinkante, Konturfüllung und Satinsäulen.
  - Zoomen und Verschieben laufen flüssig, auch bei großen Mustern; kurz nach der Bewegung wird die
    Vorschau wieder scharf.

## 1.26.0 – 01.12.2026

### Neu
- **Pixel-Look** (Modus Farben): rastert die Farbflächen auf gleich große quadratische Felder –
  Retro-Pixel-Optik mit exakt geraden Kanten.
  - **Pixelgröße** 0,5–20 mm; jedes Feld bekommt die Farbe, die darin überwiegt.
  - **Fuge** aus: Felder einer Farbe verschmelzen zu einer Fläche (zum Sticken empfohlen, oft weniger
    Stiche als ohne Pixel-Look). Mit Fuge wird jedes Feld ein eigenes Quadrat (Mosaik-Optik).
  - Überlappung wirkt ohne Fuge, die Motivkontur rastet mit ein und liegt obenauf.
  - Deutlich kleinere SVG-Dateien – LightBurn kommt damit besser zurecht.
- **Farbpalette Graustufen** zum Lasern: Die Stufen folgen der Helligkeit, jede Ebene heißt nach ihrer
  Schwärze (z. B. *Grau 60 %*). Mit **An LightBurn** kommt jede Stufe als eigene Ebene an, dort die
  Leistung je Ebene einstellen.
- **Neue Presets:** zum Lasern *Graustufen-Gravur – Ebenen für LightBurn*, *Pixel-Logo / Icon (Retro)*,
  *Pixel-Porträt in Graustufen* und *Mosaik mit Fuge*; zum Sticken die Gruppe *Pixel-Look* mit
  *Pixel-Logo / Icon* und *Pixel-Motiv (Tier, Figur)*.

### Behoben
- **Sticken – Satinsäulen:** In seltenen Fällen landeten Stiche kilometerweit neben dem Motiv (über eine
  Million Stiche, Vorschau nur eine diagonale Linie). Trat vor allem mit Treppenkanten auf.

## 1.25.1 – 30.11.2026

### Behoben
- **Handy-Zugriff:** Öffnet man Pic2Laser am Handy zum ersten Mal ohne QR-Code, startete die
  Einführungstour sofort und verdeckte das Feld für den Zugangscode. Sie startet jetzt erst nach der
  Eingabe eines gültigen Codes.

## 1.25.0 – 30.11.2026

### Neu
- **Handy-Zugriff:** Pic2Laser lässt sich im Heimnetz freigeben und im Browser von Handy oder Tablet
  bedienen (⚙ → **Handy-Zugriff…**). Gerechnet wird weiter am PC – Vektorisierung, KI-Modelle, Historie,
  Presets und „An LightBurn“ laufen dort.
  - Verbinden per **QR-Code** oder über **Adresse und Zugangscode** zum Abtippen (beides mit „Kopieren“).
    Das Handy merkt sich den Zugang.
  - Standardmäßig aus. Zugriff nur aus dem eigenen Netz und nur mit Zugangscode; **Neuer Zugangscode**
    macht alte ungültig. Immer nur ein Gerät gleichzeitig.
  - **Kamera** öffnet die Kamera-App des Handys, **Exportieren** lädt die Datei herunter (mehrere Formate
    als ZIP), **An LightBurn** schickt das Ergebnis ins LightBurn am PC.
  - Die **Historie** gleicht sich sofort ab: Am Handy Gespeichertes erscheint gleich am PC und umgekehrt.
  - Kurze Verbindungsabbrüche (Bildschirm gesperrt, WLAN gewechselt) überbrückt die Seite selbst.
  - Beim ersten Einschalten fragt eventuell die Firewall, ob Pic2Laser Verbindungen annehmen darf.
- **Handy-Ansicht** (schmale Bildschirme):
  - Leiste unten mit **Bearbeiten** (Vorschau oben, Einstellungen darunter), **Vorschau** (groß) und
    **Historie**.
  - Zoomen mit zwei Fingern, verschieben mit einem.
  - **Regler** verstellt man durch waagrechtes Ziehen – Scrollen und Antippen verändern nichts mehr.
  - Startfläche mit **Foto aufnehmen** und **Bild auswählen**.
  - Platzsparend: Presets in einer Zeile mit **⋯**-Menü, die Vorschau-Leiste schwebt über dem Bild, die
    Bereiche starten eingeklappt.
  - Handbuch, Stickparameter-Dialog und Historie sind ans Handy angepasst. Es gibt eine eigene
    **Einführungstour**.
  - **Vollbild** (⚙ → Vollbild, Android) blendet die Leisten des Browsers aus.

### Verbessert
- **Zurücksetzen** klappt jetzt auch alle Bereiche der Seitenleiste ein.

## 1.24.1 – 29.11.2026

### Verbessert
- **Einführungstour:** neuer Schritt **„Satinstich“** mit Skizze zu Satinsäule, Satinkante und Aufnäher-Rand;
  der Schritt „Sticken“ zeigt alle fünf Stickformate (PES, DST, EXP, JEF, VP3) und erwähnt die automatische
  Satinsäule, der Dialog-Schritt nennt die neuen Sticharten und Satin-Regler. Die Tour hat jetzt 17 Schritte.
- **Handbuch:** „Aufnäher-Rand (Satin)“ im Abschnitt „Stickdatei“, Satinsäule im Modus Fläche.

## 1.24.0 – 29.11.2026

### Neu
- **Konturen nachsticken mit Stichen entlang der Kontur** (Dialog „Je Farbe einstellen…“):
  - **Satinkante** (0,5–8 mm) zu jeder Farbfläche: Satinstich am Rand und um Löcher, die Stiche stehen
    überall quer zur Kontur und drehen in Kurven mit. Die Fläche darunter wird entsprechend kleiner, an
    schmalen Stellen reicht die Kante bis zur Mitte.
  - **Konturfüllung** als neue Stichart: Die Stichreihen laufen parallel zum Rand von außen nach innen
    statt in einem festen Winkel. Mit Satinkante kombinierbar.
  - **Satinstich** für Umrisslinie und Motivkontur, mit einstellbarer Breite.
  - **Füllstich gespiegelt** (z. B. für Wappen): links der Mittelachse im Stichwinkel, rechts
    spiegelbildlich, jede Hälfte von der Mitte aus.
  - Konturfüllung wahlweise **aus der Mitte nach außen**.
- **Satinsäule automatisch:** Schmale, längliche Teile wie Schrift, Linien und Bänder (bis 6 mm, auf
  dehnbaren Stoffen 5 mm) werden jetzt als Satinsäule gestickt, quer von Rand zu Rand entlang der
  Mittellinie, auch an Verzweigungen und in Ringen. Breite Flächen bleiben Füllstich.
- **Mehr Einstellungen für Satin:** Dichte, Unterlage (Mittellauf, Kantenlauf, Zickzack oder automatisch
  nach Breite); Stiche über 7 mm werden versetzt geteilt, Satin damit bis 8 mm breit.
- **Aufnäher-Rand:** Satinstich um das ganze Motiv als letzte Farbe (Abschnitt „Stickdatei“), mit Breite,
  Abstand und „Lücken schließen“ für einen durchgehenden Rand um getrennte Teile.
- **Fortschrittsbalken für die Stichplanung:** Dauert sie länger, zeigt der Balken oben die gerade geplante
  Farbe und die Restzeit; „Abbrechen“ beendet auch die Stichplanung.
- Flächen ohne schmale Teile werden gestickt wie bisher.
- **Zwei weitere Stickformate:** **JEF** für Janome- und Elna-Maschinen und **VP3** für Husqvarna Viking
  und Pfaff – unter „Exportformate“ als „JEF (Sticken)“ und „VP3 (Sticken)“. Die Stiche sind dieselben wie
  in PES, DST und EXP.
  - **JEF** speichert je Farbe das nächstliegende Janome-Garn und wählt den kleinsten passenden
    Janome-Rahmen. Fadenschnitte stehen wie in Janome-Software als drei Sprünge ohne Bewegung vor dem Weg.
  - **VP3** speichert die genauen Farben mit ihren Namen (kein Garn-Ersatz) und Fadenschnitte als eigenen
    Befehl.
- Die Stickformate heißen unter „Exportformate“ einheitlich „Format (Sticken)“, auch EXP (bisher
  „EXP (Sticken, Melco)“). Für welche Maschinen ein Format gedacht ist, zeigt der Tooltip.
- Tests und Prüfmotive für beide Formate: eigene Leser im Test und pyembroidery lesen die Dateien zurück;
  die Checkliste in `test/fixtures/` hat Zeilen für Janome- und Husqvarna/Pfaff-Programme und -Maschinen.
  Der Probestick auf einer echten Janome- bzw. Husqvarna/Pfaff-Maschine steht noch aus.

## 1.23.2 – 29.11.2026

### Verbessert
- **Stichplanung im Hintergrund:** Die Stiche für PES/DST/EXP werden jetzt in einem eigenen Worker geplant
  (Polygone, Formanalyse, Automatik je Farbe und Stiche). Die Oberfläche bleibt dabei bedienbar – beim
  Einschalten von PES hing sie bei großen Bildern bisher bis zu 1,5 Sekunden, jetzt unter 0,1 Sekunden.
- Gleiche Anfragen (Vorschau, Herausziehen, Export) teilen sich eine Planung; ändert sich eine
  Stickeinstellung, bricht die neue Planung die alte ab. Die Stiche selbst sind unverändert.

## 1.23.1 – 28.11.2026

### Behoben
- **Schwellwert-Regler:** Seit 1.23.0 war er schmaler als die anderen Regler, und das **+** stand mitten in
  der Zeile. Jetzt ist er wieder so breit wie alle anderen.
- Der Knopf **„Auto“** für den automatischen Schwellwert (Otsu) ist jetzt ein kleines **Zauberstab-Icon**
  ganz rechts hinter dem +.

## 1.23.0 – 28.11.2026

### Neu
- **Übersichtlichere Seitenleiste in Verarbeitungsreihenfolge:** Modus → **Vorbereitung** (Restaurieren,
  KI-Vergrößerung, Freistellen, Bildanpassung, Gesichter) → Regler des Modus → **Vektorisierung** →
  **Formen verbessern** → **Schrift & Konturen** (Schrift & Logos, Motivkontur, Umrisslinie) → **Ausgabe**.
  Die Einstellungen stehen jetzt in der Reihenfolge, in der das Bild tatsächlich verarbeitet wird.
- **Einklappbare Bereiche:** Ein Klick auf die Kopfzeile klappt einen Bereich auf oder zu, der Zustand wird
  gemerkt. Eingeklappt zeigt die Kopfzeile, was darin eingeschaltet oder geändert ist (z. B. „Freistellen
  (BEN2) · Bildanpassung“ oder „Flecken 10 px“), ein orangefarbener Punkt markiert Abweichungen vom Standard.
  Ein Knopf oben klappt alle Bereiche auf einmal auf oder zu.
- **Kompakter Preset-Kopf:** Lasern | Sticken und daneben Icon-Knöpfe für Preset speichern, Preset löschen,
  Zurücksetzen und Alle auf-/zuklappen. Das Namensfeld erscheint erst beim Speichern. Der Kopf scrollt nicht mit.
- **Zahnrad-Menü oben rechts** mit **KI-Modelle…** und **Leistung…** (vorher unten in der Seitenleiste).
- **Historie:** eingeklappt, solange sie leer ist (mehr Platz für die Vorschau); der erste Eintrag blendet sie
  ein. Überschrift, Suche und Sortierung stehen fest, nur die Liste scrollt.
- Einführungstour und Handbuch zeigen die neue Anordnung; die Tour klappt Bereiche bei Bedarf auf und
  danach wieder zu.

### Behoben
- **Eigene Presets** erscheinen jetzt in der Liste, in der sie gespeichert wurden. Vorher landete ein unter
  „Sticken“ gespeichertes Preset ohne Stickformat (PES/DST/EXP) in der Lasern-Liste und schien verloren.
  Presets aus älteren Versionen bleiben, wo sie waren.

---

## 1.22.0 – 27.11.2026

### Neu
- **Neues Logo und App-Icon:** Foto links, Gravur rechts, dazwischen der Laserstrahl. Alle Varianten (Icon 16–1024 px,
  Logo mit Schriftzug hell/dunkel) liegen als SVG und PNG im Ordner `logo/`.
- **Schrift & Logos – Modellauswahl:** neben dem mitgelieferten PP-OCRv4 jetzt *Genauer* (PP-OCRv5 mobil, 5 MB) und
  *Beste Qualität* (PP-OCRv5 Server, 88 MB, langsamer und speicherhungrig). Beide werden beim ersten Gebrauch geladen.
- **Schrift & Logos – Erweitert:** Empfindlichkeit, Auflösung (640–2560 px), *Mehrere Größen prüfen* (große und
  kleine Schrift im selben Bild), Rahmen um die Schrift, Zeilen zusammenfassen, kleinste und größte Schrifthöhe,
  Gesichter ausschließen. Die Voreinstellungen entsprechen dem bisherigen Verhalten.

### Behoben
- **Großer Schriftzug in einem Logo-Banner** wurde nicht erkannt („Keine Schrift erkannt.“), weil Zeilen über einem
  Viertel der Bildhöhe immer verworfen wurden. Lange, flache Schriftzüge gelten jetzt immer als Schrift.
- **Modus Farben:** Schrift neben einem andersfarbigen Logo (z. B. rote Zahlen neben einem gelben Wappen) wurde
  schwarz und bekam einen gelben Rand. Jetzt behält jeder Buchstabe und jedes Logo-Teil seine Farbe, und der Rand
  nimmt die Farbe des direkt angrenzenden Grundes an.
- Die Speicherprüfung vor der Texterkennung berücksichtigt jetzt die gewählte Auflösung; reicht der Speicher für
  *Mehrere Größen prüfen* nicht, bleibt das Ergebnis der normalen Auflösung.

---

## 1.21.0 – 27.11.2026

### Neu
- **Vereinigen mit Ebenen:** Beim Vereinigen kommt jedes Bild als eigene Ebene ins SVG – wie im Modus Farben. In
  LightBurn lassen sich so Leistung und Geschwindigkeit je Bild einstellen.
- **Vereinigen mit dem Modus Farben:** Farb-Ergebnisse lassen sich jetzt mit allen anderen Modi und mit anderen
  Farb-Ergebnissen vereinigen; alle Farbebenen bleiben erhalten. Farbebenen werden beim Überblenden nicht
  abgeschwächt.
- **An LightBurn senden** gibt jeder Ebene eine eigene LightBurn-Ebenenfarbe (z. B. die zweite
  Schwarz-Weiß-Ebene blau), damit ähnliche Farben nicht in einer Ebene landen. Export und Herausziehen behalten
  die Originalfarben.
- **Stickdatei beim Vereinigen:** je Ebene ein eigener Farbblock, auch bei gleicher Garnfarbe;
  Schwarz-Weiß-Ebenen mit schwarzem Faden. Foto-Ebenen lassen sich nicht sticken – die Stickinfo nennt sie.
- **Schrift & Logos im Modus Farben:** Buchstaben werden zu sauberen, einfarbigen Flächen und gehen beim Glätten
  nicht verloren.
- **Gesichter im Original markiert:** Erkannte Gesichter sind orange gestrichelt umrahmt (nur als Hinweis, nicht im
  Ergebnis).
- **Regler mit −/+:** Vor und hinter jedem Regler ändert ein kleiner Knopf den Wert um einen Schritt; gedrückt
  halten wiederholt.

### Geändert
- **Dateiname aus der Historie:** Ist ein Historie-Eintrag geöffnet, heißen exportierte, herausgezogene und an
  LightBurn gesendete Dateien (auch Stickdateien) wie der Eintrag – auch nach dem Umbenennen.

### Behoben
- **Farbige Schrift vor einem Farbverlauf** (z. B. gelb auf Himmelblau) wurde nur teilweise erkannt – etwa
  „rfest 2026“ statt „Sommerfest 2026“.
- Im Modus Farben konnte erkannte schwarze Schrift mit einem dunklen Hintergrund zu einer Farbe verschmelzen.

---

## 1.20.0 – 27.11.2026

### Neu
- **Historie umbenennen:** Einträge lassen sich mit ✎ oder Doppelklick auf den Namen umbenennen; Enter oder Klick
  daneben übernimmt, Esc bricht ab.
- **Historie sortieren:** Neben der Suche wählt man **Neueste zuerst**, **Älteste zuerst**, **Name A–Z** oder
  **Name Z–A**. Die Auswahl wird gemerkt.

### Geändert
- **Ergebnis herausziehen nur mit Strg/Cmd + Ziehen** – wie beim Original. Linksziehen verschiebt jetzt auch im
  Ergebnis die Ansicht, so wie im Original; die mittlere Maustaste geht weiterhin.
- **Kopfzeile:** Knöpfe mit Icons und etwas kleiner; in schmalen Fenstern nur Icons (Beschriftung im Tooltip),
  „Exportieren“ bleibt beschriftet. Roter Punkt und Schriftzug oben links sind entfallen.

---

## 1.19.0 – 24.11.2026

### Neu
- **Einführungstour:** Beim ersten Start erklärt eine Tour in 16 Schritten Funktionen und Ablauf –
  vom Bild laden über den Unterschied zwischen Lasern und Sticken, Modus, Farben, Freistellen und Feinschliff bis zu Größe, Sticken (mit Erklärung des Dialogs „Je Farbe einstellen…“), Export, Historie und
  KI-Modellen. Das
  jeweilige Bedienelement wird hervorgehoben; liegt es weiter unten, scrollt die Einstellungsspalte langsam
  dorthin, damit man sieht, wo es zu finden ist. Abbrechen mit ×, „Tour beenden“ oder Esc; neu starten über
  „Tour starten“ im Handbuch. Bei späteren Starts erscheint sie nicht mehr.
- **Beispielbild:** Am Ende der Tour lässt sich eine Beispiel-Plakette (80 mm) laden. Illustrationen und
  Beispielbild sind selbst gezeichnet (SVG im Code), ohne fremde Bildrechte.
- **Stichvorschau „Auf gewählte Farbe zoomen“:** Im Dialog „Je Farbe einstellen…“ zoomt die Vorschau beim
  Anklicken einer Farbe sanft auf deren Stiche – neben „Andere Farben abblenden“, die Einstellung wird gemerkt.
  „Einpassen“ und Doppelklick zeigen weiter das ganze Motiv.
- **Handbuch (F1):** [HANDBUCH.md](HANDBUCH.md) beschreibt alle Funktionen und Dialoge aus Sicht der Anwendung,
  getrennt nach Lasern und Sticken. **?** oben rechts oder **F1** öffnet es in der App – mit Inhaltsverzeichnis, Sprungmarken und Suche.

### Geändert
- **Strg/Cmd+S speichert in die Historie** (wie „In Historie speichern“, ohne Datei). Exportieren geht weiter
  mit **Strg/Cmd+E**.
- **Start immer mit „Lasern“:** Der Umschalter Lasern/Sticken über den Presets steht beim Programmstart immer auf
  Lasern, auch wenn zuletzt „Sticken“ gewählt war. Die übrigen Einstellungen bleiben wie zuletzt.

---

## 1.18.1 – 24.11.2026

### Geändert
- **Breite = Motivbreite bei Stickdateien:** „Breite (mm)“ gilt für PES, DST und EXP jetzt für das gestickte
  Motiv, nicht für das Bild mit Rand und Hintergrund. Vorher wurden z. B. „10 Farben“ (90 mm) nur 55 mm und
  „16 Farben“ (100 mm) nur 61 mm breit gestickt. SVG und Rasterbilder behalten die Bildbreite.
- **Stencil-Porträt (Sticken):** 80 statt 100 mm breit, damit es hochkant in den 130 × 180-mm-Rahmen passt.
- **Export-Dialog:** öffnet im zuletzt benutzten Ordner und nennt alle Formate, die entstehen.

### Behoben
- **Export alles oder nichts:** Schlug eine Datei fehl (Platte voll, unter Windows eine Datei im Stickprogramm
  geöffnet), blieben die übrigen liegen – etwa EXP ohne INF. Jetzt wird alles zurückgedreht, vorhandene Dateien
  bleiben unverändert.
- **DST: Schnitt bei langen Sprüngen:** Sprünge über 24 mm werden immer geschnitten, auch bei größerer
  Schnittlänge. DST braucht dafür 3 und mehr Sprünge, was Maschinen ohnehin als Schnitt werten – jetzt
  stimmen alle Formate überein.
- **PES:** leeres Muster und mehr als 256 Farbwechsel werden mit einer Meldung abgewiesen statt eine
  unlesbare Datei zu schreiben.

### Intern
- Zwei neue Tests (langer Sprung mit großer Schnittlänge, PES-Grenzen); geprüft im laufenden Programm mit allen
  Stick-Vorlagen.

---

## 1.18.0 – 24.11.2026

### Neu
- **Farben: Gesichtszüge hervorheben.** Mund, Nase, Kinn und Wangen werden über die Helligkeit betont,
  der Farbton bleibt erhalten. Alle Regler wie in den anderen Modi.
- **Farben: Motivkontur.** Eigene schwarze Ebene „Motivkontur“ ganz oben (eigene LightBurn-Ebene,
  eigener Garnwechsel in der Stickdatei); die Farbflächen darunter sparen den Ring aus.
- **Wellen: Motivkontur.** Im SVG als gefüllte Fläche zusätzlich zu den Wellenlinien, in PNG/JPG/BMP
  enthalten, in der Stickdatei als Steppstich.
- In beiden Modi gilt: Ist Freistellen aus, wird die Kontur per KI ermittelt und der Hintergrund bleibt.

### Intern
- **Dev-Modus `npm run dev`:** Änderungen in `src/renderer` laden das Fenster neu, Änderungen in
  `src/main` starten die App neu; Strg+R/F5 lädt neu, F12/Strg+Umschalt+I öffnet die DevTools.

---

## 1.17.1 – 23.11.2026

### Behoben
- **PES bei sehr großen Füllflächen:** Mehr als 65.535 Stiche ohne Sprung (etwa ab 210 × 210 mm
  Füllung) ließen die Stichzahl im PES-Teil überlaufen – PE-Design und andere Programme, die diesen Teil
  lesen, bekamen verschobene Daten. Lange Stichfolgen werden jetzt auf mehrere Stichgruppen verteilt.
  Der PEC-Teil für die Maschine war nicht betroffen.
- **PES: Fadenschnitt am falschen Sprung:** Begann eine neue Farbe genau am Endpunkt der vorigen, wurde
  der Fadenschnitt auf einen späteren kurzen Sprung übertragen.
- **Ungültige Koordinaten:** PES, DST und EXP brechen bei ungültigen Koordinaten mit einer Fehlermeldung ab,
  statt still eine abgeschnittene Datei zu schreiben (DST/EXP) oder hängen zu bleiben (PES).
- **Punkt im Dateinamen:** „Version 1.2 Entwurf“ wurde als „Version 1.*“ gespeichert. Jetzt wird nur eine
  bekannte Endung (svg, png, jpg, bmp, pes, dst, exp, inf) ersetzt.

### Intern
- Prüfung aller Stickformate gegen pyembroidery und im laufenden Programm (alle 27 Stick-Vorlagen, siehe
  [BUGS.md](BUGS.md)); drei neue Tests für die behobenen Fehler.

---

## 1.17.0 – 23.11.2026

### Neu
- **Farben für Melco DesignShop 12:** Zu „EXP (Sticken, Melco)“ entsteht jetzt eine INF-Datei mit gleichem
  Namen – je Farbblock die genaue Farbe, der Name und die Nadel. DesignShop 12 liest sie zu EXP und DST und
  zeigt die richtigen Farben statt Standardfarben; als OFM gespeichert sieht auch Melco OS die Farben.
  `npm test` liest die INF mit eigenem Leser und pyembroidery zurück.

---

## 1.16.0 – 23.11.2026

### Neu
- **Stickdatei EXP (Melco):** Neues Exportformat „EXP (Sticken, Melco)“ in den Modi Fläche, Linien, Wellen
  und Farben – direkt für Melco DesignShop (Datei → Öffnen) und Melco-Maschinen. Wie DST ohne Farben, die
  Garne werden in DesignShop oder an der Maschine zugeordnet. Ein Hinweis im Abschnitt „Stickdatei“
  erklärt den Weg nach DesignShop.
- **Melco-Maschinen (Melco OS, z. B. EMT16X):** laden EXP oder DST direkt. DST-Fadenschnitte sind so
  geschrieben, dass Melco OS sie mit der Standardeinstellung „Jump Count For Trim“ = 3 als Schnitt erkennt
  (vom Test abgesichert); der Hinweis in der App nennt die Einstellung.

### Intern
- **Tests der Stickdateien (`npm test`):** PES, DST und EXP werden an drei Prüfmotiven mit unabhängigen
  Lesern (eigene und pyembroidery) zurückgelesen, Dateiköpfe und Formatgrenzen geprüft und mit
  Referenzdateien verglichen. Die Release läuft nur mit bestandenen Tests. Für den Test im Stickprogramm und
  auf der Maschine gibt es Prüfdateien und eine Checkliste in `test/fixtures/`.

---

## 1.15.0 – 23.11.2026

### Neu
- **Presets getrennt nach Lasern und Sticken:** Ein Umschalter über der Preset-Liste zeigt nur die
  Laser- oder nur die Stickvorlagen. Ähnliche Vorlagen bleiben in beiden Varianten erhalten; „Farbiges Logo“
  und „Comic / Illustration – 8 Farben“ stehen in beiden Listen. Eigene Presets mit PES/DST erscheinen
  unter Sticken.
- **20 weitere Stickerei-Vorlagen nach Stil:** Linienzeichnung (Motiv, Porträt, Gebäude/Fahrzeug),
  Tusche-Porträt, Tusche-/Comiczeichnung (Scan), Bleistiftskizze (Porträt, Tier/Motiv), Fläche (Silhouette,
  Stencil-Porträt, kleiner Schriftzug/Monogramm), Wellen (Porträt, Haustier, Landschaft, Logo) und Farben mit
  4, 6, 8, 10, 12 oder 16 Brother-Garnen. Sie setzen Breite und PES-Export, der gewählte Stoff bleibt.

### Verbessert
- **Foto und Relief beim Sticken ausgegraut:** Bei den Presets „Sticken“ lassen sich die Modi Foto und Relief
  nicht wählen (sie liefern keine Stickdatei); beim Umschalten wechselt die App auf Fläche.
- **PES/DST im Modus Foto und Relief ausgegraut:** Dort entsteht keine Stickdatei, deshalb werden PES und
  DST weder exportiert noch beim Herausziehen mitgegeben. Die Haken bleiben gespeichert und gelten wieder,
  sobald man in einen Modus mit Stickdatei wechselt.
- **Meldungen bleiben 5 Sekunden länger offen:** 8 statt 3 Sekunden, mit Knopf (z. B. „Im Ordner zeigen“)
  11 statt 6 Sekunden.

## 1.14.0 – 23.11.2026

### Neu
- **Stickparameter je Farbe:** Eine Automatik stellt jede Farbe passend zu Stoff und Form ein. Der Stichwinkel
  bekommt die wenigsten Sprünge und möglichst 90° zur Farbe darunter (weniger Lücken), sehr schmale Stellen
  werden als Kontur gestickt, schmale Flächen bekommen weniger Unterlage. Im Dialog „Je Farbe einstellen…“ mit
  Stichvorschau (Zoom, andere Farben abblenden) lässt sich jede Farbe von Hand anpassen: Stichart (Füllstich,
  Stepp- oder Dreifachstich, nicht sticken), Winkel, Reihenabstand, Stichlänge, Zugausgleich und Unterlage.
- **Stoffe:** Webware, Strick/Jersey, Piqué, Fleece/Sweat, Frottee/Handtuch und Leder/Kunstleder liefern die
  Grundwerte – abgeglichen mit Wilcom, Ink/Stitch, Brother PE-Design und Fachartikeln.
- **Sieben Stickerei-Vorlagen:** T-Shirt, Polo-Shirt, Fleece/Sweatshirt, Handtuch, Jeans/Canvas/Tasche,
  Leder-Patch und Schriftzug einfarbig – mit passender Breite, Stoff, Brother-Garnen und PES-Export.
- **Stickdatei im Modus Wellen:** Die Wellenlinien werden als Steppstich oder Dreifachstich gestickt; längster
  und kürzester Stich sowie die Genauigkeit lassen sich unter „Je Farbe einstellen…“ einstellen.
- **SVG als Originalbild:** SVG-Dateien lassen sich öffnen, hineinziehen und einfügen; eine Breite in mm, cm
  oder Zoll wird übernommen.
- **Modus-Auswahl** als übersichtliche Kacheln mit Symbolen.

### Verbessert
- **Dichtere Füllung:** Der Reihenabstand ist jetzt der tatsächliche Abstand der Stichreihen (Webware
  0,22 mm = 4,5 Linien/mm wie in PE-Design). Bisher war die Füllung etwa halb so dicht wie üblich.
  Stichlänge 4 mm, Zugausgleich je Stoff (Baumwolle 0,20, T-Shirt 0,35, Fleece 0,40 mm).

### Behoben
- **Wellen mit Freistellen:** Der freigestellte Hintergrund wurde mit geraden Linien gefüllt, als wäre nicht
  freigestellt worden. Er bleibt jetzt leer; „Weiße Flächen auslassen“ gilt nur noch zusätzlich für weiße
  Stellen im Motiv.
- **Kleine helle Flächen fehlten beim Sticken** (z. B. das Weiß in kleinen Augen): Schmale Stellen werden erst
  unter 0,35 mm als Kontur gestickt, breitere mit Füllstich.

## 1.13.0 – 23.11.2026

### Neu
- **Modus „Farben“:** Zerlegt Logos, Grafiken und Fotos in wenige Farbflächen – automatisch erkannt oder
  2–16 Farben, wahlweise in Bildfarben oder auf Brother-Garne eingerastet. Je Farbe eine eigene Ebene im SVG
  (LightBurn legt je Farbe eine Ebene an, Stickprogramme übernehmen Farben und Reihenfolge). Kantenglättung
  und JPEG-Säume werden nicht als eigene Farben ausgegeben, der Hintergrund am Bildrand entfällt auf Wunsch.
  In der Ebenenliste lassen sich Farben ausblenden, umfärben und zusammenführen. PNG/JPG/BMP in Farbe.
- **Stickdateien PES und DST:** In den Modi Fläche, Linien und Farben direkt eine Datei für die Stickmaschine
  – Flächen als Füllstich mit Unterlage und Zugausgleich, die Umrisslinie als Steppstich. Wege innerhalb
  einer Fläche werden mitgestickt statt abgeschnitten. Einstellbar sind Reihenabstand, Stichlänge,
  Stichwinkel, Zugausgleich und ab wann der Faden geschnitten wird. „Stiche in der Vorschau zeigen“
  zeigt die geplanten Stiche in Fadenfarbe, dazu Stichzahl, Fadenschnitte und der passende Stickrahmen.
  PES speichert die Brother-Garnfarben, DST ist ohne Farben.
- **Vier neue Presets** in der Gruppe „Farben & Stickerei“: Farbiges Logo, Stickerei mit Brother-Garnen,
  Comic / Illustration (8 Farben) und Foto als Farbposter (6 Farben).

## 1.12.0 – 23.11.2026

### Neu
- **Kamera-Aufnahme:** „Kamera…“ (Strg/Cmd+K) öffnet einen Dialog mit Live-Vorschau der Webcam. „Aufnehmen“
  (oder Leertaste) übernimmt das Foto in voller Kameraauflösung verlustfrei als Originalbild. Bei mehreren
  Kameras lässt sich die Kamera wählen; die Auswahl bleibt gespeichert.

## 1.11.0 – 23.11.2026

### Neu
- **Modus „Wellen“:** Zeichnet Bilder mit Sinuswellen – dunkle Stellen als dichte Wellen, helle als flache
  Linien (Verfahren nach img2laser, gerechnet in WebAssembly). Das SVG enthält offene Linien, in LightBurn
  als Linie gravieren. Einstellbar sind Richtung (waagrecht/senkrecht), Linienabstand, Wellenhöhe,
  Wellendichte, Strichbreite und DPI; „Weiße Flächen auslassen“ lässt den freigestellten Hintergrund leer.
- **Sechs neue Presets:** Porträt – Wellenlinien, Porträt – Wellen senkrecht (fein), Foto – Wellenlinien,
  Landschaft – Wellen, Himmel frei, Haustier – Wellenlinien und Silhouette / Logo – mit Wellen gefüllt.

## 1.10.0 – 22.11.2026

### Neu
- **An LightBurn senden:** Der neue Knopf „An LightBurn“ (Strg/Cmd+L) fügt das Ergebnis direkt ins offene
  LightBurn-Projekt ein, ohne Export und ohne Herausziehen. Läuft LightBurn nicht oder ist dort gerade ein
  Fenster offen, sagt Pic2Laser das.

## 1.9.0 – 22.11.2026

### Neu
- **Updates mit einem Klick:** Beim Start und alle 24 Stunden fragt Pic2Laser nach einer neuen Version und
  zeigt einen Hinweis. „Aktualisieren“ lädt sie (Prüfsumme geprüft) und installiert sie selbst – sofort per
  „Jetzt neu starten“ oder beim nächsten Beenden (Windows-Installer und portabel, macOS, Linux-AppImage).
  Klick auf die Versionsnummer sucht sofort nach Updates.

### Geändert
- **Lizenz:** Pic2Laser steht jetzt unter der GPL-2.0-or-later (wegen Potrace), siehe README.

## 1.8.3 – 22.11.2026

### Verbessert
- **Historie öffnet sofort:** Beim Öffnen eines Eintrags erscheint das gespeicherte Ergebnis direkt (gemessen
  ca. 0,2 s statt bis zu 28 s), die Neuberechnung läuft im Hintergrund. Die Historienliste wird schneller geladen.
- **„Einstellungen zurücksetzen“** sitzt jetzt neben der Preset-Überschrift; der Tooltip weist darauf hin, dass
  die Exportformate erhalten bleiben.

### Behoben
- **Festplatten-Cache für BEN2:** Ergebnisse von „Motiv – gut & sparsam (BEN2)“ und „Himmel entfernen – Motiv
  geschützt (BEN2)“ wurden nie gespeichert (Datentyp Float16) und bei jedem Öffnen neu berechnet (ca. 20 s).
  Jetzt kommen sie aus dem Cache (unter 0,1 s). Alle übrigen Modelle wurden geprüft: Cache-Treffer und
  identisches Ergebnis.
- **Schrift & Logos erzeugte Rechtecke im Ergebnis:** Im Schriftbereich wurde auch der Hintergrund hart
  gefüllt (z. B. Wiese hinter weißer Schrift schwarz). Jetzt werden nur die Buchstaben ersetzt, helle Schrift
  wird hell gezeichnet, und Logo-Elemente werden nur bei dunkler Schrift übernommen.
- **Farbige Schrift wurde nur teilweise gezeichnet:** Schrift mit ähnlicher Helligkeit wie der Hintergrund
  (z. B. gelbe Schrift vor Wolken und blauem Himmel) wird jetzt über ihre Farbe abgegrenzt und vollständig,
  schwarz mit weißem Saum, gezeichnet. Kleine dunkle Bildpunkte (z. B. Laub zwischen den Zeilen) werden
  nicht mehr als Buchstaben übernommen.
- **Schrifterkennung auf Gesichtern:** Porträts wurden teils als Schrift erkannt (hart gefülltes Gesicht,
  weiße Quadrate um Staubpunkte). Bereiche auf erkannten Gesichtern und riesige „Zeilen“ werden jetzt ignoriert.

## 1.8.2 – 22.11.2026

### Neu
- **Freistellen: „Himmel entfernen – Motiv geschützt (BEN2)“** – wie „Himmel entfernen“, zusätzlich schützt
  KI (BEN2) das Hauptmotiv: Helle, weiße oder bläuliche Teile von Fahrzeugen, Gebäuden oder Personen werden
  nie als Himmel entfernt. Ist BEN2 nicht nutzbar (z. B. zu wenig Arbeitsspeicher), wird der Himmel ohne Schutz
  entfernt und ein Hinweis angezeigt. Die beiden Himmel-Presets nutzen jetzt diese Methode.

### Verbessert
- **Freistell-Methoden geordnet und einheitlich benannt:** gruppiert nach *Motiv automatisch freistellen (KI)*,
  *Objekt anklicken (KI)*, *Himmel entfernen* und *Weitere*; durchgängig „Bereich – Variante (Modell)“, z. B.
  „Motiv – gut & sparsam (BEN2)“, „Objekt anklicken – genau (SAM 2.1)“, „Himmel entfernen – schnell (ohne KI)“.
  Die Motiv-Methoden stehen nach Qualität sortiert (schnell → präzise → gut & sparsam → beste Qualität).

## 1.8.1 – 22.11.2026

### Neu
- **Freistellen: „Himmel entfernen“** – neue Methode ohne KI: Der Himmel (blau, Wolken, Dunst) wird vom
  oberen Bildrand aus entfernt und nicht graviert. Sie folgt dem Farbverlauf bis zum Horizont und stoppt an
  harten Kanten – Landschaft, Fahrzeuge und Gebäude bleiben vollständig erhalten. Mit Farbtoleranz und
  Klickpunkten für Himmel zwischen Ästen oder hinter Scheiben.
- **2 neue Presets:** *Himmel entfernen – Fotogravur* und *Himmel entfernen – Strichzeichnung*
  (Schriftzüge bleiben gefüllt)

## 1.8.0 – 22.11.2026

### Neu
- **Zusätzliche KI-Modelle (nicht kommerziell, Download bei Bedarf)** – die bisherigen Modelle bleiben
  Standard, die neuen sind zusätzlich wählbar und mit „· NC“ bzw. orangem Lizenzhinweis gekennzeichnet:
  - **Relief – Tiefenmodell:** *Fein* (Depth Anything V2 Base) und *Sehr fein* (V2 Large) für plastischere
    Gesichter und feinere Details. Reicht der Arbeitsspeicher nicht, wird das nächstkleinere Modell genommen.
  - **Gesichter restaurieren – CodeFormer** mit Regler „Treue zum Original“.
  - **Face Parsing** findet Augen, Brauen, Nase und Lippen pixelgenau: für „Gesichtszüge hervorheben“
    (*Merkmale finden: Genau*) und als *Gesichtsschutz: Genau* beim Entfernen von Kratzern.
- **10 neue Presets:**
  - *Logos, Schrift & Grafik:* Schild / Piktogramm (exakte Formen), Pixeliges Logo / Icon glätten,
    Stempel (Gummi, invertiert), Fahrzeug / Maschine mit Schriftzug – Linien
  - *Porträts & Personen:* Porträt – Tuschezeichnung, Porträt – Bleistiftskizze
  - *Fotos & Landschaft:* Gebäude – gerade Linien, Ausmalbild / Malvorlage
  - *Schneiden & Relief:* Relief-Motiv freigestellt (PNG, transparent),
    Relief – maximale Details (nicht kommerziell)

### Verbessert
- **Gesichtszüge hervorheben (Fläche/Foto):** Die Verstärkung ist jetzt begrenzt. Bisher wurden
  deutliche Falten und Schatten – vor allem bei älteren Gesichtern – von mehreren Schritten
  (Gesicht, Mund, Nase, Kinn, Wangen) nacheinander verstärkt und zu schwarzen Flecken und Strichen
  um Mund und Kinn. Feine Konturen wie Lippen und Lidfalte werden weiter betont.
- **Preset „Porträt – Schablone (Stencil)“:** stärker weichgezeichnet, Gamma 1,25, Schwellwert 100
  und mehr Fleckenfilter – Gesichter mit Schatten werden nicht mehr halbseitig schwarz.
- **Preset „Porträt – Strichzeichnung“:** Nase nicht mehr extra nachgezeichnet (ergab einen
  schwarzen Fleck unter der Nase), Mund, Kinn und Wangen etwas zurückhaltender.

## 1.7.0 – 22.11.2026

### Neu
- **Formen verbessern** – neuer Abschnitt unter „Vektorisierung“:
  - **Formen begradigen** (Fläche und Linien): Kanten, die innerhalb einer Toleranz in mm gerade
    oder rund sind, werden zu exakten Geraden, Kreisbögen, Kreisen und Ellipsen; Ecken werden scharf.
    „Winkel einrasten“ richtet Kanten exakt auf 0°/45°/90° aus und macht fast rechte Winkel rechtwinklig.
    Feine, unregelmäßige Details bleiben unverändert. Das SVG wird dabei deutlich kleiner.
  - **Glatte Konturen (KI)** (Fläche): kleine Vorlagen werden per Real-ESRGAN vergrößert und die
    Treppenstufen vor dem Schwellwert verwischt – runde, ruhige Umrisse statt Zacken.
  - **Ruhige Linien** (Linien): Striche werden entlang ihrer Mitte geglättet und mit gleichmäßiger
    Breite neu gezeichnet; Krümel und kurze Ausläufer entfallen.
  - Zusammen mit **Schrift & Logos** wählbar, ob die Verbesserungen **vor oder nach der
    Schrift-/Logoerkennung** laufen: danach gelten sie auch für die erkannte Schrift, davor bleibt
    die Schrift so, wie die Schrifterkennung sie zeichnet.

## 1.6.1 – 22.11.2026

### Neu
- **Relief: weißen Hintergrund transparent machen.** Neue Option „Weißen Hintergrund transparent (PNG/SVG)“.
  Mit Freistellen gilt die Freistell-Maske, sonst wird reines Weiß am Bildrand transparent.
  Funktioniert auch beim Vereinigen von Historie-Einträgen. JPG und BMP bleiben weiß.

## 1.6.0 – 22.11.2026

### Neu
- **Historie-Einträge vereinigen:** ⊕ am Historie-Eintrag legt dessen Ergebnis über das aktuelle.
  - Reihenfolge wählbar (Historie-Eintrag oder aktuelles Ergebnis oben)
  - Regler „Überblenden“ für die Deckkraft der oberen Ebene
  - Bei 0 % und 100 % bleibt ein Vektor ein Vektor, dazwischen entsteht ein Punktmuster
    (bzw. Graustufen im Relief-Modus)
  - Die Vereinigung wird im Eintrag gespeichert und beim Öffnen wiederhergestellt

## 1.5.0 – 22.11.2026

### Neu
- **Freistellen mit SAM 2.1:** neue Methode „KI – Objekt anklicken, genau (SAM 2.1)“ neben MobileSAM
  (SAM 2.1 Hiera Small, Download ca. 180 MB).
- **Info-Texte einklappbar:** Lange Erklärungen in der Seitenleiste lassen sich je Abschnitt über ⓘ
  einblenden; Statusmeldungen bleiben immer sichtbar.
- **Dialog „KI-Modelle“:** alle Modelle nach Gruppen mit Größe, Lizenz und RAM-Bedarf; Laden und Entfernen
  an einer Stelle.
- **Dialog „Leistung“:** GPU-Beschleunigung und Festplatten-Cache in einem eigenen Fenster.

### Verbessert
- Esc schließt offene Dialoge, ohne laufende Berechnungen oder Downloads abzubrechen.

## 1.4.1 – 21.11.2026

Stabilitäts-Release nach einer vollständigen Code-Prüfung.

### Behoben
- Die App lässt sich nur noch einmal starten; ein zweiter Start holt das vorhandene Fenster nach vorn.
- Nach normalem Beenden erscheint beim nächsten Start kein falscher „GPU-Absturz“-Hinweis mehr.
- Einstellungen, Historie und Originale werden absturzsicher gespeichert.
- Export fragt nach, bevor vorhandene Begleitdateien (z. B. `foo.png`) ersetzt werden.
- Vektorisierung: In seltenen Fällen lagen Formen außerhalb des sichtbaren SVG-Bereichs.
- Abbrechen wirkt jetzt auch zwischen Kacheln (Vergrößern, Restaurieren, Gesichter).
- Downloads: Abbruch auch zwischen Teilen, Zeitüberwachung (60 s), kein Durcheinander bei parallelen Downloads.
- Zu wenig Speicher beim Laden eines Modells wechselt nicht mehr unbemerkt auf das langsamere WebAssembly.
- „Hintergrund ausblenden“ bricht die laufende Berechnung nicht mehr ab.
- Ein veralteter Durchlauf überschreibt nicht mehr Maske oder Cache eines neu geladenen Bildes.
- Export und Herausziehen nur, wenn das Ergebnis zu den aktuellen Einstellungen passt.
- DPI wird immer aus der tatsächlichen Pixelbreite berechnet; keine Endlosschleife bei 0 mm Breite.
- Transparenter Hintergrund bleibt mit „Invertieren“ weiß; Weichzeichnen ohne hellen Rand.

## 1.4.0 – 21.11.2026

### Neu
- **Strichzeichnungs-Modelle wählbar** (Modus Linien → KI-Strichzeichnung):
  - Feine Linien (mitgeliefert, wie bisher)
  - Kräftige Konturen und Zarte Skizze (je 9 MB)
  - Tusche-Porträt (U²-Net Portrait, 176 MB)
  - Feine Kanten (TEED, 0,3 MB)
- **Freistellen „gut & sparsam“** mit BEN2 (131 MB, ca. 3 GB RAM).
- **Maske verfeinern** für alle Freistell-Methoden: Kante verschieben, glätten, Flecken entfernen,
  Löcher füllen, nur größtes Motiv behalten.

### Verbessert
- „Gesichtszüge hervorheben“ zeichnet Gesichter mit dem gewählten Modell neu.
- Bei Speichermangel weicht „beste Qualität“ (BiRefNet) erst auf BEN2, dann auf IS-Net aus.
- Modell-Downloads auf feste Versionen festgelegt und per SHA-256 geprüft.

## 1.3.1 – 21.11.2026

### Verbessert
- Bei knappem Arbeitsspeicher werden vor einer KI-Berechnung erst alle anderen Modelle freigegeben und der
  KI-Prozess neu gestartet – erst danach erscheint „Zu wenig Arbeitsspeicher“.
- Speicherfehler oder vom System beendeter KI-Prozess: Die Berechnung wird einmal mit frischem Prozess wiederholt.
- „Beste Qualität“ weicht nur noch auf IS-Net aus, wenn trotz aller Freigaben nicht genug Speicher frei wird.

## 1.3.0 – 21.11.2026

### Neu
- **KI auf der Grafikkarte:** Windows (DirectML), Mac mit Apple-Chip (CoreML), Linux (WebGPU, experimentell,
  standardmäßig aus). Bei Fehlern automatisch zurück auf die CPU.
- **Absturzschutz:** Stürzt die GPU ab, wird auf der CPU wiederholt und das Modell künftig dort gerechnet.
- **KI-Cache auf der Festplatte** (max. 2 GB): Erneut geöffnete Bilder und Historie-Einträge erscheinen ohne
  Neuberechnung, auch nach einem Neustart.
- **Bereich „Leistung“:** GPU und Cache schalten, Cache leeren, GPU/CPU je Modell wählen.
- **Optimiertes Original herausziehen:** Strg/Cmd + Ziehen im Original liefert das restaurierte, vergrößerte
  bzw. freigestellte Bild als PNG.

### Verbessert
- KI-Vergrößerung und Entrauschen mit überlappenden Kacheln (keine sichtbaren Nähte).

## 1.2.0 – 21.11.2026

### Neu
- **Altes Foto restaurieren:** Hauptschalter und Reihenfolge wählbar – ganzes Bild oder erst freistellen,
  dann nur Gesichter und Kratzer im Motiv.
- Schrift- und Gesichtserkennung wahlweise nur im freigestellten Motiv.
- Historie-Einträge duplizieren.
- Versionsnummer in der Kopfzeile.

### Verbessert
- Vorschau: Entfernter Hintergrund wird abgeschwächt statt voll deckend dargestellt.
- macOS: Verfügbarer Speicher wird wie in der Aktivitätsanzeige berechnet – keine unnötigen Speicherwarnungen mehr.

## 1.1.4 – 20.11.2026

### Verbessert
- Deutlich schnellere Vektorisierung, Kantenerkennung und Dithering (Ergebnisse unverändert).
- Füllung und Umrisslinie werden parallel vektorisiert.
- Vektorisierungs- und KI-Prozess werden vorgestartet, auch nach einem Abbruch.
- KI-Vergrößerung (Real-ESRGAN) schneller pro Kachel.

## 1.1.3 – 20.11.2026

### Neu
- **Abbrechen-Knopf** im Fortschrittsfeld (und Esc): stoppt Bildverarbeitung, KI, Vektorisierung und
  Modell-Downloads; das letzte Ergebnis bleibt erhalten.
- **Umrisslinie auch in PNG/JPG/BMP** (schwarz, gleiche Größe und Lage wie im SVG), ebenso in der
  Historien-Vorschau und im Drag-Symbol.
- **Ergebnis-Info:** Formate beim Herausziehen, Größe in mm, DPI.

### Behoben
- Fortschrittsleiste blieb nach abgebrochenem Download hängen.
- Unnötige Meldung „Download fehlgeschlagen: cancelled“ nach dem Abbrechen.
- Abbrechen konnte eine direkt danach gestartete Berechnung oder Vektorisierung treffen.
- Abbrechen verwarf geladene KI-Modelle unnötig.
- Ergebnis-Info blieb nach dem Laden eines neuen Bildes stehen bzw. zeigte zuerst die Größe ohne Umrisslinie.

## 1.1.2 – 20.11.2026

### Neu
- **Ergebnis per Drag & Drop herausziehen** – z. B. direkt in LightBurn, Finder oder Explorer – als echte Dateien
  in den gewählten Exportformaten. Wird wie ein Export in der Historie gespeichert.
- **Zoom mit dem Mausrad** (100–1600 %) auf die Mausposition, beide Ansichten synchron; Trackpad: Pinch zoomt,
  zwei Finger verschieben. Verschieben durch Ziehen (im Ergebnis mit der mittleren Maustaste).

### Verbessert
- Klickpunkte beim Freistellen sind immer gleich groß und sofort sichtbar, unabhängig von Bildgröße und Zoom.

## 1.1.1 – 20.11.2026

### Neu
- **Anpassung an den Rechner:** Arbeitsspeicher wird je Plattform richtig ermittelt; Bildgröße, Kacheln,
  Modell-Budget und Threads passen sich automatisch an.
- **Freistell-Vorschau:** Entfernter Hintergrund rot schraffiert mit Schnittlinie, optional ausgeblendet.
- Klick auf einen vorhandenen Plus-/Minus-Punkt entfernt ihn wieder.

### Verbessert
- Vor jeder KI-Berechnung wird der freie Speicher geprüft – verständliche Meldung statt Absturz;
  BiRefNet weicht bei Speichermangel automatisch auf IS-Net aus.

## 1.1.0 – 20.11.2026

### Neu
- **KI-Funktionen:**
  - Freistellen mit IS-Net, BiRefNet, MODNet und Objekt anklicken (MobileSAM)
  - Modus Linien: KI-Strichzeichnung
  - Neuer Modus **Relief**: KI-Tiefenkarte als Graustufenbild für 3D-Reliefgravur
  - KI-Vergrößerung 4×
- **Altes Foto restaurieren:** Rauschen entfernen, Kratzer & Staub auffüllen, Gesichter restaurieren.
- **Gesichtszüge hervorheben:** Augen, Brauen, Nase, Mund, Kinn und Wangen gezielt betonen.
- **Schrift & Logos:** Schriftzüge und Logo-Elemente werden erkannt und scharf und gefüllt dargestellt.
- **Motivkontur:** dünne Linie zwischen Motiv und Hintergrund.
- **Presets:** mitgelieferte Vorlagen nach Motiv gruppiert und beschrieben, eigene Presets speichern und löschen.

### Verbessert
- Bildverarbeitung, Vektorisierung und KI laufen in eigenen Prozessen – die Oberfläche bleibt bedienbar.
- Fortschrittsanzeige mit Restzeit-Schätzung in der Kopfzeile.

## 1.0.0 – 20.11.2026

Erste Version.

- Bilder per Drag & Drop, Datei-Dialog oder Zwischenablage laden; Live-Vorschau mit Zoom
- Modi **Fläche** (Vektor), **Linien** (Kantenerkennung) und **Foto** (Dithering)
- Helligkeit, Kontrast, Gamma, Schwellwert (inkl. Auto/Otsu) und Vektorisierungs-Einstellungen
- Freistellen per KI (U²-Net) oder nach Farbe mit Klickpunkten
- Umrisslinie um das Motiv mit Abstand in mm (eigene LightBurn-Ebene)
- Export als SVG (mit mm-Maßen) sowie PNG/JPG/BMP mit DPI
- Historie der Umwandlungen mit Wiederherstellen der Einstellungen
- Installer für Windows (NSIS + portable) und macOS (Apple Silicon + Intel)
