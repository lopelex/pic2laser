# Pic2Laser – Handbuch

Dieses Handbuch beschreibt alle Funktionen und Dialoge von Pic2Laser aus Sicht der Anwendung – getrennt
nach **Lasern** und **Sticken**. Technische Einzelheiten stehen in [FUNCTION.md](FUNCTION.md), Neuerungen in
den [Release Notes](RELEASENOTES.md).

**Inhalt**

1. [Überblick und Arbeitsablauf](#1-überblick-und-arbeitsablauf)
2. [Die Oberfläche](#2-die-oberfläche)
3. [Bild laden](#3-bild-laden)
4. [Lasern und Sticken umschalten – Presets](#4-lasern-und-sticken-umschalten--presets)
5. [Einstellungen für beide Bereiche](#5-einstellungen-für-beide-bereiche)
6. [Lasern](#6-lasern)
7. [Sticken](#7-sticken)
8. [Ergebnis weitergeben](#8-ergebnis-weitergeben)
9. [Historie und Vereinigen](#9-historie-und-vereinigen)
10. [Dialoge](#10-dialoge)
11. [Tastenkürzel und Maus](#11-tastenkürzel-und-maus)
12. [Tipps und Lösungen](#12-tipps-und-lösungen)
13. [Am Handy benutzen](#13-am-handy-benutzen)

---

## 1. Überblick und Arbeitsablauf

Pic2Laser macht aus Fotos, Logos, Zeichnungen und Scans fertige Vorlagen

- **zum Lasern:** SVG-Vektoren und Rasterbilder (PNG, JPG, BMP) in der richtigen Größe in mm und mit DPI –
  direkt für LightBurn – oder G-Code für GRBL-Laser;
- **zum Sticken:** Stickdateien PES (Brother, Babylock, Bernette), DST (Tajima, fast jede Maschine),
  EXP (Melco), JEF (Janome, Elna) und VP3 (Husqvarna Viking, Pfaff) samt Stichplanung, oder SVG-Ebenen für Stickprogramme.

Alle KI-Funktionen laufen **lokal und offline** – Bilder verlassen den Rechner nicht.

### Lasern oder Sticken – der Unterschied

|  | Lasern | Sticken |
|---|---|---|
| **Werkzeug** | Der Laser brennt Linien, Flächen oder Graustufen ins Material. | Die Stickmaschine näht das Motiv mit Garn auf Stoff. |
| **Modi** | alle sechs: Fläche, Linien, Foto, Zeichnung, Farben, Relief | Fläche, Linien, Zeichnung, Farben – Foto und Relief sind gesperrt (Graustufen und Punktraster lassen sich nicht sticken) |
| **Ergebnis** | SVG, PNG, JPG, BMP für LightBurn, G-Code für GRBL | PES, DST, EXP (+ INF), JEF, VP3 mit fertig geplanten Stichen, dazu SVG-Ebenen für Stickprogramme |
| **Feinheit** | sehr fein, bis zum Laserpunkt (ca. 0,1 mm); Fotos und Graustufen möglich | Details ab ca. 1 mm; feinere Linien und kleine Schrift gehen verloren |
| **Farben** | optional eine Ebene je Farbe (z. B. andere Leistung je Ebene) | jede Farbe ist ein Garnwechsel – möglichst wenige Farben, am besten auf Brother-Garne gerastet |
| **Größe** | Breite/Höhe gilt für das ganze Bild | Breite gilt nur für das gestickte Motiv ohne Rand und Hintergrund |
| **Wichtigste Einstellung** | Material, DPI, Gravurart in LightBurn | Stoff (Dichte, Stichlänge, Zugausgleich, Unterlage) |
| **Presets** | 80 Vorlagen nach Eingangsbild und Material | 36 Vorlagen nach Stoff, Stil, Farbanzahl und Pixel-Look |

Umgeschaltet wird oben in der Seitenleiste mit **Lasern | Sticken** (siehe [Abschnitt 4](#4-lasern-und-sticken-umschalten--presets)).

**Der Ablauf in fünf Schritten**

1. **Bild laden** – Drag & Drop, Datei-Dialog, Zwischenablage oder Kamera.
2. **Preset oder Modus wählen** – oben „Lasern“ oder „Sticken“, dann eine passende Vorlage oder direkt
   einen Modus (Fläche, Linien, Foto, Zeichnung, Farben, Relief).
3. **Feinschliff** – Freistellen, Filter, Bildanpassung, Gesichter, Schrift, Formen. Jede Änderung wird sofort
   neu berechnet.
4. **Größe und Formate** – Breite oder Höhe in mm, Exportformate ankreuzen.
5. **Weitergeben** – Exportieren, an LightBurn senden oder das Ergebnis mit Strg/Cmd + Ziehen herausziehen.

Beim ersten Start erklärt eine **Einführungstour** diesen Ablauf. Dieses Handbuch öffnet sich in der App über
**?** oben rechts oder mit **F1**; dort startet „Tour starten“ die Einführungstour erneut.

---

## 2. Die Oberfläche

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ v…            [Fortschritt]   Bild öffnen… Kamera… In Historie speichern    │
│                               An LightBurn  Exportieren  Historie  ⚙  ?     │
├──────────────┬──────────────────────────────────────────┬──────────────────┤
│ Presets      │  Geteilt | Original | … | − + Einpassen   │ Historie         │
│ (fest oben)  │                                           │ (eingeklappt,    │
│──────────────│   Original            Ergebnis            │  solange leer)   │
│ Modus        │                                           │                  │
│ ▸ Vorbereitg.│                                           │                  │
│ Regler des   │                                           │                  │
│  Modus       │                                           │                  │
│ ▾ Vektoris.  │                                           │                  │
│ ▾ Formen     │                                           │                  │
│ ▾ Schrift &  │                                           │                  │
│   Konturen   │                                           │                  │
│ ▾ Ausgabe    │  Statuszeile: px, mm, DPI, Größe, Zeit    │                  │
└──────────────┴──────────────────────────────────────────┴──────────────────┘
```

### Kopfzeile

| Element | Funktion |
|---|---|
| **Versionsnummer** | Klick sucht sofort nach Updates. |
| **Update x.y.z** | erscheint, wenn eine neue Version vorliegt – öffnet den Update-Dialog. |
| **Fortschritt** | Balken mit Restzeit während Berechnungen und Downloads, daneben **Abbrechen** (Esc). |
| **Bild öffnen…** | Datei-Dialog (Strg/Cmd+O). |
| **Kamera…** | Kamera-Dialog (Strg/Cmd+K). |
| **In Historie speichern** | legt das aktuelle Ergebnis mit allen Einstellungen in der Historie ab, ohne zu exportieren (Strg/Cmd+S). |
| **An LightBurn** | fügt das Ergebnis ins offene LightBurn-Projekt ein (Strg/Cmd+L). |
| **Exportieren** | speichert alle gewählten Formate (Strg/Cmd+E). |
| **Historie** | blendet die Historie-Spalte ein und aus. Solange die Historie leer ist, bleibt die Spalte eingeklappt; der erste Eintrag blendet sie ein. |
| **⚙ (Zahnrad)** | Menü mit **KI-Modelle…** (Modelle laden und entfernen), **Schriften…** (weitere Strichschriften), **Leistung…** (GPU und Cache), **Testvorlagen…** (Ausrichtung und Linienabstand) und **Handy-Zugriff…**. |
| **?** | Hilfe: öffnet dieses Handbuch (wie F1); darin „Tour starten“ für die Einführungstour. |

Die Knöpfe tragen ein Icon vor der Beschriftung. In schmalen Fenstern (unter ca. 1100 px) bleiben nur die
Icons, die Beschriftung steht dann im Tooltip; **Exportieren** bleibt immer beschriftet.

### Seitenleiste (links)

Oben fest der Bereich **Presets** – Umschalter **Lasern | Sticken**, rechts daneben vier Icon-Knöpfe
(**Preset speichern**, **Preset löschen**, **Zurücksetzen**, **Alle auf-/zuklappen ⇕**), darunter die Preset-Auswahl. Darunter scrollen die Einstellungen – in der Reihenfolge, in der das Bild
verarbeitet wird:

1. **Modus** – bestimmt, welche Abschnitte darunter erscheinen.
2. **Vorbereitung** – wirkt auf das Bild, bevor der Modus es umwandelt: Verzerrung korrigieren →
   Altes Foto restaurieren → KI-Vergrößerung → Freistellen → Filter → Bildanpassung → Gesichtszüge hervorheben. („Restaurieren“ kann über
   „Reihenfolge“ auch erst nach dem Freistellen laufen.) Bei **Linien (KI)** und **Relief** wirken
   Bildanpassung und Gesichter auf die von der KI erzeugte Strichzeichnung bzw. Tiefenkarte.
3. Die Regler des gewählten Modus als eigener Bereich, benannt nach dem Modus (**Linien**,
   **Zeichnung**, **Farben**, **Relief (3D)**, **Dithering**); eingeklappt zeigt die Kopfzeile das gewählte Verfahren.
   Im Modus Fläche gibt es ihn nicht.
4. **Vektorisierung** und **Formen verbessern** (Fläche, Linien, Farben) – wie aus dem Schwarz-Weiß-Bild
   Vektorpfade werden; eingeklappt zeigt die Kopfzeile geänderte Werte (z. B. „Flecken 10 px“) bzw. die
   eingeschalteten Verbesserungen.
5. **Schrift & Konturen** – wirkt auf das Ergebnis des Modus: Schrift & Logos sauber darstellen,
   Motivkontur und Umrisslinie, je als eine Checkbox; die zugehörigen Regler erscheinen, sobald sie
   eingeschaltet ist. Ob „Formen verbessern“ auch für die Schrift gilt, legt „Reihenfolge zu „Schrift &
   Logos““ im Bereich **Formen verbessern** fest.
6. **Ausgabe** – Ausgabegröße, Exportformate und je nach Format G-Code bzw. Stickdatei.

Jeder Bereich hat eine eigene, leichte Hintergrundfarbe, damit man in der langen Leiste sieht, wo man gerade ist.
Ein Klick auf die Kopfzeile eines Bereichs klappt ihn auf oder zu (beim Start der App
sind alle Bereiche eingeklappt). Der Icon-Knopf **⇕** oben rechts (scrollt nicht mit) klappt
**alle** Bereiche auf bzw. ein. Eingeklappt zeigt die Kopfzeile, was darin eingeschaltet ist – z. B. „Freistellen (BEN2) · Bildanpassung“ –, ein **orangefarbener Punkt** markiert, dass
dort etwas vom Standard abweicht. Bei „Ausgabe“ stehen Größe und Formate in der Kopfzeile.

Abschnitte, die zum gewählten Modus nicht passen, sind ausgeblendet. Längere Erklärungen sind eingeklappt –
das kleine **i** neben einer Überschrift bzw. Checkbox blendet sie ein (der Zustand wird gemerkt). In der
Kopfzeile eines Bereichs gibt es höchstens ein **i**, es gilt für alle Erklärungen darin. **Doppelklick auf einen Regler** setzt ihn auf den
Standardwert zurück. Ein **⤓** hinter einer Auswahl bedeutet: Das KI-Modell wird beim ersten Gebrauch
geladen. **NC** kennzeichnet Modelle, die nur nicht-kommerziell genutzt werden dürfen.

### Vorschau (Mitte)

- **Geteilt | Original | Ergebnis:** beide Bilder nebeneinander oder eines groß.
- **Angepasst:** das Bild nach Freistellen, Filtern, Bildanpassung und Gesichtern – genau das, was der Modus umwandelt.
  Immer in Farbe, auch wenn die meisten Modi nur die Helligkeit auswerten. *Linien (KI)*: das Bild, das die KI bekommt,
  ohne Bildanpassung (die wirkt dort erst auf die Linien). *Relief*: die Tiefenkarte, sie ist immer grau.
  Hilft beim Einstellen von Kontrast und Gamma.
- **Überlagert:** das Ergebnis deckungsgleich über dem blassen Original, zum Vergleichen von Form und Lage.
- **Zoom:** Mausrad zoomt stufenlos (50–1600 %) auf die Mausposition; Trackpad: Pinch zoomt, zwei Finger
  verschieben. Knöpfe **−**, **+** und **Einpassen**.
- **Verschieben:** in Original und Ergebnis mit gedrückter linker (oder mittlerer) Maustaste.
  Beide Ansichten laufen synchron.
- **Statuszeile:** Pixelgröße, Endgröße in mm, DPI, Dateigröße des SVG und Rechenzeit.
- **Info im Ergebnisfeld:** welche Dateien beim Herausziehen (Strg/Cmd + Ziehen) mitkommen, Größe in mm, DPI.
- **Info im Originalfeld:** Größe und Bearbeitungsschritte des aufbereiteten Originals.
- Markierungen im Original: entfernter Hintergrund rot schraffiert mit Schnittlinie, Klickpunkte
  (Plus/Minus), erkannte Schrift blau.
- **Knöpfe oben rechts:** im Original **Maßstab** (Größe nach einer Strecke oder einem Kreis mit bekanntem
  Maß, siehe [Ausgabegröße](#ausgabegröße)), im Ergebnis **Maß prüfen** (nachmessen, ändert nichts) und
  **Radieren** (siehe [Ergebnis radieren](#ergebnis-radieren)). Im Modus Relief zusätzlich **3D-Ansicht**, nach dem
  Übernehmen einer 3D-Ansicht im Original **3D zurück**.

### Historie (rechts)

Alle exportierten oder gespeicherten Umwandlungen – siehe [Abschnitt 9](#9-historie-und-vereinigen).
Solange die Historie leer ist, ist die Spalte eingeklappt und die Vorschau entsprechend breiter.
Überschrift, **Leeren**, Suche und Sortierung stehen fest oben; nur die Liste darunter scrollt.

---

## 3. Bild laden

- **Drag & Drop** einer Bilddatei ins Fenster.
- **Bild öffnen…** bzw. Strg/Cmd+O, oder auf dem Startbildschirm „Datei auswählen“.
- **Einfügen** aus der Zwischenablage mit Strg/Cmd+V.
- **Kamera** (Strg/Cmd+K) – siehe [Kamera-Dialog](#kamera).
- Formate: PNG, JPG, WebP, BMP, GIF, AVIF, ICO, SVG.
- **SVG** wird ohne Skripte gerendert und auf 3000 px an der längeren Seite gerastert; Transparenz bleibt
  erhalten. Steht eine Breite in mm, cm oder Zoll in der Datei, wird sie als Ausgabebreite übernommen.
- Klickpunkte, Farb- und Stickänderungen gehören zum Bild und werden beim Laden eines neuen Bildes
  zurückgesetzt; alle übrigen Einstellungen bleiben.

---

## 4. Lasern und Sticken umschalten – Presets

Oben in der Seitenleiste wählt der Umschalter **Lasern | Sticken**, für welche Aufgabe die Vorlagen gezeigt
werden. Die App startet immer mit **Lasern**; „Sticken“ gilt bis zum Beenden.

| | Lasern | Sticken |
|---|---|---|
| Modi | alle sechs | Fläche, Linien, Zeichnung, Farben (Foto und Relief sind ausgegraut – sie liefern keine Stickdatei; steht der Modus auf einem davon, wechselt er auf Fläche) |
| Vorlagen | 80 Vorlagen, gegliedert nach Eingangsbild | 36 Vorlagen nach Stoff, Stil, Farbanzahl und Pixel-Look |
| Typische Formate | SVG, PNG, JPG, BMP, G-Code | PES, DST, EXP (+ INF), JEF, VP3, SVG-Ebenen |

- **Preset wählen:** Auswahlliste – stellt alle Regler für die Aufgabe ein; jede Vorlage hat eine kurze
  Beschreibung. Die **Exportformate** bleiben dabei erhalten (Ausnahme: Stick-Vorlagen setzen PES).
- **Eigene Presets:** Der Icon-Knopf **Preset speichern** (Diskette, rechts neben Lasern | Sticken) blendet
  unter der Auswahl ein Namensfeld ein – Namen eingeben, **Speichern** (oder Enter; ✕, Esc oder ein zweiter
  Klick auf die Diskette bricht ab). Ein gleichnamiges Preset wird überschrieben.
  Der **Papierkorb** rechts neben der Diskette löscht das gewählte eigene Preset (bei Vorlagen ausgegraut).
  Ein eigenes Preset erscheint in der Liste, in der es gespeichert wurde (*Lasern* oder *Sticken*). Presets
  aus älteren Versionen stehen unter *Sticken*, wenn ein Stickformat (PES, DST, EXP, JEF, VP3) gewählt ist und der Modus eine
  Stickdatei liefert, sonst unter *Lasern*.
- **Zurücksetzen** (Icon-Knopf mit kreisförmigem Pfeil): alle Einstellungen auf Standard, die Exportformate
  bleiben. Alle Bereiche der Seitenleiste werden dabei eingeklappt, wie bei jedem Start der App.
- Nach Änderungen an einem gewählten Preset erscheint ein Hinweis darunter.

---

## 5. Einstellungen für beide Bereiche

Diese Abschnitte gelten beim Lasern wie beim Sticken (sofern der Modus sie anbietet). Sie stehen hier in
derselben Reihenfolge wie in der Seitenleiste – und wie das Bild verarbeitet wird:

| Bereich in der Seitenleiste | Abschnitte |
|---|---|
| (immer offen) | Modus |
| **Vorbereitung** | Altes Foto restaurieren, Verbesserung, Freistellen, Filter, Bildanpassung, Bereiche aufhellen, Gesichter |
| (immer offen) | Regler des Modus, z. B. Linien – die übrigen Modi stehen in [Abschnitt 6](#6-lasern) |
| **Vektorisierung**, **Formen verbessern** | je ein eigener Bereich |
| **Schrift & Konturen** | Schrift & Logos, Motivkontur, Umrisslinie, Ergebnis radieren |
| **Ausgabe** | Ausgabegröße, Exportformate, G-Code (siehe [Abschnitt 6](#6-lasern)), Stickdatei (siehe [Abschnitt 7](#7-sticken)) |

### Modus

| Modus | Wofür | Ergebnis | Lasern | Sticken |
|---|---|---|---|---|
| **Fläche** | Logos, Schrift, Silhouetten, Grafiken | gefüllte Vektorflächen | ✓ | ✓ Füllstich |
| **Linien** | Strichzeichnungen, Porträts als Zeichnung | Linien als Vektorflächen | ✓ | ✓ Füllstich/Kontur |
| **Foto** | Fotogravur | Dithering-Rasterbild | ✓ | – |
| **Zeichnung** | Fotos und SVG-Dateien in 43 Zeichenstilen | offene Linien, auf Wunsch in mehreren Ebenen | ✓ | ✓ Steppstich, je Ebene ein Garn |
| **Farben** | farbige Logos, Grafiken, Stickvorlagen | je Farbe eine Ebene | ✓ | ✓ je Farbe ein Garn |
| **Relief** | 3D-Reliefgravur in Holz | Graustufen-Tiefenkarte | ✓ | – |

Unter den Modus-Knöpfen steht ein Hinweis, wofür der Modus gedacht ist und wie er in LightBurn graviert wird.

### Altes Foto restaurieren

Häkchen **Altes Foto restaurieren**, dann:

- **Rauschen & Körnung entfernen** (SCUNet).
- **Kratzer & Staub entfernen** mit **Empfindlichkeit** und **Gesichtsschutz** *Geschätzt* (5 Gesichtspunkte)
  oder *Genau* (Face Parsing, NC) – Augen, Brauen, Nase und Mund werden nie aufgefüllt.
- **Gesichter restaurieren** – Modell *RestoreFormer++* oder *CodeFormer* (NC, mit Regler **Treue zum
  Original**), Regler **Stärke**.
- **Reihenfolge:** vor dem Freistellen oder danach (dann wird aus dem unbearbeiteten Original freigestellt).
- Darunter steht, was gemacht wurde; das Original zeigt das restaurierte Bild.

### Verbesserung

- **Verzerrung korrigieren** – zieht eine schräg fotografierte oder gewölbte Fläche gerade (Schild, Blatt,
  Etikett, Gravur auf einer Flasche oder einem Becher). Das läuft vor allen anderen Schritten; danach
  arbeitet die App mit dem entzerrten Bild.
  - **Form der Fläche:** *Flach (schräg fotografiert)* oder *Gewölbt (Zylinder, z. B. Flasche, Becher)*.
  - **Auf die Fläche zuschneiden** (Standard an): Nur die Fläche zwischen den Ecken bleibt, der Rest
    des Fotos fällt weg. Ausgeschaltet wird das ganze Foto mit entzerrt: Die Fläche ist gerade, die
    Umgebung bleibt erhalten (meist schräg gedehnt), Bereiche außerhalb des Fotos sind durchsichtig.
    Beim Zylinder reicht das Bild höchstens bis zu den sichtbaren Rändern des Zylinders. Die Breite
    in mm gilt dann für das ganze Bild, nicht nur für die Fläche.
  - **Schneller im Bild:** Der Knopf **Entzerren** oben rechts im Original schaltet „Verzerrung
    korrigieren“ ein und startet gleich **Ecken anpassen**. Ein Kasten darüber bietet **Flach**/**Gewölbt**,
    **Wölbung**, **Zuschneiden**, **Neu erkennen**, **Aus** und **Kanten**; **Fertig** oder Esc beendet.
  - **Ecken:** Beim Einschalten sucht die App die größte viereckige Fläche, die sich vom Hintergrund
    abhebt. Findet sie keine, liegen die Punkte auf den Bildecken und **Ecken anpassen** ist gleich aktiv.
    **Neu erkennen** sucht noch einmal. Mit **Kanten** (Standard an, gemeinsam mit Maßstab und Maß prüfen)
    werden die gefundenen Ecken danach in voller Auflösung an die Kanten der Fläche angepasst
    („an die Kanten angepasst ✓“) – auf Bruchteile eines Pixels genau.
  - **Ecken anpassen:** Das Original zeigt das unveränderte Foto mit Ziehpunkten. Die runden Punkte auf
    die Ecken der Fläche ziehen; das Ergebnis rechnet nach jedem Loslassen neu. Bei abgerundeten Ecken
    die Punkte dorthin legen, wo sich die geraden Kanten treffen würden. Die gestrichelten Hilfslinien
    zeigen, wo Viertel der Breite und die halbe Höhe nach dem Entzerren liegen. Eine **Lupe** zeigt die
    Ecke vergrößert (mit der Maus neben dem Zeiger, am Handy beim Ziehen über dem Finger). Mit **Kanten**
    rastet eine losgelassene Ecke dort ein, wo sich die beiden Kanten der Fläche treffen; **Alt** beim
    Loslassen setzt sie frei. **Fertig** (oder Esc) zeigt wieder das entzerrte Bild.
  - **Gewölbt:** Zusätzlich gibt es gelbe Punkte in der Mitte der oberen und unteren Kante – auf die
    gebogene Kante ziehen. **Wölbung (Bogen)** sagt, wie weit sich die Fläche um den Zylinder legt
    (0° = flach, 180° = die ganze sichtbare Vorderseite). Sind Schrift oder Muster am Rand noch
    gestaucht, die Wölbung erhöhen; wirken sie am Rand zu breit, verringern.
  - Breite und Höhe ergeben sich aus den gemessenen Kanten; ein schräger Blick lässt sich daraus nicht
    ganz genau zurückrechnen. Stimmt das Seitenverhältnis nicht, unter **Ausgabe** die echte Breite
    eintragen und die Höhe prüfen.
  - Klickpunkte fürs Freistellen werden beim Ändern der Ecken verworfen (sie gehören zum alten Bild).
- **KI-Vergrößerung 4× (Real-ESRGAN)** für kleine oder unscharfe Bilder.

### Freistellen (Hintergrund entfernen)

**Methode:**

| Methode | Wann | Hinweis |
|---|---|---|
| Aus | Bild ohne störenden Hintergrund | – |
| Motiv – schnell (U²-Net) | einfache Motive vor ruhigem Hintergrund | mitgeliefert, ca. 1 s |
| Motiv – präzise (IS-Net) ⤓ | allgemeine Fotos | Download |
| Motiv – gut & sparsam (BEN2) ⤓ | saubere Fotos, wenig Speicher | ca. 3 GB RAM, schwächer bei alten/verrauschten Fotos |
| Motiv – beste Qualität (BiRefNet) ⤓ | schwierige Kanten | ca. 6,7 GB RAM, weicht sonst auf BEN2 bzw. IS-Net aus |
| Motiv – Porträt & Haare (MODNet) ⤓ | Personen | Download |
| Objekt anklicken – schnell (MobileSAM) | ein bestimmtes Objekt | Linksklick = Motiv, Rechtsklick/Alt+Klick = ausschließen |
| Objekt anklicken – genau (SAM 2.1) ⤓ | feine Grenzen, ähnliche Farben | ca. 180 MB, ca. 0,9 GB RAM |
| Himmel entfernen – schnell | Landschaft, Gebäude, Fahrzeuge | ohne KI, vom oberen Rand bis zum Horizont |
| Himmel entfernen – Motiv geschützt (BEN2) ⤓ | helle/bläuliche Motive vor Himmel | KI schützt das Hauptmotiv |
| Nach Farbe | einfarbiger Hintergrund | ohne KI, vom Rand aus + Klickpunkte |

**Weitere Optionen je nach Methode:**

- **Entfernten Hintergrund ausblenden** – Schachbrett statt roter Schraffur (nur Anzeige).
- **Maskenschwelle** (KI-Methoden) – höher = engere Maske, niedriger = mehr vom Motiv bleibt.
- **Farbtoleranz** (Nach Farbe, Himmel) – erlaubter Farbsprung; **Hintergrund vom Bildrand aus entfernen**.
- **Klickpunkte:** ins Original klicken, um weitere Bereiche zu entfernen (bzw. bei „Objekt anklicken“
  Motiv/Ausschluss zu markieren). Klick auf einen Punkt entfernt ihn. **Punkte zurücksetzen** löscht alle.
- **Maske verfeinern** (alle Methoden):
  - *Kante verschieben* (−3…+3 mm): Plus lässt einen Rand stehen, Minus schneidet Säume weg.
  - *Kante glätten* (0…3 mm): rundet Zacken ab.
  - *Flecken entfernen* (0…5 % der Bildfläche): lose Fehltreffer.
  - *Löcher füllen* (0…5 %): Lücken im Motiv; Hintergrund am Rand bleibt weg.
  - *Nur das größte Motiv behalten.*

### Filter

Filter verändern das Bild, **bevor** der Modus es umwandelt. Du stellst dir die Liste selbst zusammen.

1. **+ Filter hinzufügen** öffnet die Auswahl. Jede Kachel zeigt dein eigenes Bild mit diesem Filter – einschließlich der
   Filter, die schon in der Liste stehen. Ein Klick fügt ihn an.
2. Die Regler des Filters einstellen. Die kleine **Vorschau** darüber folgt sofort. **Gedrückt halten** zeigt das Bild ohne
   Filter, **Groß ansehen** öffnet die Ansicht *Angepasst*.
3. Die Liste läuft **von oben nach unten**. Mit ↑ und ↓ änderst du die Reihenfolge, das Häkchen schaltet einen Filter
   vorübergehend aus, ⧉ verdoppelt ihn, ✕ entfernt ihn.

- **Helligkeit / Kontrast, Belichtung, Gamma, Tonwertkorrektur** – Tonwerte ändern. Bei flauen Fotos hilft die
  Tonwertkorrektur: *Schwarzpunkt* hoch, *Weißpunkt* herunter.
- **Auto-Tonwerte** – sucht Schwarz- und Weißpunkt selbst und passt sich jedem Foto an. *Mitteltöne ausgleichen* hellt
  dunkle Bilder auf, *Farbstich entfernen* hilft bei vergilbtem Papier.
- **Lokaler Kontrast** – verstärkt den Kontrast in jedem Bildteil für sich: Zeichnung in Fell, Haaren, Wolken und dunkler
  Kleidung. Wird Himmel oder Haut körnig, *Stärke* senken.
- **Hintergrund ausgleichen** – entfernt Schatten und Lichtverläufe bei abfotografierten Zeichnungen, Schrift und Gravuren.
  *Größe* größer wählen als die breiteste dunkle Stelle, sonst wird ihre Mitte hell. Für Kreidetafeln *Heller Hintergrund*
  ausschalten. Nicht für Fotos gedacht.
- **Farbton / Sättigung** – Farben verschieben, kräftiger oder blasser machen.
- **Farbe ersetzen** – macht aus einer Farbe eine andere: Stempel, Karolinien, Flecken oder farbiges Papier weiß, helle
  Schrift schwarz. *Diese Farbe* anklicken, im Farbwähler die **Pipette** nehmen und im Original auf die Stelle klicken.
  Bleiben Reste, *Toleranz* erhöhen. Für mehrere Farben den Filter verdoppeln (⧉).
- **Graustufen** – mit *Farbfilter*: „Rot“ macht Haut hell und den Himmel dunkel, „Blau“ umgekehrt.
- **Invertieren** – Negativ.
- **Tonstufen** – wenige Helligkeitsstufen wie bei einem Plakat; beim Relief werden daraus Terrassen.
- **Schwelle** – nur Schwarz und Weiß.
- **Weichzeichnen, Unscharf maskieren** – verwischen bzw. schärfen. Unscharf maskieren mit großem Radius macht flaue
  Bereiche plastischer.
- **Median** – entfernt Körnung und kleine Flecken, Kanten bleiben scharf.
- **Flächen glätten** – macht unruhige Stellen zu glatten Flächen, kräftige Kanten und dünne Linien bleiben. Das ergibt
  weniger kleine Farbflecken beim Lasern und Sticken. Höhere *Toleranz* = stärker vereinfacht. Davor ein kleiner *Median*
  hilft bei Körnung.
- **Kanten finden** – nur die Kanten, Flächen werden leer.
- **Tusche** – kräftige Linien und schwarz gefüllte Schatten wie im Holzschnitt, gut für *Fläche*. *Strichbreite* größer =
  ruhiger, *Linien* höher = mehr Einzelheiten, *Schatten* höher = mehr Schwarz (0 = nur Linien).

Gut zu wissen:

- Radien beziehen sich auf 1000 Pixel der längeren Bildseite. Ein Filter wirkt deshalb bei jeder Bildgröße gleich stark.
- Erst nach den Filtern kommt die **Bildanpassung**. Die kleine Vorschau zeigt nur die Filter, *Angepasst* beides.
- Bei **Linien (KI)** bekommt die KI schon das gefilterte Bild. Beim **Relief** wirken die Filter auf die fertige Tiefenkarte.
- Freistellen, Gesichts- und Schrifterkennung sehen das Bild ohne Filter. Auf die *SVG-Zeichnung* wirken Filter nicht.
- Ist das Motiv freigestellt, richten sich *Auto-Tonwerte*, *Lokaler Kontrast* und *Hintergrund ausgleichen* nur nach dem
  Motiv.
- Filter werden in Presets und in der Historie mitgespeichert. Der Median braucht bei sehr großen Fotos einige Sekunden.

### Bildanpassung

**Helligkeit, Kontrast, Gamma, Weichzeichnen, Schärfen, Invertieren.** Im Modus Farben wirken sie auf die
Farben (je Kanal). Bei **Linien (KI-Strichzeichnung)** und **Relief** wirken sie auf das, was die KI erzeugt
hat (Strichzeichnung bzw. Tiefenkarte) – beim Relief steuern Kontrast und Gamma so die Tiefenwirkung.

### Bereiche aufhellen (alle außer Relief)

Für einzelne Stellen, die beim Umwandeln zu dunkel oder zu hell werden – z. B. ein Schatten unter der Nase,
am Hals oder eine Spiegelung.

1. Häkchen **Bereiche aufhellen/abdunkeln** setzen – erst dann klappen die Regler auf – und **Malen** drücken. Das Original wird zur Malfläche, der Mauszeiger zeigt einen Kreis in Pinselgröße.
2. **Pinsel** *Aufhellen* oder *Abdunkeln* wählen. Darunter stehen die Regler dieser Art – Aufhellen und
   Abdunkeln haben je eigene **Pinselgröße**, **Stärke** und **Weicher Rand**. Die Pinselgröße gilt für neue Striche.
3. Mit gedrückter Maustaste (am Handy mit dem Finger) über die Stelle fahren. Gelb markiert = aufhellen,
   blau = abdunkeln. Nach jedem Strich rechnet das Ergebnis neu.
4. **Stärke** und **Weicher Rand** einstellen – beide gelten für alle Striche der gewählten Art und lassen sich
   jederzeit ändern (z. B. Aufhellen 60 %, Abdunkeln 30 %).
   Weicher Rand 0 = harte Kante, 100 % = der Strich läuft von der Mitte an weich aus. Der gestrichelte innere
   Kreis der Pinselspitze zeigt, bis wohin die volle Wirkung reicht.
5. **Fertig** oder **Esc** beendet das Malen.

- **Rückgängig** (beim Malen auch **Strg/Cmd+Z**) nimmt den letzten Strich zurück, **Alle löschen** alle.
- Schwarz und Weiß bleiben erhalten, nur Grautöne werden heller bzw. dunkler. Zweimal über dieselbe Stelle
  malen verstärkt nicht – dafür die Stärke erhöhen.
- Beim Malen zoomt das Mausrad weiter, verschoben wird mit der mittleren Maustaste.
- Ohne Häkchen bleiben die Striche erhalten, wirken aber nicht – so lässt sich vorher/nachher vergleichen.
- Die Striche gehören zum Bild: Ein Preset lässt „Bereiche aufhellen“ samt Reglern unverändert, die Striche werden nicht in Presets gespeichert und beim Ändern der Ecken
  (Verzerrung korrigieren) verworfen.

### Gesichter (alle außer Relief)

- **Schatten im Gesicht aufhellen** mit Regler **Aufhellen** – gleicht großflächige Schatten auf der Haut
  (unter Nase, Kinn, Augen, an der Wange) an die beleuchteten Stellen an, damit sie beim Umwandeln nicht zu
  schwarzen Flecken werden. Augen, Brauen, Nasenlöcher, Lippenfuge, Haare und Bart bleiben dunkel.
  Bleibt ein einzelner Schatten zurück, mit **Bereiche aufhellen** nachhelfen.
- **Gesichtszüge hervorheben** – Augen, Brauen und Gesicht kontrastreicher (wirkt nach der Bildanpassung,
  vor der Umwandlung im Modus); im Modus Linien wird jedes
  Gesicht zusätzlich fein nachgezeichnet.
- **Reihenfolge** (vor/nach dem Freistellen), **Merkmale finden** *Geschätzt* oder *Genau* (Face Parsing, NC),
  eigene Regler für **Mund, Nase, Kinn, Wangen** (0 = aus).
- Erkannte Gesichter werden im Original orange gestrichelt markiert (nur als Hinweis, nicht im Ergebnis).

### Linien (Modus Linien)

- **Verfahren:** *KI-Strichzeichnung* oder *Kantenerkennung (Canny)*.
- **Modell** (KI): *Feine Linien* (viele Details, Schraffur), *Kräftige Konturen* (dicke, geschlossene
  Umrisse), *Zarte Skizze* (wenige Bleistiftstriche), *Tusche-Porträt* (nur Gesichter, Haare als Fläche),
  *Feine Kanten* (TEED, zeichnet auch Maserung mit).
- **Detailgrad, Linienschwelle, Linien verstärken** (KI) bzw. **Empfindlichkeit, Linienstärke** in mm (Canny).

### Vektorisierung (Fläche, Linien, Farben)

- **Schwellwert** mit **Auto** (Otsu) – trennt Schwarz von Weiß.
- **Flecken entfernen, Ecken glätten, Kurven-Toleranz, Arbeitsauflösung.**

### Formen verbessern (Fläche, Linien, Farben)

- **Formen begradigen** mit **Toleranz** (mm) – Kanten werden zu exakten Geraden, Kreisbögen, Kreisen,
  Ellipsen; **Winkel einrasten** richtet auf 0°/45°/90° aus und macht rechte Winkel exakt.
- **Glatte Konturen (KI)** (Fläche) – runde, ruhige Umrisse statt Treppenstufen bei kleinen Vorlagen.
- **Ruhige Linien** (Linien) – Linien auf gleichmäßige Breite, **Linien glätten** und **Kurze Striche
  entfernen** (mm).
- **Reihenfolge zu „Schrift & Logos“** (nur sichtbar, wenn „Schrift & Logos“ eingeschaltet ist) –
  Verbesserungen auch auf erkannte Schrift anwenden oder nicht.

### Schrift & Logos (Fläche, Linien, Foto, Farben)

- **Schrift & Logos sauber darstellen** – erkennt Schrift per KI und zeigt die Buchstaben scharf und gefüllt
  statt gerastert.
- **Modell**: *Standard* (PP-OCRv4), *Genauer* (PP-OCRv5 mobil) oder *Beste Qualität* (PP-OCRv5 Server –
  langsam, braucht viel Arbeitsspeicher). Die PP-OCRv5-Modelle werden beim ersten Gebrauch geladen.
- **Erkennung** vor oder nach dem Freistellen, **Logos einbeziehen**, **Schriftstärke**.
- **Erweitert** (aufklappen): **Empfindlichkeit** (höher = findet blassere Schrift, aber mehr Fehltreffer),
  **Auflösung** (höher = kleinere Schrift, langsamer), **Mehrere Größen prüfen** (große und kleine Schrift
  im selben Bild, dauert etwa 3–5-mal so lange), **Rahmen um die Schrift**, **Zeilen zusammenfassen**,
  **Kleinste Schrifthöhe**, **Größte Zeilenhöhe** und **Gesichter ausschließen**.
- Im Modus Farben wird jeder Schriftzug zu einer sauberen, einfarbigen Fläche; Glätten und Kleinstflächen lassen ihn unverändert.
- Erkannte Bereiche werden im Original blau markiert.

### Motivkontur (alle außer Relief)

**Motivkontur: dünne Linie zum Hintergrund** mit **Linienstärke** in mm – hilft, wo Motiv und Hintergrund
ineinander verschwimmen. Im Modus Farben als eigene schwarze Ebene, beim Sticken als Steppstich.

### Umrisslinie

**Umrisslinie um das Motiv zeichnen** mit **Abstand** (mm), **Lücken schließen** und **Nur Umrisslinie (ohne
Gravur)**. Im SVG als rote Linie (eigene Ebene in LightBurn, z. B. zum Ausschneiden), in Rasterbildern
schwarz, in Stickdateien als schwarzer Steppstich.

### Ergebnis radieren

Für Reste, die im Ergebnis nicht hingehören – etwa schwarze Kanten eines Gehäuses rund um ein Logo oder
Flecken vom Hintergrund.

1. **Radieren** drücken – im Abschnitt „Ergebnis radieren“ oder mit dem Knopf oben rechts in der
   Ergebnis-Vorschau. Der Mauszeiger zeigt einen roten Kreis in **Radiergröße**. Oben im Ergebnis
   erscheint ein Kasten mit **Größe**, **Rückgängig** und **Alle löschen** – du musst dafür nicht in die
   Seitenleiste.
2. Im Ergebnis mit gedrückter Maustaste (am Handy mit einem Finger) über die Stellen fahren. Was wegfällt,
   ist rot markiert; danach rechnet Pic2Laser das Ergebnis neu.
3. **Fertig** oder Esc beendet das Radieren. **Rückgängig** bzw. Strg/Cmd+Z nimmt den letzten Strich zurück,
   **Alle löschen** entfernt alle.

- Radierte Stellen werden nicht graviert und fehlen auch im SVG, in den Rasterbildern und in der Stickdatei.
- Die Striche bleiben erhalten, wenn du Einstellungen änderst. Sie gehören zum Bild: nicht in Presets, wohl
  aber in der Historie; ein neues Bild oder neue Ecken bei „Verzerrung korrigieren“ verwerfen sie.
- Mausrad zoomt auch beim Radieren, verschieben mit der mittleren Maustaste.
- Beim Vereinigen mit einem Historie-Eintrag ist Radieren nicht möglich.
- Ein sehr kleines Loch mitten in einer schwarzen Fläche kann im SVG wieder zulaufen, wenn es kleiner ist als
  **Flecken** unter Vektorisierung – dann etwas großzügiger radieren.

### Ausgabegröße

- **Breite (mm)** oder **Höhe (mm)** – das Seitenverhältnis bleibt erhalten.
- **Weiß als transparent (PNG/SVG).**
- **Maßstab** – Größe über ein bekanntes Maß im Bild statt über die Gesamtbreite:
  1. **Maßstab** drücken – hier oder mit dem Knopf oben rechts im Original. Oben im Original wählst du
     **Strecke** oder **Kreis**.
  2. *Strecke:* im Original eine Strecke ziehen, deren echtes Maß du kennst, z. B. einen Lochabstand, eine Kante oder
     ein mitfotografiertes Lineal. Eine Lupe hilft, die Enden genau zu setzen (am Handy erscheint sie beim
     Ziehen über dem Finger); **Shift** rastet waagerecht,
     senkrecht oder auf 45° ein. Die Enden lassen sich danach verschieben, eine neue Strecke ziehst du
     einfach woanders im Bild. *Kreis:* drei Punkte auf den Rand eines Kreises klicken, dessen Durchmesser
     du kennst (Bohrung, Münze, runder Deckel) – möglichst weit auseinander. Nach dem zweiten Punkt zeigt
     eine gestrichelte Vorschau den Kreis; die Punkte lassen sich danach verschieben, Esc verwirft einen
     angefangenen Kreis.
     - **Kanten** (Häkchen im Kasten, Standard an): Punkte rasten an der nächsten Hell-Dunkel-Kante ein und
       werden grün. Strecken-Enden rücken dabei nur entlang der Strecke auf die Kante – so misst du den
       Abstand zweier Kanten wie mit einem Messschieber, auch wenn du nicht genau triffst. Ein Kreis wird
       nach dem dritten Punkt ringsum an den Rand angepasst (grüner Kreis, „Kante ✓“) – bei Bohrungen und
       Münzen deutlich genauer als drei Klicks, Schrift oder Kerben am Rand stören kaum. Hat die Scheibe einen dunklen Rand
       (Seitenkante, Brandkante, Schatten), gilt die Kante der Oberseite. **Alt** gedrückt
       halten setzt einen Punkt frei, ohne Einrasten.
  3. Oben im Original unter **Soll** bzw. **Soll Ø** das echte Maß in mm eintragen und **Skalieren** (oder
     Enter) drücken. Pic2Laser setzt die Breite so, dass Strecke bzw. Durchmesser genau dieses Maß bekommt.
- **Maßstab – gut zu wissen:** Die Zahl am Maß zeigt immer, wie groß es in der Ausgabe wird. **Fertig**
  oder Esc beendet den Maßstab, **Strecke löschen** bzw. **Kreis löschen** entfernt das Maß (die Breite
  bleibt). Die Strecke gehört zum Bild: nicht in
  Presets, wohl aber in der Historie.
- **Maßstab bei schrägen Fotos:** erst **Verzerrung korrigieren**, dann messen – gemessen wird im
  entzerrten Bild. Neue Ecken verwerfen die Strecke.
- **Maßstab beim Sticken:** Mit Stickformat bezieht sich das Maß auf die **Stickdatei** (siehe unten); SVG
  und Rasterbilder sind dann größer, weil sie die ganze Bildbreite behalten.
- **Maß prüfen** – im Ergebnis nachmessen, ohne etwas zu ändern: Knopf **Maß prüfen** oben rechts im
  Ergebnis, dann **Strecke** ziehen oder beim **Kreis** drei Punkte auf den Rand setzen. Angezeigt wird das
  Maß in der Ausgabe (mit Stickformat die gestickte Länge, „gestickt“). Einrasten an **Kanten** wie beim
  Maßstab – im Ergebnis sind die Kanten scharf, das rastet besonders sicher ein. Auf einer **Linie** (rote
  Umrisslinie, Konturstriche) rastet der Punkt auf ihre **Mitte** ein – dort fährt der Laser. Liegt die
  Umrisslinie mit **Abstand** um das Motiv, ist sie um 2 × Abstand größer (Hinweis im Kasten); auch mit
  Abstand 0 folgt sie der Freistellmaske, die oft ein, zwei Bildpunkte neben der sichtbaren Kante liegt.
  Wie im Original zeigt eine
  **Lupe** neben dem Mauszeiger die Stelle vergrößert – scharf, nicht aus der verkleinerten Vorschau; am Handy
  erscheint sie beim Setzen und Ziehen eines Punkts über dem Finger. Punkte lassen sich verschieben,
  **Löschen** entfernt die Messung, **Fertig** oder Esc beendet. Während des Messens zeigt das Ergebnis die
  Flächen statt der Stichvorschau. Die Messung wird nicht gespeichert.
  Mit **Umrisslinie** liegt die rote Linie um den eingestellten **Abstand** außerhalb des Motivs: Ein Kreis
  auf der Linie ist um 2 × Abstand größer als derselbe Kreis am Motiv im Original (z. B. 23 mm Motiv,
  2 mm Abstand → 27 mm Linie). Das Ergebnis zeigt den Rand mit, deshalb wirkt das Motiv dort auch kleiner.
- Beim Sticken gilt die Breite für das **gestickte Motiv** ohne Rand und Hintergrund (siehe
  [Abschnitt 7](#7-sticken)).

### KI-Modelle, Schriften und Leistung

Stehen nicht in der Seitenleiste, sondern im Menü hinter dem **Zahnrad (⚙)** oben rechts: **KI-Modelle…**,
**Schriften…** und **Leistung…**, jeweils mit kurzem Stand (installierte Modelle und Schriften, GPU und Cache) – siehe
[Dialoge](#10-dialoge).

---

## 6. Lasern

### 6.1 Die Modi im Einzelnen

**Fläche** – Schwellwert und Vektorisierung zu gefüllten Pfaden. Für Logos, Schrift, Silhouetten, Stempel.
In LightBurn als **Füllung (Fill)** gravieren oder – mit Umrisslinie – ausschneiden.

**Linien** – KI-Strichzeichnung oder Kantenerkennung als Vektor. Für Porträts als Zeichnung, Ausmalbilder,
technische Motive. In LightBurn als **Füllung** (die Linien sind schmale Flächen).

**Foto** – Dithering für Fotogravur:

- **Verfahren:** Floyd-Steinberg, Atkinson, Jarvis-Judice-Ninke, Stucki, Ordered (Bayer 8×8), Nur Schwellwert.
- **Auflösung (DPI)** – passend zum Laser und Material wählen (Linienabstand = 25,4 / DPI mm).
- **Schwellwert.**
- Ergebnis ist ein Rasterbild (im SVG eingebettet); in LightBurn als **Bild** mit „Passthrough“ gravieren.

**Zeichnung** – zeichnet das Bild mit Linien in einem von 43 Stilen, zum Lasern oder zum Sticken:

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

So gehst du vor:

- **Stil** wählen; darunter stehen eine kurze Erklärung und die Regler dieses Stils, alle Maße in mm.
  **Regler zurücksetzen** holt die Vorgaben zurück. Jeder Stil merkt sich seine Werte.
- **Stile kombinieren:** *Übereinander* (bis zu drei), *Nach Helligkeit* (je ein Stil für dunkle, mittlere und
  helle Stellen) oder *Nach Farbkarte* (bis zu sechs Bereiche). Jeder Stil bekommt eine eigene Ebene.
- **Farbkarte laden…:** ein Bild in der Form des Originals, in dem jeder Bereich eine kräftige Farbe hat. Am
  einfachsten das Original in einem Malprogramm kopieren und die Bereiche übermalen. Bereich 1 ist die Farbe mit der
  größten Fläche. Die Farbkarte gilt nur für dieses Bild.
- **Striche folgen der Form (KI):** eine Tiefenkarte erkennt, wie Gesicht, Körper oder Gegenstand gewölbt ist, und die
  Striche richten sich danach. *Um die Form herum* wirkt wie ein alter Kupferstich und ist der beste Anfang, *an der Form
  entlang* ergibt Linien wie auf einer Landkarte. Das Feld erscheint nur bei Stilen mit Strichrichtung, zum Beispiel
  *Schraffur in Lagen*, *Kantenlinien*, *Kurze Striche* oder *Künstlerskizze*, und ersetzt dort den Winkel. Beim ersten
  Mal wird das Modell geladen (99 MB, auch fürs Relief).
- **KI-Umrisse:** ein KI-Modell zeichnet die Umrisse des Motivs, zu jedem Stil. *Kräftige Konturen* passt fast immer,
  *Tusche-Porträt* nur für Gesichter. Die Modelle sind dieselben wie im Modus **Linien**.
  - **Umrisse einbauen:** *als eigene Ebene* gibt dünne Linien in eigener Farbe, die in LightBurn oder im G-Code ihre eigene
    Leistung bekommen. *Im Stil der Zeichnung* zeichnet der Stil die Umrisse mit seinen eigenen Strichen oder Punkten.
  - **Menge der Umrisse:** mehr = auch schwache Linien. **Kürzester Umriss** lässt kleine Linien weg, zum Sticken besser
    4 mm und mehr.
- **Ebenen nach Helligkeit:** verteilt die Linien eines Stils auf bis zu sechs Ebenen, *Ton 1* ist die dunkelste.
  So bekommen dunkle Stellen in LightBurn oder im G-Code mehr Leistung als helle.
- **Strichbreite:** am besten die Breite des Laserpunkts. Sie bestimmt Vorschau und Rasterexporte, und die Stile
  rechnen damit aus, wie viel sie zeichnen müssen.
- **Weiß lassen** hält helle Stellen frei, **Kontrast automatisch strecken** nutzt den vollen Umfang.
  **Neu würfeln** ändert den **Zufallswert** und damit die Verteilung; gleicher Wert = gleiche Zeichnung.
- **Schrift** (Stile *Buchstabenzeilen* und *Buchstaben*): neben der mitgelieferten Schrift, die nur Großbuchstaben kennt,
  stehen 31 weitere zur Wahl, auch mit Kleinbuchstaben. Steht „Download“ dahinter, lädt Pic2Laser die Schrift bei der Auswahl
  einmalig. **Schriften ansehen…** zeigt Schriftproben. Breite Schriften werden kleiner gezeichnet, damit die Zeichen in ihr
  Feld passen; bei Bedarf *Zeichengröße* erhöhen.
- **SVG-Zeichnung** braucht eine SVG-Datei als Bild. Umrisse und Schraffur kommen direkt aus den Pfaden, je Farbe
  eine Ebene. Was eine andere Form verdeckt, wird weggelassen. Text vorher in Pfade umwandeln; eingebettete Bilder,
  Masken und Beschnittpfade werden nicht übernommen. Geht nicht zusammen mit *Verzerrung korrigieren*.
- **Grundwerte für:** *Laser (fein)* oder *Garn (Sticken)*. Garn ist dicker als ein Laserstrahl; mit *Garn* bekommen alle
  Stile weitere Abstände, ruhigere Wellen und längere Striche, und die Strichbreite steht auf 0,4 mm. Der Umschalter
  **Lasern | Sticken** über den Presets stellt das von selbst um. Laser und Garn merken sich ihre Regler getrennt.
  Was die Zeichnung beim Sticken liefert, steht in Abschnitt 7.2.
- PNG, JPG und BMP zeigen alle Ebenen schwarz. In LightBurn als **Linie (Line)** gravieren.

**Wellen (klassisch)** war früher der Modus *Wellen* und ist jetzt ein Stil der Zeichnung mit denselben Reglern. Eigene
Presets und die Historie öffnen sich dort mit demselben Ergebnis. Der Stil lässt sich nicht mit anderen kombinieren;
dafür gibt es *Wellenzeilen*. Dunkle Stellen ergeben dichte Wellen:

- **Richtung** waagrecht/senkrecht, **Linienabstand** (mm), **Wellenhöhe** (% des Abstands, 100 % =
  Nachbarwellen berühren sich), **Wellendichte dunkel** und **hell** (Wellen je mm; hell 0 = gerade Linie),
  **Strichbreite** (Vorschau und Rasterexporte), **Auflösung (DPI)**.
- **Kontrast automatisch strecken**, **Weiße Flächen auslassen**.

**Farben** – Farbreduktion, je Farbe eine Ebene:

- **Anzahl Farben** (2–16 oder **Auto**, höchstens 10), **Farbpalette** *Bildfarben*, *Graustufen* oder *Brother-Garne*,
  **Kanten glätten** (mm), **Kleinste Fläche** (mm²), **Überlappung** (mm), **Hintergrundfarbe weglassen**.
- **Graustufen** – das Bild wird vorab in Grau umgerechnet, die Stufen folgen der Helligkeit (Rot und Grün
  gleicher Helligkeit landen in derselben Stufe). Jede Stufe heißt nach ihrer Schwärze, z. B. *Grau 60 %*.
  Zum Lasern mit **An LightBurn** senden: Jede Stufe kommt als eigene Ebene an, dort die Leistung je Ebene
  passend zur Schwärze einstellen (z. B. 60 % der vollen Leistung). Beim Import des SVG von Hand ordnet
  LightBurn ähnliche Grautöne derselben Ebenenfarbe zu – dann fallen Stufen zusammen. Beim Wechsel zwischen
  Graustufen und Farben werden Farbänderungen (Ausblenden, Umfärben, Zusammenführen) zurückgesetzt. Mit **Pixel-Look** zusammen ergibt das
  eine Graustufen-Pixelgrafik aus Vektorflächen.
- **Pixel-Look** – rastert die Farbflächen auf gleich große quadratische Felder (Retro-Pixel-Optik).
  **Pixelgröße** = Kantenlänge eines Feldes in mm (0,5–20 mm), jedes Feld bekommt die Farbe, die darin
  überwiegt. **Fuge** aus: Felder einer Farbe verschmelzen zu einer Fläche mit geraden Kanten (zum Sticken
  empfohlen); mit Fuge wird jedes Feld ein eigenes Quadrat mit Abstand zum Nachbarn. **Überlappung** wirkt nur
  ohne Fuge. Die **Motivkontur** rastet mit auf die Felder ein und liegt obenauf.
  Tipp: wenige Farben und eine Pixelgröße, bei der das Motiv 20–60 Felder breit ist.
- **Vorlagen dazu:** zum Lasern in der Gruppe *Farben* *Graustufen-Gravur – Ebenen für LightBurn*,
  *Pixel-Logo / Icon (Retro)*, *Pixel-Porträt in Graustufen* und *Mosaik mit Fuge (Graustufen)*; zum Sticken
  die Gruppe *Pixel-Look* mit *Pixel-Logo / Icon* (Felder 2,5 mm) und *Pixel-Motiv (Tier, Figur, 6 Farben)*
  (Felder 3 mm). Beim Sticken keine kleineren Felder und keine Fuge – sonst Krümel und doppelt so viele Fadenschnitte.
- **Ebenenliste** (unten → oben = Reihenfolge): Häkchen = ausgeben, Farbfeld = Farbe ändern,
  ⇢ = mit einer anderen Farbe zusammenführen, ↺ = Änderungen dieser Farbe zurücknehmen.
  **Farbänderungen zurücksetzen** nimmt alle zurück.
- **Farbwähler:** Ein Klick auf ein Farbfeld öffnet Farbfläche, Farbtonleiste, R/G/B und Hex. Übernommen wird
  mit Enter oder einem Klick daneben, **Esc** verwirft.
- **Pipette** (im Farbwähler links): danach ins Original klicken – das Farbfeld bekommt die angeklickte Farbe
  (bei Garnpaletten das nächste Garn). Eine **Lupe** neben dem Mauszeiger zeigt die Pixel vergrößert.
  **Esc** oder ein Rechtsklick bricht ab und öffnet den Farbwähler wieder. Im Browser (Handy-Zugriff)
  erscheint stattdessen der Farbwähler des Browsers mit seiner eigenen Pipette.
- **Farbe im Original anklicken:** Ein Klick ins Original markiert die Zeile der Farbe, zu der die Stelle
  gehört; die Lupe nennt dazu den Farbnamen. Ist ein Freistellen mit Klickpunkten eingestellt, setzt ein
  Klick weiter Klickpunkte.
- LightBurn legt beim Import **je Farbe eine Ebene** an – ideal für mehrfarbige Gravur mit
  unterschiedlicher Leistung je Ebene oder für Farblaser/Druck.

**Relief** – KI-Tiefenkarte für 3D-Gravur in Holz (hell = erhaben, dunkel = tief):

- **Tiefenmodell** *Standard* (Small), *Fein* (Base, NC, 2–3× langsamer), *Sehr fein* (Large, NC, 7–9×
  langsamer, 2–3,6 GB RAM) – bei zu wenig Speicher automatisch das nächstkleinere.
- **Tiefen-Detail** Normal / Hoch / Sehr hoch, **Auflösung (DPI)**,
  **Weißen Hintergrund transparent (PNG/SVG)**.
- In LightBurn als **Graustufenbild** (3D-Slice bzw. Graustufen-Modus) gravieren.
- **3D-Ansicht:** Knopf im Abschnitt „Relief (3D)“ oder oben rechts im Ergebnis. Zeigt das Relief räumlich und
  folgt jeder Einstellung. Das gedrehte Foto lässt sich als neues Original weiterverwenden.
  - **Ziehen** dreht, **Mausrad** (am Handy zwei Finger) zoomt, Ziehen mit der rechten Maustaste oder Shift
    verschiebt. **Von vorn** oder Doppelklick setzt zurück, **Fertig** oder Esc beendet.
  - **Gravur** zeigt genau das Ergebnis als Holzplatte. Ebene Stellen, wo eigentlich eine Rundung sein sollte,
    heißen: zu viel Kontrast. Feine Stufen kommen von den 256 Graustufen der Datei.
  - **Foto** legt das Bild auf die Tiefenkarte. Kontrast und Gamma wirken hier nicht.
  - **Als Original übernehmen** (nur „Foto“) macht aus der gezeigten Ansicht das neue Original: gedreht, mit der eingestellten
    Tiefe und auf den sichtbaren Inhalt zugeschnitten. Danach geht es in jedem Modus weiter, auch beim Sticken. Entzerren,
    Restaurieren, KI-Vergrößerung und aufgehellte Bereiche stecken schon im neuen Bild und werden dafür ausgeschaltet. Die
    Breite in mm wird so angepasst, dass das Motiv gleich groß bleibt. **3D zurück** oben rechts im Original holt das vorige
    Bild wieder, bis ein anderes geöffnet wird.
    Im Modus Relief wird die Tiefe neu geschätzt: danach **Kontrast** prüfen, oft ist weniger nötig.
  - **Tiefe** ist die angenommene Gravurtiefe in mm, **Licht** die Richtung der Beleuchtung (nicht am Handy). Beides gilt
    nur für die Ansicht: Wie tief der Laser graviert, bestimmen Leistung, Tempo und Durchgänge.
  - **Hintergrund ergänzen (KI)** (nur „Foto“) füllt die Stellen hinter dem Motiv, die beim Drehen sichtbar werden. Beim ersten
    Mal wird LaMa geladen (208 MB), die Berechnung dauert je Bild etwa eine halbe Minute. Das Motiv wird automatisch
    erkannt; ist es falsch, unter **Freistellen** auswählen. Seiten und Rückseite des Motivs werden nicht ergänzt.

### 6.2 Exportformate beim Lasern

| Format | Inhalt |
|---|---|
| **SVG** | Vektor in mm, ohne weißes Hintergrund-Rechteck; Größe wird in LightBurn übernommen. Farben: Ebenen je Farbe. Umrisslinie rot. |
| **PNG** | Rasterbild mit DPI, optional transparent. |
| **JPG** | Rasterbild mit DPI, weißer Hintergrund. |
| **BMP** | 1 Bit (Schwarz-Weiß), 8 Bit Graustufen beim Relief, 24 Bit im Modus Farben. |
| **G-Code** | fertiges Programm für GRBL-Laser, siehe unten. |

Alle Dateien entstehen mit gleichem Namen im gewählten Ordner.

**G-Code (GRBL)** – für Laser ohne LightBurn, z. B. mit LaserGRBL oder Universal G-Code Sender. Geht in allen Modi.
Mit dem Häkchen erscheint unter den Exportformaten der Abschnitt **G-Code**:

- **Leistung** (%), **Tempo** (mm/min), **Durchgänge:** Grundwerte für alles außer der Umrisslinie.
- **Ebenenliste** (ab zwei Ebenen): eigene Werte je Ebene. Die Ebenen *Ton 1*, *Ton 2* … der Zeichnung sind von selbst abgestuft, die
  hellste bekommt die halbe Leistung. 0 Durchgänge lassen eine Ebene aus, ein leeres Feld stellt die Vorgabe wieder her.
  Im Modus *Farben* stehen weiße und fast weiße Flächen von selbst auf 0 Durchgänge, *Grau 60 %* bekommt 60 % der
  Leistung. Eigene Werte gelten für die Ebene mit diesem Namen – entsteht durch andere Farben oder Stile eine neue Ebene,
  beginnt sie mit den Grundwerten. **Nach Änderungen am Bild die Ebenenliste deshalb noch einmal prüfen.**
- **Schneiden:** Leistung, Tempo und Durchgänge der Umrisslinie. Sie wird zuletzt gefahren.
- **Lasermodus:** *M4* senkt die Leistung beim Bremsen in Ecken (empfohlen), *M3* hält sie gleich.
- **S bei 100 %:** muss zur GRBL-Einstellung `$30` passen (oft 1000, bei manchen Lasern 255). Der Lasermodus `$32=1` muss an sein.
- **Nullpunkt:** unten links, Mitte oder oben links.
- **Flächen:** zeilenweise füllen, nur die Kontur fahren oder beides, mit **Zeilenabstand**. Foto und Relief fahren jede
  Bildzeile, dort bestimmt die DPI-Zahl den Abstand; beim Relief folgt die Leistung der Helligkeit.
- **Überlauf:** der Kopf fährt an den Zeilenenden ohne Leistung weiter, damit die Ränder nicht dunkler werden.
- **Zeilen hin und zurück:** schneller; ausschalten, wenn die Zeilen versetzt brennen.
- **Eilgang:** nur für die Zeitschätzung.

Darunter stehen geschätzte Laserzeit und Fahrbereich. Die Schätzung rechnet ohne Beschleunigen und Bremsen, in
Wirklichkeit dauert es länger. Pic2Laser kennt weder Maschine noch Material: **Leistung und Tempo erst an einem
Reststück testen**, die Datei vor dem ersten Lauf in der Vorschau des Steuerprogramms ansehen.

### 6.3 Laser-Presets (Auswahl)

Gegliedert nach Eingangsbild: **Logos, Schrift & Grafik** · **Porträts & Personen** · **Tiere** ·
**Fotos & Landschaft** · **Material** (Holz, Schiefer/Glas/Alu, Leder, Acryl) · **Schneiden & Relief** ·
**Zeichnung** (Kritzelzeichnung, Kupferstich, Stich, der der Form folgt (KI), Spirale, eine einzige Linie, Stippling, Dreiecksnetz, Mosaik, drei Stile
nach Helligkeit, vier Helligkeitsebenen, Comic-Raster, SVG-Datei mit Schraffur) ·
**Farben**. Beispiele: Schilder/Piktogramme (Formen begradigen), pixelige Logos (Glatte Konturen),
Gummistempel (invertiert), Fahrzeuge mit Schriftzug, Gebäude mit geraden Linien, Ausmalbilder, Porträt als
Tuschezeichnung oder Bleistiftskizze, freigestelltes Relief als transparentes PNG, Himmel entfernen als
Fotogravur oder Strichzeichnung.

**Vorlagen mit Filtern** helfen bei schwierigen Bildern und für besondere Effekte. Ihre Filter stehen danach unter
*Vorbereitung → Filter* und lassen sich dort anpassen:

| Dein Bild oder Ziel | Vorlage | Gruppe |
|---|---|---|
| Gelbes, oranges oder rotes Logo verschwindet | Helles farbiges Logo | Logos, Schrift & Grafik |
| Kreidetafel, Blaupause, weiße Schrift auf Dunkel | Kreidetafel / helle Schrift auf Dunkel | Logos, Schrift & Grafik |
| Zeichnung auf dem Tisch fotografiert, mit Schatten | Skizze / Notiz abfotografiert | Logos, Schrift & Grafik |
| Gesicht wird fleckig oder zu dunkel | Porträt – helle, glatte Haut | Porträts & Personen |
| Kräftiger Druck in Schwarz und Weiß | Porträt – Linolschnitt, Haustier – Linolschnitt | Porträts & Personen, Tiere |
| Dunst, Nebel, blasses Foto | Flaues / nebliges Foto – plastisch | Fotos & Landschaft |
| Abends oder innen mit dem Handy aufgenommen | Verrauschtes / dunkles Handyfoto | Fotos & Landschaft |
| Vergilbter Abzug, Postkarte, Urkunde | Vergilbtes Foto / altes Dokument | Fotos & Landschaft |
| Blauer Himmel mit Wolken soll wirken | Landschaft – dramatischer Himmel | Fotos & Landschaft |
| Helle Umrisse auf dunklem Material | Schiefer / Glas – leuchtende Konturen | Material |
| Schichtmodell, Höhenkarte | Relief in Höhenstufen | Schneiden & Relief |
| Rasterpunkte wie im Comic-Heft | Zeichnung – Comic-Raster | Zeichnung |
| Leuchtende Farbflächen | Pop-Art – kräftige Farben (auch unter *Sticken*) | Farben |

Eine Vorlage ersetzt die ganze Filterliste. Eigene Filter deshalb erst **nach** der Vorlage hinzufügen.

---

## 7. Sticken

### 7.1 So entsteht eine Stickdatei

1. Oben im Preset-Bereich auf **Sticken** umschalten.
2. Eine Vorlage wählen – nach **Stoff** (T-Shirt, Polo, Fleece, Handtuch, Jeans/Tasche, Leder-Patch),
   nach **Stil** (Linien/Tusche/Skizze, Fläche & Wellen, Zeichnung) oder nach **Farbanzahl** (4–16 Farben). Die
   Vorlagen setzen Modus, Breite, PES und – bei den Stoff-Vorlagen – den Stoff.
3. Oder selbst: Modus **Fläche, Linien, Zeichnung** oder **Farben** wählen und unter **Exportformate**
   das Format der Maschine ankreuzen: **PES** (Brother, Babylock, Bernette), **DST** (fast jede Maschine),
   **EXP** (Melco), **JEF** (Janome, Elna) oder **VP3** (Husqvarna Viking, Pfaff).
4. Im Abschnitt **Stickdatei** den **Stoff** wählen und die Werte prüfen, bei Bedarf **Je Farbe einstellen…**.
5. Mit **Stiche in der Vorschau zeigen** kontrollieren, dann **Exportieren** oder herausziehen.

### 7.2 Was die Modi beim Sticken liefern

| Modus | Stickerei |
|---|---|
| **Fläche** | jede Fläche als Füllstich (Tatami) mit Unterlage; schmale Teile wie Schrift als Satinsäule; haarfeine Teile als Kontur im Steppstich |
| **Linien** | Linien als Satinsäule (sehr feine als Kontur, breite Flächen als Füllstich) – mit „Ruhige Linien“ und „Linien verstärken“ entstehen gleichmäßige ca. 1 mm breite Linien mit wenigen Sprüngen |
| **Zeichnung** | jede Linie als Steppstich oder Dreifachstich, je Ebene eine Garnfarbe; bei *Wellen (klassisch)* höchstens etwa 1 Welle/mm, sonst wird sie zum Zickzack |
| **Farben** | je Farbe ein Garn in der Reihenfolge der Ebenenliste (unten zuerst) |

**Zeichnung sticken:** *Grundwerte für* auf *Garn (Sticken)* stellen (geschieht mit **Sticken** über den Presets von selbst).

- **Gut geeignet** sind durchgehende Linien: *Eine Linie*, *Schlaufenlinie*, *Wellenzeilen*, *Schlaufen-* und
  *Zickzackzeilen* laufen fast ohne Absetzen durch, die drei Spiralen mit wenigen Schnitten. Auch freie Striche und
  *Schraffur in Lagen* gehen gut, mit etwa 50–150 Fadenschnitten bei 100 mm Breite.
- **Ungeeignet** sind Raster, Kacheln und die meisten Punkt-Stile (*Stippling*, *Formen*, *Buchstaben* …): die Maschine setzt
  hunderte Male ab, vernäht und schneidet. Sie bleiben wählbar, unter dem Stil erscheint ein Hinweis.
- **Garnfarben:** eine einzelne Ebene schwarz, *Ebenen nach Helligkeit* und kombinierte Stile Schwarz bis Hellgrau, mit
  Farbkarte deren Farben, bei der *SVG-Zeichnung* die Farben der Datei. Jede Ebene kostet einen Garnwechsel.
- **Lücken übersticken bis** (unter **Je Farbe einstellen…**): liegt die nächste Linie so nah, sticht die Maschine hinüber,
  statt abzusetzen. Stören Verbindungsstiche an hellen Stellen, den Wert verringern.
- Linien zu dünn? **Dreifachstich** wählen. Vor dem guten Stück immer ein Probestück sticken.

### 7.3 Farben für die Stickerei vorbereiten

- **Farbpalette „Brother-Garne“:** jede Farbe rastet auf das nächste der 61 PES-Standardgarne ein; gleiche
  Garne werden zusammengeführt. Dann stimmt die Farbe in der PES-Datei genau.
- **Kleinste Fläche** 1–4 mm² – kleinere Inseln werden nicht als eigene Farbe gestickt.
- **Überlappung** 0,2–0,4 mm – untere Farben reichen unter die oberen, gegen Lücken durch Stoffverzug.
- **Hintergrundfarbe weglassen** – der Stoff bleibt sichtbar, Weiß im Motiv bleibt erhalten.
- In der **Ebenenliste** Farben abwählen, umfärben oder zusammenführen; die Reihenfolge der Liste ist die
  Stickreihenfolge.

### 7.4 Abschnitt „Stickdatei“

Erscheint, sobald PES, DST, EXP, JEF oder VP3 gewählt ist.

- **Stoff:** Webware (Baumwolle, Twill, Jeans) · Strick/Jersey (T-Shirt) · Piqué (Polo) · Fleece/Sweat ·
  Frottee/Handtuch · Leder/Kunstleder. Bestimmt die Grundwerte der Automatik:

  | Stoff | Reihenabstand | Stichlänge | Zugausgleich | Unterlage |
  |---|---|---|---|---|
  | Webware | 0,22 mm | 4,0 mm | 0,20 mm | normal |
  | Strick/Jersey, Piqué | 0,25 mm | 4,0 mm | 0,35 mm | kräftig |
  | Fleece/Sweat | 0,26 mm | 4,0 mm | 0,40 mm | kräftig |
  | Frottee/Handtuch | 0,20 mm | 4,0 mm | 0,40 mm | kräftig (Topping empfohlen) |
  | Leder/Kunstleder | 0,33 mm | 4,5 mm | 0,10 mm | leicht (spitze Nadel) |

- **Faden schneiden ab** (mm): längere Sprünge werden vernäht und abgeschnitten, kürzere als Sprungstich.
- **Aufnäher-Rand (Satin)** mit Garnfarbe: Satinrand um das ganze Motiv als letzte Farbe (siehe
  [7.6](#76-konturen-nachsticken-satin-konturfüllung-gespiegelte-füllung-aufnäher-rand)).
- **Je Farbe einstellen…** öffnet den [Dialog „Stickparameter je Farbe“](#stickparameter-je-farbe); daneben
  steht, wie viele Farben von Hand eingestellt sind.
- **Stiche in der Vorschau zeigen:** das Ergebnisfeld zeigt die geplanten Stiche in Fadenfarbe. Die
  Vorschau bleibt auch beim Hineinzoomen scharf, einzelne Stiche sind dann gut zu erkennen.
- **Info:** Stichzahl, Farben, Fadenschnitte, Größe und passender Rahmen (100 × 100 oder 130 × 180 mm).

Diese Einstellungen ändern nur die Stickdatei (keine Neuberechnung des Bildes) und bleiben beim Wechsel
der Vorlage erhalten.

### 7.5 Was die Automatik macht

- **Stichwinkel** aus 30/45/60/120/135/150° – mit den wenigsten Sprüngen, möglichst quer zur Fläche darunter.
- **Unterlage** quer zum Deckstich; bei schmalen Flächen weniger (unter 1,5 mm keine).
- **Schmale Stellen** unter 0,35 mm werden als Kontur im Steppstich gestickt.
- **Satinsäule:** Schmale, längliche Teile wie Schrift, Linien und Bänder (bis 6 mm breit, auf dehnbaren und
  flauschigen Stoffen und Leder bis 5 mm) werden als Satinsäule gestickt: Die Stiche gehen quer von Rand zu
  Rand und folgen der Mittellinie, auch durch Kurven, Verzweigungen (T, Y) und Ringe (O). Gemessen wird die
  Breite der Striche, Verdickungen an Kreuzungen zählen nicht. Nur gleichmäßig breite Formen werden Satin –
  Haare, Körper oder Flecken in Fotos bleiben Füllstich, ebenso breite Flächen. Kreuzungen, Ecken und runde
  Knicke, die keine Säule dicht genug deckt, werden darunter mit Füllstich gedeckt.
- **Fortschritt:** Dauert die Planung länger als etwa eine Sekunde, zeigt der Balken oben „Stiche planen“ mit
  der gerade geplanten Farbe und der Restzeit; **Abbrechen** (Esc) bricht sie ab.
- **Wege** innerhalb einer Fläche werden unter dem späteren Deckstich mitgestickt; getrennte Flächen werden
  per Sprung erreicht, ab „Faden schneiden ab“ mit Vernähen und Fadenschnitt.
- Je Fläche erst Unterlage, dann Deckstich; Motiv in der Datei zentriert.

### 7.6 Konturen nachsticken: Satin, Konturfüllung, gespiegelte Füllung, Aufnäher-Rand

Im Dialog **Je Farbe einstellen…** lässt sich jede Farbe so sticken, dass die Stiche der Kontur folgen:

- **Schmale Teile als Satinsäule bis** (Regler, 0 = aus): Grenze für die automatische Satinsäule (siehe 7.5).
- **Satinkante** (Regler, 0,5–8 mm): Ein Satinstich läuft am Rand entlang, außen und um Löcher. Die Stiche
  stehen überall **quer zur Kontur** und drehen in Kurven mit. Die Kante deckt die Reihenenden des
  Füllstichs ab und gibt einen sauberen, leicht erhabenen Rand, wie bei Aufnähern und Logos. Die Fläche
  darunter wird um die Kantenbreite kleiner. An schmalen Stellen reicht die Kante von beiden Seiten bis zur
  Mitte. Üblich sind 1,5–3 mm.
- **Konturfüllung** (Stichart): Die Stichreihen laufen **parallel zum Rand**, wie Höhenlinien von außen nach
  innen, statt in einem festen Winkel. Das wirkt bei runden und organischen Formen weicher und betont die
  Form. Mit Satinkante kombinierbar.
  Unter **Richtung** wahlweise **aus der Mitte nach außen**: Die Füllung beginnt innen und endet mit der
  Reihe am Rand, der Stoff wird zum Rand hin glatt gezogen.
- **Füllstich gespiegelt (z. B. Wappen)** (Stichart): Links der senkrechten Mittelachse des ganzen Motivs
  laufen die Reihen im eingestellten Stichwinkel, rechts spiegelbildlich (z. B. 45° / 135°). Jede Hälfte
  beginnt an der Mittelachse. Mit Satinkante kombinierbar.
- **Satinstich** für **Umrisslinie** und **Motivkontur**: statt eines dünnen Steppstichs eine Satinlinie mit
  einstellbarer **Breite**, quer zur Linie gestickt.
- Für jeden Satin (Säule, Kante, Linie, Rand) einstellbar:
  - **Satindichte**: Abstand der Stiche auf einer Seite, üblich 0,35–0,45 mm.
  - **Satin-Unterlage**: automatisch nach Breite (unter 1 mm keine, bis 3 mm Mittellauf, bis 4,5 mm
    Kantenlauf, darüber Kantenlauf + Zickzack), oder fest Mittellauf, Kantenlauf, Zickzack, beides oder keine.
  - Stiche über **7 mm** werden versetzt geteilt, damit nichts hängen bleibt.
  - In engen Innenbögen wird jeder zweite Stich gekürzt.

**Aufnäher-Rand:** Im Abschnitt **Stickdatei** über **Aufnäher-Rand (Satin)** mit Garnfarbe einschalten. Dann
läuft als letzte Farbe ein Satinstich um das ganze Motiv. Das ist der typische Rand für Wappen und Patches,
danach wird knapp außen an der Kante ausgeschnitten. Im Dialog stehen **Breite** (Vorgabe 3 mm),
**Abstand zum Motiv**, **Lücken schließen bis**, Zugausgleich, Dichte und Unterlage. Mit „Lücken schließen“
läuft der Rand als eine ruhige Linie um getrennte Teile, z. B. Wappen und Schriftzug darunter.

Die Automatik nimmt für Flächen Füllstich ohne Kante und für schmale Teile die Satinsäule. Satin, Satinkante
und Konturfüllung brauchen mehr Rechenzeit (etwa 0,1–0,5 s je Farbe).

### 7.7 Größe beim Sticken

Die **Breite (mm)** gilt für das **gestickte Motiv** ohne Rand und Hintergrund – die Stiche werden genau auf
diese Breite gebracht (der Zugausgleich kann bis ca. 0,6 mm dazugeben). Die Höhe ergibt sich aus dem Motiv
und steht unter „Stickdatei“. SVG und Rasterbilder behalten die Bildbreite. Übliche Maße: Brustlogo
75–100 mm, Mütze ca. 55 mm, Sweatshirt-Front bis etwa 240 mm. Höchstens 400 mm.
Mit **Maßstab** (unter „Ausgabegröße“) skalierst du stattdessen nach einer Strecke oder einem Kreisdurchmesser
im Bild – mit Stickformat gilt das Maß gestickt. **Maß prüfen** im Ergebnis misst die gestickten Maße nach.

### 7.8 Stickformate

| Format | Für | Farben |
|---|---|---|
| **PES** | Brother, Babylock, Bernette; PE-Design | nächstliegendes Brother-Garn je Farbe |
| **DST** | Tajima und fast jede Stickmaschine | keine – Garne an der Maschine in derselben Reihenfolge zuordnen |
| **EXP + INF** | Melco DesignShop (ab V12 mit Farben aus der INF) und Melco-Maschinen | Farben in der INF-Datei (beide im selben Ordner lassen) |
| **SVG** (Modus Farben) | Ink/Stitch, Hatch, Wilcom, Embrilliance StitchArtist | Ebenen je Farbe in Stickreihenfolge – Sticharten dort zuweisen |

**Hinweise:** Melco-Maschinen: für Fadenschnitte in DST „Jump Count For Trim“ auf 3 lassen. Schmale Linien
und Schrift werden automatisch als Satinsäule gestickt. Sehr feine Striche unter ca. 0,5 mm werden zum
Steppstich, der Satin wäre dort schmaler als der Faden. Statt einer Datei erscheint ein Hinweis bei Foto/Relief, leerem Ergebnis oder Motiven über 400 mm.

### 7.9 Stick-Presets

- **Nach Stoff:** T-Shirt/Jersey (90 mm), Polo/Piqué (80 mm), Fleece/Sweatshirt (100 mm),
  Handtuch/Frottee (100 mm), Jeans/Canvas/Tasche (100 mm), Leder-Patch (70 mm), Schriftzug/Silhouette einfarbig.
- **Linien, Tusche & Skizze:** Linienzeichnung mit freigestelltem Motiv oder Porträt, Gebäude/Fahrzeug
  (120 mm), Tusche-Porträt, Tusche-/Comiczeichnung als Scan, Bleistiftskizze für Porträt und Tier.
- **Fläche & Wellen:** gefüllte Silhouette, Stencil-Porträt (80 mm, passt hochkant in 130 × 180),
  Schriftzug/Monogramm (55 mm), Wellen für Porträt, Haustier, Landschaft und Logo.
- **Zeichnung:** Porträt als eine Linie (120 mm), Haustier als Kritzelzeichnung (110 mm), Motiv als Spirale (120 mm) und
  als Schlaufenlinie (110 mm).
- **Farben:** 4 (Logo/Wappen), 6 (Comic/Clipart), 6 kräftige (Pop-Art), 8 (Illustration), 10 (Foto vereinfacht), 12
  (Foto/Landschaft), 16 (Porträt/Foto) auf Brother-Garne; dazu „Farbiges Logo“ und „Comic / Illustration –
  8 Farben“ als SVG-Ebenen für Stickprogramme.

---

## 8. Ergebnis weitergeben

- **Exportieren** (Strg/Cmd+E): Speichern-Dialog im zuletzt benutzten Ordner; er nennt alle
  Formate, die entstehen (z. B. „SVG + PES + EXP + INF“). Geschrieben wird **alles oder nichts** – schlägt
  eine Datei fehl, bleiben vorhandene Dateien unverändert. Jeder Export landet in der Historie.
- **Herausziehen:** mit gedrückter Strg-Taste (Mac: Cmd) das Ergebnisbild in LightBurn, den Explorer/Finder oder ein Stickprogramm
  ziehen – es kommen alle gewählten Formate mit (auch die Stickdateien).
- **An LightBurn** (Strg/Cmd+L): fügt das Ergebnis in der Mitte der Arbeitsfläche des offenen
  LightBurn-Projekts ein (ohne Stickformate und G-Code). LightBurn muss laufen; Meldungen, wenn es nicht erreichbar
  ist oder gerade ein Dialog offen ist.
- **Optimiertes Original herausziehen:** mit gedrückter Strg-Taste (Mac: Cmd) das Bild im Originalfeld
  ziehen – als PNG so, wie es in die Umwandlung geht (restauriert, vergrößert, freigestellt).
- **In Historie speichern** (Strg/Cmd+S): nur sichern, ohne Datei zu schreiben.

---

## 9. Historie und Vereinigen

- Jeder Eintrag enthält Original, Einstellungen, SVG, PNG und Vorschaubild.
- **Klick** öffnet den Eintrag mit allen Einstellungen; das gespeicherte Ergebnis erscheint sofort.
- **Suchen…** filtert die Liste. Daneben wird sortiert: **Neueste zuerst**, **Älteste zuerst**, **Name A–Z**
  oder **Name Z–A** (Datum = zuletzt gespeichert; die Wahl wird gemerkt).
- Je Eintrag: **umbenennen** (✎ oder Doppelklick auf den Namen, Enter übernimmt, Esc bricht ab), SVG
  erneut speichern, Speicherordner öffnen, duplizieren, löschen. Der neue Name bleibt auch beim erneuten
  Speichern erhalten. Ist der Eintrag geöffnet, heißen exportierte, herausgezogene und an LightBurn
  gesendete Dateien (auch Stickdateien) so wie der Eintrag. **Leeren** löscht die ganze Historie.
- **Vereinigen (⊕):** legt einen Eintrag über das aktuelle Ergebnis, z. B. „Linien“ über „Foto“ desselben
  Bildes. Oben in der Seitenleiste erscheint **Vereinigt mit**:
  - **Oben liegt:** Historie-Eintrag oder aktuelles Ergebnis.
  - **Überblenden:** Deckkraft der oberen Ebene (Doppelklick = 100 %).
  - **Aufheben** löst die Vereinigung.
  - Im **SVG** ist jedes Bild eine eigene Ebene, mit „Farben“ jede Farbe – auch wenn zwei Farb-Ergebnisse
    vereinigt werden. Angezeigt und exportiert wird in den Originalfarben.
  - **An LightBurn senden** färbt jede Ebene in eine eigene LightBurn-Ebenenfarbe um (z. B. die zweite
    Schwarz-Weiß-Ebene blau), damit Leistung und Geschwindigkeit je Bild bzw. Farbe einstellbar sind.
    Überlappende Stellen werden zweimal graviert.
  - In der **Stickdatei** bekommt jede Ebene einen eigenen Farbblock, Schwarz-Weiß-Ebenen mit schwarzem
    Faden. Foto-Ebenen lassen sich nicht sticken und fehlen dort.
  - Beim Überblenden unter 100 % wird eine obere Schwarz-Weiß-Ebene heller gerastert; Farbebenen bleiben voll.
  - PNG/JPG/BMP enthalten das zusammengerechnete Bild bzw. die Ebenen übereinander.

---

## 10. Dialoge

### Kamera

Öffnen über **Kamera…** oder Strg/Cmd+K.

- Live-Vorschau der Webcam; bei mehreren Kameras **Kamera auswählen** (die Wahl wird gemerkt).
- **Aufnehmen** (oder Leertaste) übernimmt das Bild in voller Auflösung verlustfrei als Original.
- Meldungen, wenn keine Kamera gefunden wurde, sie von einem anderen Programm belegt ist oder der Zugriff
  verweigert wurde (dann in den Datenschutz-Einstellungen des Systems für Pic2Laser erlauben).

### KI-Modelle

Öffnen über **⚙ → KI-Modelle…** oben rechts.

- Alle Modelle nach Gruppen (Freistellen, Linien, Restaurieren, Relief …) mit Größe, Lizenz und
  Speicherbedarf. ✓ = installiert.
- **Laden** bzw. **Entfernen** je Modell; Downloads laufen mit Fortschritt und lassen sich abbrechen.
- Modelle mit **NC** (orange) sind nur für nicht-kommerzielle Zwecke erlaubt.
- Unten: Arbeitsspeicher und Leistungsstufe dieses Rechners. Ein Warnhinweis erscheint, wenn ein Modell
  mehr Speicher braucht als frei ist.

### Schriften

Öffnen über **⚙ → Schriften…** oben rechts oder mit **Schriften ansehen…** neben einer Schriftauswahl.

- 31 Strichschriften in den Gruppen Schlicht, Handschrift, Schreibschrift, Serifen, Fraktur & Zier, jede mit Schriftprobe,
  Lizenz und Größe (30–120 KB). Die Buchstaben bestehen aus Linien statt Umrissen, der Laser fährt sie direkt nach.
- **Laden** bzw. **Entfernen** je Schrift. Geladene Schriften funktionieren danach ohne Internet.
- Verwendet werden sie in den Zeichenstilen *Buchstabenzeilen* und *Buchstaben* und in den Testvorlagen. Fehlt dort eine
  gewählte Schrift (z. B. aus einem Preset), lädt Pic2Laser sie von selbst. Klappt das nicht, zeichnet die Zeichnung mit der
  mitgelieferten; Testvorlagen lassen sich erst speichern, wenn die Schrift geladen oder eine andere gewählt ist.
- Alle Schriften sind auch für gewerbliche Gravuren frei.

### Leistung

Öffnen über **⚙ → Leistung…** oben rechts.

- **Grafikkarte (GPU) für KI nutzen** – Windows DirectML, Mac CoreML, Linux WebGPU (experimentell,
  standardmäßig aus). Darunter, welche Modelle auf der GPU liefen; Modelle, die auf der GPU scheitern,
  rechnen automatisch auf der CPU.
- **KI-Ergebnisse auf der Festplatte zwischenspeichern** (max. 2 GB) – geöffnete Bilder und
  Historie-Einträge müssen nicht neu berechnet werden; **Cache leeren** löscht ihn.

### Testvorlagen

Öffnen über **⚙ → Testvorlagen…** oben rechts. Braucht kein geladenes Bild.

- **Ausrichtung** – Marken an Ecken, Seitenmitten und Mitte, mit Beschriftung und Maßen. Zeigt, ob das Werkstück
  richtig liegt und die Maße stimmen. Einstellbar: Größe, Schrifthöhe, Länge der Marken, Rahmen.
- **Linienabstand** – Felder mit wachsendem Abstand der Linien und dem Wert darunter. Das hellste Feld, das auf deinem
  Material noch gleichmäßig aussieht, liefert den passenden Linienabstand (DPI = 25,4 / Abstand in mm).
- **Schrift** für Beschriftung und Zahlen; weitere lädt Pic2Laser bei der Auswahl (siehe [Schriften](#schriften)).
- **Leistung** und **Tempo** gelten nur für den G-Code; Lasermodus, S-Wert und Nullpunkt kommen aus dem Abschnitt G-Code.
- **SVG speichern**, **G-Code speichern** oder **An LightBurn**. Die Werte bleiben gespeichert.

### Handy-Zugriff

Öffnen über **⚙ → Handy-Zugriff…** oben rechts. Siehe [Am Handy benutzen](#13-am-handy-benutzen).

- **Im Heimnetz freigeben** – schaltet den Zugriff ein. Die Einstellung bleibt nach einem Neustart erhalten.
- **QR-Code** – mit der Kamera des Handys scannen. Hat der PC mehrere Netzwerke, die Adresse des WLANs wählen.
- **Adresse** und **Zugangscode** – zum Abtippen oder Kopieren (**Kopieren**), falls der QR-Code nicht geht.
- **Verbunden: …** – welches Gerät gerade verbunden ist.
- **Neuer Zugangscode** – alte QR-Codes werden ungültig, verbundene Geräte müssen neu scannen.

### Stickparameter je Farbe

Öffnen über **Stickdatei → Je Farbe einstellen…**.

- **Links:** Stoff, Faden schneiden ab und die **Farben in Stickreihenfolge** – Häkchen = sticken,
  Kurzfassung und Stichzahl je Farbe, Markierung „von Hand“.
- **Mitte:** **Stichvorschau** – Mausrad = Zoom, Ziehen = Verschieben, Doppelklick oder **Einpassen** =
  ganzes Motiv; **Andere Farben abblenden** hebt die gewählte Farbe hervor. **Auf gewählte Farbe zoomen**
  zoomt beim Anklicken einer Farbe sanft auf deren Stiche (die Einstellung wird gemerkt) – praktisch bei
  kleinen Flächen wie Augen oder Schrift. Darunter Stichzahl und weitere Kennzahlen.
- **Rechts – gewählte Farbe:** Begründung der Automatik und alle Werte:
  - **Stichart:** Füllstich, **Füllstich gespiegelt**, **Konturfüllung** (mit **Richtung**), Kontur als
    Steppstich, Kontur als Dreifachstich oder nicht sticken; bei Umrisslinie und Motivkontur Steppstich,
    Dreifachstich oder **Satinstich** mit **Breite**; beim Aufnäher-Rand zusätzlich Abstand und Lücken schließen
    (Zeichnung: Steppstich/Dreifachstich mit **Längster/Kürzester Stich**, **Genauigkeit** und **Lücken übersticken bis**),
  - **Stichwinkel** (nicht bei Konturfüllung), **Reihenabstand** (auch als Linien/mm), **Stichlänge,
    Zugausgleich, Unterlage, Schmale Stellen als Kontur, Satinkante, Schmale Teile als Satinsäule,
    Satindichte, Satin-Unterlage.**
  - **Automatik für diese Farbe** nimmt die Handänderungen zurück, **Auf alle Farben übertragen**
    kopiert sie. Doppelklick auf einen Regler = Automatikwert.
- **Unten:** **Alle Farben auf Automatik** und **Fertig**.
- Handänderungen gelten nur für dieses Bild und bleiben beim Umfärben erhalten.

### Update

Erscheint über **Update x.y.z** in der Kopfzeile oder nach Klick auf die Versionsnummer.

- Zeigt die Release-Notizen der neuen Version.
- **Aktualisieren** lädt die passende Datei (geprüft, abbrechbar); danach **Jetzt neu starten** oder
  beim nächsten Beenden installieren lassen. **Später** schließt den Dialog.
- **Download-Seite öffnen**, falls die automatische Installation nicht möglich ist.

### Speichern (Export)

Der Datei-Dialog des Systems. Eine bekannte Endung im Namen wird ersetzt, Punkte im Namen bleiben.

### Handbuch

Öffnen über **?** oben rechts, öffnen und schließen mit **F1**. Links das Inhaltsverzeichnis (der aktuelle Abschnitt ist hervorgehoben,
Klick springt dorthin), rechts der Text. **Im Handbuch suchen** markiert alle Treffer; Enter springt zum
nächsten, Umschalt+Enter zum vorigen, Strg/Cmd+F setzt den Cursor ins Suchfeld. **Tour starten** schließt das
Handbuch und startet die Einführungstour.

### Einführungstour

Läuft beim ersten Start; „Tour starten“ im Handbuch startet sie neu. Am Handy gibt es eine eigene, kürzere
Tour (11 Schritte) mit den Fingergesten, der Leiste unten und dem Export als Download. 18 Schritte, das jeweilige Bedienelement wird
hervorgehoben. **Weiter/Zurück** oder Pfeiltasten, **Tour beenden**, × oder Esc bricht ab. Am Ende lädt
**Beispielbild laden** eine Beispiel-Plakette zum Ausprobieren.

---

## 11. Tastenkürzel und Maus

**Strg** gilt für Windows und Linux, **Cmd** (⌘) für macOS. Die Kürzel wirken im Hauptfenster; ist ein Dialog
offen, gelten dessen eigene Tasten (siehe unten).

### Datei und Weitergabe

| Kürzel | Funktion | Hinweis |
|---|---|---|
| **Strg/Cmd+O** | Bild öffnen | öffnet den Datei-Dialog, wie „Bild öffnen…“ |
| **Strg/Cmd+V** | Bild einfügen | übernimmt ein Bild aus der Zwischenablage (z. B. Bildschirmausschnitt, kopiertes Bild aus dem Browser) |
| **Strg/Cmd+K** | Kamera | öffnet den Kamera-Dialog |
| **Strg/Cmd+E** | Exportieren | speichert alle gewählten Formate; nur, wenn ein Ergebnis vorliegt |
| **Strg/Cmd+S** | In Historie speichern | sichert Ergebnis und Einstellungen in der Historie, ohne eine Datei zu schreiben; nur mit Ergebnis |
| **Strg/Cmd+L** | An LightBurn senden | fügt das Ergebnis ins offene LightBurn-Projekt ein; nur mit Ergebnis |

### Berechnung, Hilfe und Fenster

| Kürzel | Funktion | Hinweis |
|---|---|---|
| **Esc** | Abbrechen | stoppt laufende Berechnungen, KI und Downloads – das letzte Ergebnis bleibt. Ist ein Dialog offen, schließt Esc nur den Dialog; die Berechnung läuft weiter. |
| **F1** | Handbuch | öffnet und schließt dieses Handbuch (nicht, während die Tour oder ein anderer Dialog offen ist) |
| **Cmd+Q**, **Cmd+M**, **Ctrl+Cmd+F** | Beenden, Minimieren, Vollbild | nur macOS (Standardmenü); unter Windows und Linux gelten die Fenstertasten des Systems, z. B. Alt+F4 |

### Vorschau: Zoomen und Verschieben

| Eingabe | Funktion | Hinweis |
|---|---|---|
| **Mausrad** | Zoom | stufenlos 50–1600 %, auf die Mausposition; Original und Ergebnis zoomen gemeinsam |
| **Strg + Mausrad** | Zoom | auch für Mäuse mit fein rastendem Rad |
| **Pinch** (zwei Finger spreizen) | Zoom | Trackpad |
| **Zwei Finger wischen** | Verschieben | Trackpad |
| **Linke Maustaste ziehen** | Verschieben | im Original und im Ergebnis; erst ab einigen Pixeln Bewegung – ein einfacher Klick ins Original setzt weiterhin Klickpunkte |
| **Mittlere Maustaste ziehen** | Verschieben | im Original und im Ergebnis |
| Knöpfe **−**, **+**, **Einpassen** | Zoomstufen | nächste Stufe bzw. zurück auf 100 % |

### Vorschau: Klicken und Herausziehen

| Eingabe | Funktion | Hinweis |
|---|---|---|
| **Klick ins Original** | Klickpunkt setzen | Freistellen „Nach Farbe“ und „Himmel entfernen“: weitere Fläche entfernen; „Objekt anklicken“: Motiv markieren (+) |
| **Rechtsklick** oder **Alt+Klick** ins Original | Bereich ausschließen (−) | nur bei „Objekt anklicken“ (MobileSAM, SAM 2.1) |
| **Klick auf einen Klickpunkt** | Punkt entfernen | der Mauszeiger wird über einem Punkt zur Hand |
| **Klick ins Original** (Modus Farben) | Farbe in der Ebenenliste zeigen | nur ohne Klickpunkte fürs Freistellen; mit Lupe |
| **Malen, dann Ziehen im Original** | Bereiche aufhellen/abdunkeln | linke Maustaste oder ein Finger; Strg/Cmd+Z nimmt den letzten Strich zurück, Esc beendet |
| **Maßstab, dann Ziehen im Original** | Strecke mit bekanntem Maß setzen | linke Maustaste oder ein Finger; an einem Ende ziehen verschiebt es, Shift rastet auf 45° ein, Enter im Feld „Soll“ skaliert, Esc beendet |
| **Maßstab „Kreis“, dann drei Klicks im Original** | Kreis über drei Randpunkte setzen | Punkte verschiebbar; Esc verwirft einen angefangenen Kreis, sonst beendet Esc |
| **Maß prüfen, dann Ziehen bzw. drei Klicks im Ergebnis** | Strecke oder Kreisdurchmesser in der Ausgabe nachmessen | ändert nichts; Esc beendet |
| **Alt** beim Setzen oder Ziehen eines Messpunkts | ohne Einrasten an Kanten setzen | Maßstab und Maß prüfen |
| **3D-Ansicht, dann Ziehen im Ergebnis** | Relief drehen | nur Modus Relief; Mausrad bzw. zwei Finger zoomen, rechte Maustaste oder Shift verschiebt, Pfeiltasten und +/− gehen auch, Doppelklick = von vorn, Esc beendet |
| **Radieren, dann Ziehen im Ergebnis** | Reste im Ergebnis wegradieren | linke Maustaste oder ein Finger; Strg/Cmd+Z nimmt den letzten Strich zurück, Esc beendet |
| **Pipette im Farbwähler, dann Klick ins Original** | Farbe aus dem Bild übernehmen | Farbfelder der Ebenenliste, Aufnäher-Rand und Filter „Farbe ersetzen“; Esc oder Rechtsklick bricht ab |
| **Strg/Cmd gedrückt halten + Ergebnis ziehen** | Dateien herausziehen | in LightBurn, Explorer/Finder oder ein Stickprogramm – mit allen gewählten Formaten |
| **Strg/Cmd gedrückt halten + Original ziehen** | Original herausziehen | aufbereitetes Original als PNG (restauriert, vergrößert, freigestellt) |

### Seitenleiste

| Eingabe | Funktion | Hinweis |
|---|---|---|
| **Doppelklick auf einen Regler** | Standardwert | setzt den Regler auf den Ausgangswert zurück |
| **Doppelklick auf „Überblenden“** | 100 % | beim Vereinigen mit einem Historie-Eintrag |
| **Enter** im Namensfeld nach Klick auf „Preset speichern“ (Diskette) | Preset speichern | wie der Knopf „Speichern“; **Esc** bricht ab |
| **Klick auf die Kopfzeile** eines Bereichs (Vorbereitung, Vektorisierung, Formen verbessern, Schrift & Konturen, Ausgabe) | Bereich auf-/zuklappen | der Zustand wird gemerkt |
| **Klick auf ⇕** oben rechts im Preset-Kopf | alle Bereiche auf- bzw. einklappen | |
| **Klick auf i** neben einer Überschrift | Erklärungen ein-/ausblenden | der Zustand wird gemerkt |

### In Dialogen

| Dialog | Eingabe | Funktion |
|---|---|---|
| alle | **Esc**, **✕** oder Klick neben den Dialog | schließen |
| Kamera | **Leertaste** oder **Enter** | Foto aufnehmen |
| Stickparameter je Farbe | **Mausrad** | Stichvorschau zoomen (auf die Mausposition) |
| Stickparameter je Farbe | **Ziehen** mit der linken Maustaste | Stichvorschau verschieben |
| Stickparameter je Farbe | **Doppelklick** in die Vorschau | ganzes Motiv einpassen |
| Stickparameter je Farbe | **Klick auf eine Farbe** (mit „Auf gewählte Farbe zoomen“) | Vorschau zoomt auf diese Farbe |
| Stickparameter je Farbe | **Doppelklick auf einen Regler** | Wert dieser Farbe zurück auf Automatik |
| Handbuch | **Strg/Cmd+F** | ins Suchfeld springen |
| Handbuch | **Enter** / **Umschalt+Enter** im Suchfeld | nächster / voriger Treffer |
| Handbuch | **F1** | Handbuch schließen |
| Einführungstour | **→** / **←** | nächster / voriger Schritt |
| Einführungstour | **Enter** | „Weiter“ (der Knopf hat den Fokus) |
| Einführungstour | **Esc** | Tour beenden |

---

## 12. Tipps und Lösungen

- **Schwarze Flecken im Gesicht (Schatten unter Nase oder Kinn):** Gesichter → *Schatten im Gesicht
  aufhellen*; bei *Gesichtszüge hervorheben* den Regler *Nase* verringern; einzelne Reste mit *Bereiche
  aufhellen* übermalen.
- **Schwarze Kanten oder Flecken im Ergebnis** (z. B. Gehäuserand um ein Logo): mit *Ergebnis radieren*
  im Ergebnis wegradieren.
- **Unsauberer Rand um das Motiv:** Maske verfeinern → *Kante verschieben* ins Minus, *Kante glätten* erhöhen.
- **Zackige Umrisse bei kleinen Logos:** *Glatte Konturen (KI)* oder *KI-Vergrößerung 4×*.
- **Schilder, Piktogramme, Technik:** *Formen begradigen* mit *Winkel einrasten*.
- **Gesicht wirkt flach:** *Gesichtszüge hervorheben*, ggf. *Merkmale finden: Genau*.
- **Zu viele Farben / Flecken beim Sticken:** weniger Farben, *Kleinste Fläche* erhöhen, vorher
  *Weichzeichnen*.
- **Lücken zwischen Stickfarben:** *Überlappung* auf 0,3–0,4 mm, Stoff richtig wählen.
- **Wellen sticken als Zickzack:** Wellendichte auf höchstens etwa 1 Welle/mm senken.
- **Gestickte Zeichnung hat sehr viele Fadenschnitte:** Stil mit durchgehender Linie wählen (*Eine Linie*, *Wellenzeilen*,
  Spiralen), weniger *Ebenen nach Helligkeit* oder *Lücken übersticken bis* erhöhen.
- **Zeichnung wirkt zu dunkel oder zugelaufen:** *Strichbreite* auf die echte Breite des Laserpunkts stellen, *Gamma*
  erhöhen oder die Ausgabe größer machen. Zu blass: *Kontrast* erhöhen bzw. den Abstand im Stil verringern.
- **G-Code: Ränder der Zeilen zu dunkel:** *Überlauf* erhöhen. **Zeilen versetzt:** *Zeilen hin und zurück* ausschalten.
- **G-Code: Laser bleibt aus oder brennt zu schwach:** *S bei 100 %* mit `$30` der Maschine vergleichen.
- **Wenig Arbeitsspeicher:** kleinere Modelle wählen; Pic2Laser weicht bei Bedarf selbst aus und sagt es.
- **Berechnung dauert zu lange:** Esc bricht ab, das letzte Ergebnis bleibt erhalten.

---

## 13. Am Handy benutzen

Pic2Laser lässt sich im Browser des Handys oder Tablets bedienen. Gerechnet wird weiter am PC:
Vektorisierung und KI-Modelle laufen dort, das Handy zeigt die Oberfläche.

**So geht’s**

1. Pic2Laser am PC starten, **⚙ → Handy-Zugriff…** öffnen und **Im Heimnetz freigeben** einschalten.
   Fragt die Firewall nach, Verbindungen im privaten Netz erlauben.
2. Den QR-Code mit der Kamera des Handys scannen und den Link öffnen. Handy und PC müssen im selben
   WLAN sein. Ohne QR-Code: die angezeigte **Adresse** im Browser des Handys öffnen und den
   **Zugangscode** eingeben (Striche und Groß-/Kleinschreibung sind egal). Statt abzutippen geht auch
   **📷 QR-Code fotografieren**: Die Kamera öffnet sich, den QR-Code am PC-Bildschirm aufnehmen.
3. Das Handy merkt sich den Zugang. Beim nächsten Mal reicht die Adresse ohne QR-Code, am besten
   als Lesezeichen oder auf dem Home-Bildschirm.

**Bedienung am Handy**

- Unten wechselt die Leiste zwischen **Bearbeiten** (Vorschau oben, Einstellungen darunter),
  **Vorschau** (groß) und **Historie**.
- **Kamera** (oder **Foto aufnehmen** auf der Startfläche) öffnet die Kamera-App des Handys,
  **Bild öffnen** bzw. **Bild auswählen** die Fotos oder Dateien.
- Unter **Bearbeiten** zeigt die Vorschau Original und Ergebnis übereinander (**Geteilt**), unter **Vorschau**
  groß das **Ergebnis**. Oben lässt sich das je Seite umstellen, auch auf **Angepasst** und **Überlagert**.
- In der Vorschau zoomen zwei Finger, ein Finger verschiebt. **Einpassen** zeigt wieder das ganze Bild.
- **⚙ → Vollbild** blendet die Leisten des Browsers aus (Android, nicht iPhone). Nach dem Neuladen genügt
  ein Tipp, um wieder ins Vollbild zu kommen; die Zurück-Geste verlässt es.
- Im Dialog **Stickparameter je Farbe** steht oben die Stichvorschau. Darunter wechselst du zwischen
  **Farben** und **Gewählte Farbe**; ein Tipp auf eine Farbe öffnet gleich ihre Einstellungen.
- Im **Handbuch** blendet **Inhalt** das Inhaltsverzeichnis ein, **Tour starten** startet die Tour fürs Handy.
- **Regler** verstellt man durch waagrechtes Ziehen. Antippen oder Scrollen über einen Regler verändert
  nichts. Für einzelne Schritte **−** und **+** antippen.
- **Exportieren** lädt die Datei herunter. Mehrere Formate kommen zusammen als ZIP.
- **An LightBurn** schickt das Ergebnis direkt in das LightBurn am PC.
- Bei den Presets stehen *Lasern | Sticken*, die Auswahl, **⇕** (alle Bereiche auf-/zuklappen) und **⋯** in
  einer Zeile. **⋯** öffnet Preset speichern, Preset löschen und Einstellungen zurücksetzen.
- In der **Historie** stehen Suche, Sortierung und **Leeren** oben in einer Zeile. Unter jedem Eintrag liegen
  die Knöpfe ⤓ (SVG laden), ✎ (umbenennen), ⧉ (duplizieren), ⊕ (vereinigen) und ✕ (löschen).
- Historie und Presets sind dieselben wie am PC. Was am Handy gespeichert, umbenannt oder gelöscht
  wird, erscheint sofort auch in der Historie am PC und umgekehrt.

**Gut zu wissen**

- Es kann immer nur ein Gerät verbunden sein. Öffnet ein zweites Gerät Pic2Laser, zeigt das erste
  einen Hinweis. Dort **Neu laden** tippen, um wieder zu übernehmen.
- **Abbrechen** am Handy stoppt auch KI-Berechnungen, die gerade am PC laufen (der KI-Prozess ist
  gemeinsam). Die Vektorisierung von PC und Handy läuft getrennt.
- Ist die Verbindung kurz weg (Bildschirm gesperrt, WLAN gewechselt), verbindet sich die Seite von selbst
  wieder.
- Auf dem Home-Bildschirm (iPhone: Teilen → **Zum Home-Bildschirm**, Android: Menü → **Zum Startbildschirm
  hinzufügen**) erscheint Pic2Laser mit eigenem Symbol. Am iPhone öffnet es sich dann ohne Browserleisten.
  Eventuell fragt es dort einmal nach dem Zugangscode. Offline geht es nicht, der PC rechnet ja mit.
- Fragt die Seite nach einem Code (z. B. nach **Neuer Zugangscode** am PC), genügt **📷 QR-Code fotografieren**:
  den QR-Code im Dialog am PC aufnehmen, möglichst gerade, nah und ohne Spiegelung. Klappt es nicht, den
  Code abtippen.
- Herausziehen und „Speicherordner öffnen“ gibt es nur am PC.
- **Updates vom Handy:** Gibt es eine neue Version, erscheint oben auch am Handy der Knopf **Update …**. Damit
  lädt der PC die neue Version, **Jetzt neu starten** installiert sie dort. Pic2Laser startet am PC neu, die
  Verbindung ist kurz unterbrochen, danach lädt die Seite am Handy von selbst die neue Version. Am PC erscheint
  vorher ein Hinweis, falls dort gerade jemand arbeitet. Braucht das Update eine Bestätigung am PC (z. B.
  Administratorrechte unter Windows), lädt das Handy es nur herunter – installiert wird dann am PC.
- Zugriff haben nur Geräte im eigenen Netz, die den Zugangscode aus dem QR-Code kennen. Wurde der
  QR-Code weitergegeben, im Dialog **Neuer Zugangscode** wählen.
- Kommt keine Verbindung zustande: Ist Pic2Laser am PC offen und die Freigabe an? Ist das Handy im
  selben WLAN und nicht im Gäste-WLAN? Blockiert die Firewall den Zugriff?
