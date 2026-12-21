# Tonaal

[Tonaal öffnen](https://thisisbert.github.io/Tonaal/) · Gesang üben und die eigene Tonhöhe in Echtzeit sehen.

## Erste Schritte

- **Mikrofon** einschalten und singen. Die Live-Ansicht ist flüchtig. Beim Ausschalten kommt die vorherige Spur zurück.
- **Rote Taste** zum Aufnehmen drücken. Die Wiedergabetaste pausiert die Aufnahme und setzt sie fort. Die rote Taste beendet sie. Über die Diskette speicherst du deine Spur lokal.
- **Klaviatur** antippen oder darüberstreichen. Die Stimmung ist A4 = 440 Hz, die Notennamen sind deutsch (H und einen Halbton darunter B).
- **Grafik** ziehen, mit zwei Fingern oder dem Mausrad zoomen. Für getrennten Zeit- und Tonhöhenzoom die Finger horizontal bzw. vertikal bewegen. Zum Springen in die Zeitachse tippen. Die Taste neben dem Plus passt die Ansicht ein.
- **Schleife** aktivieren und an den beiden Rändern aufziehen. Ziehe zwischen den Rändern, um die ganze Auswahl zu verschieben. Die Schleife gilt für die Wiedergabe.

## Tonart

Tippe über der Grafik auf **Tonart** oder die angezeigte Tonart. Unter **Manuell** wählst du den Grundton und die Tonleiter (Dur, natürliches oder harmonisches Moll). Bei **G-Dur** leuchten G, A, H, C, D, E und Fis auf der Klaviatur und im Raster auf. Der Grundton ist besonders hell markiert. Du kannst die sieben Töne im Dialog einzeln vorhören. Mit **Aus** blendest du die Markierungen aus. Tonaal merkt sich deine Auswahl auf diesem Gerät.

**Automatisch** ist voreingestellt. Nach der Aufnahme oder beim Öffnen einer Spur schätzt Tonaal die Tonart der Melodie und kennzeichnet das Ergebnis mit **≈**. Während du singst oder wenn die Hauptspur leer ist, dient die erste Referenz als Grundlage. Die Schätzung berücksichtigt längere, stabile Töne und den Anfang und Schluss der Melodie. Bei zu wenigen unterschiedlichen Tönen bleibt die Anzeige offen. Parallele Tonarten wie G-Dur und E-Moll teilen sich dieselben Töne. Bei ähnlich guten Treffern nennt der Dialog beide. Die Anzeige verändert weder die Tonhöhenkurve noch das Audio.

## Mikrofon und Tonhöhenanzeige

Über **Einstellungen → Mikrofon** wählst du den Eingang aus. Mit **Mikrofon testen** kannst du den Zugriff erlauben, den vom Browser gemeldeten Gerätenamen prüfen und den Pegel beobachten. Es wird dabei nichts gespeichert. Schließen beendet den Test. Ein bereits laufendes Live-Mikrofon bleibt aktiv.

Die Auswahl bleibt nach Möglichkeit lokal gespeichert. Tonaal zeigt nur die vom Browser angebotenen Eingänge. Ist dein gewähltes Mikrofon nicht mehr verfügbar, wähle **Systemstandard** oder einen anderen Eingang. Die Wiedergabe folgt den Audioeinstellungen des Geräts. Du kannst im Live-Modus wechseln, während einer Aufnahme ist die Auswahl gesperrt.

Die **Obertonkorrektur** prüft beim Öffnen von Aufnahmen und Referenzen mögliche Verwechslungen mit der doppelten oder dreifachen Frequenz. Sie vergleicht den Ton mit seinen Nachbarn und dem Audiosignal. Für den Vergleich mit der Ausgangskurve lässt sie sich abschalten. Dateien und gespeicherte Messpunkte bleiben erhalten. Ein neuer Export übernimmt die gewählte Korrektur. Bei einer reinen Kurvendatei fehlt das Audiosignal für diese Prüfung.

Die Live-Erkennung vergleicht schon während des Singens mehrere mögliche Grundtöne. Bei mehrdeutigen Sprüngen wartet sie kurz auf Bestätigung. Schnelle Verzierungen oder mehrere gleichzeitige Stimmen können die Erkennung weiterhin erschweren.

## Nachsingen

Über **+ Referenz** kannst du die aktuelle Aufnahme, eine gespeicherte Spur oder eine generierte Übung wählen. Eine Übung kann ein gehaltener Ton, ein Intervall, eine Dur-Tonleiter oder eine kurze Melodie sein. Drücke die rote Taste, um ab dem Anfang mitzusingen. Kopfhörer verhindern, dass das Mikrofon die Referenz aufnimmt.

Der **Spurname** öffnet die Lautstärke- und Stummschaltung für die eigene Stimme und bis zu sechs Referenzen. Die Oktavtasten verschieben nur die Referenzkurve. Die Aufnahme bleibt in ihrer ursprünglichen Tonart. Für weitere Stimmen jede Aufnahme einzeln speichern und als Referenz hinzufügen.

In den **Einstellungen** lässt sich die Anzeige glätten. Tonaal nutzt die vom Browser gemeldeten Latenzen. Erscheint deine Stimme gegenüber der Referenz zum Beispiel 50 ms zu spät, erhöhe die Korrektur vor der nächsten Aufnahme um 50 ms. Nicht alle Geräte melden die gesamte Verzögerung.

## Musik als Referenz

1. Öffne **+ Referenz → Musik importieren → Datei auswählen**. Du kannst Audio oder ein Video mit Tonspur verwenden. MP3, WAV, FLAC, M4A, Ogg, MP4 und WebM hängen von den Decodern des Browsers ab. Für einen freigegebenen Browser-Tab gibt es am PC zusätzlich **Tab-Audio aufnehmen**. Wähle im Freigabedialog den Tab und aktiviere die Audiofreigabe. Tonaal zeichnet ausschließlich den Ton auf. Nutze Inhalte, die du aufnehmen und verarbeiten darfst.
2. Gib Anfang und Ende in Sekunden ein und höre den Ausschnitt vor. Zum Ausprobieren reichen 15–30 Sekunden mit deutlicher Gesangsstimme. Die maximale Auswahl beträgt 20 Minuten. Auch bei einer kurzen Auswahl decodiert der Browser zuerst die gesamte Datei. Bei Speicherproblemen am Smartphone hilft es, die Datei vorher zu kürzen oder sie am PC zu analysieren.
3. **Analyse starten** lädt beim ersten Mal die lokale Laufzeit (ca. 15 MB) und das RMVPE-Modell (ca. 186 MB). Der Browser ruft das Modell von Hugging Face ab. Der Anbieter erhält dabei die üblichen Verbindungsdaten. Deine Musik, die Aufnahme und die Kurve verlassen Tonaal dabei nicht. Bei ausreichend Speicher bleiben Modell und Laufzeit für weitere Analysen offline verfügbar.
4. Lass den Tab während der Analyse geöffnet. Nach dem ersten Abschnitt erscheint eine Schätzung der Restzeit. Mit **Abbrechen** beendest du die Analyse. Das Ergebnis enthält die Musik inklusive Gesang und eine geschätzte Melodiekurve. Mehrere Stimmen, markante Instrumente und Hintergrundgeräusche können falsche Töne oder Lücken verursachen.
5. Benenne die Referenz und öffne sie. Optional bleibt sie unter **Aufnahmen** gespeichert. Über den Spurnamen regelst du Lautstärke und Oktavlage. Bei mehr als 30 Sekunden kannst du mit dem Regler unter der Grafik im Stück springen. Eine neue Aufnahme startet bei Beginn des importierten Ausschnitts.

### Zwischen PC und Smartphone wechseln

Tippe auf den Spurnamen und dann auf den Download-Pfeil der gewünschten Spur. Eine **.tonaal**-Datei enthält Titel, Kurve, Lautstärke, Oktavlage und die aktuelle Schleife, sofern diese innerhalb der Spur liegt. Audio ist optional. Ohne Tonspur ist die Datei deutlich kleiner und die Kurve läuft als stumme Referenz. Auf dem anderen Gerät importierst du die Datei genauso wie Musik. Dafür ist kein Modell erforderlich.

Tonaal hat keinen YouTube-Link-Downloader und kann die Offline-Downloads von YouTube Premium nicht öffnen. Gesangstrennung, Instrumentalversionen und unabhängige Änderungen von Tonart und Tempo gehören nicht zum aktuellen Funktionsumfang.

## Installation und Daten

Öffne Tonaal einmal mit Internetverbindung. Danach kann die App über den Service Worker offline starten. Auf Android lässt sie sich über das Browsermenü installieren. Das Mikrofon wird erst bei Live-Ansicht oder Aufnahme angefordert.

Aufnahmen liegen ausschließlich im lokalen Browserspeicher (IndexedDB). Das Speichern umfasst die aktuelle Einzelspur mit Audio und Tonhöhen, keine ganze Mischung. Beim Löschen der Websitedaten, im Privatmodus oder bei Speicherknappheit können Aufnahmen verloren gehen. Der Papierkorb im Hauptfenster leert die Ansicht. Zum dauerhaften Löschen einer gespeicherten Aufnahme den Papierkorb unter **Aufnahmen** verwenden.

Die Erkennung ist auf eine einzelne Stimme ausgelegt. Hintergrundmusik, Raumhall und mehrere gleichzeitige Stimmen können die Messung stören. Für lange Sitzungen braucht unkomprimiertes Mono-Audio bei 48 kHz rund 11 MiB pro Minute und Spur.

## Entwicklung

Die App besteht aus statischen Dateien ohne Build-Schritt. Im Repository starten und `http://localhost:8029/` öffnen. Die Tests laufen mit Node.js 24.

```sh
python -m http.server 8029 --bind 127.0.0.1
node --test test/tonaal.test.mjs test/music.test.mjs
```

GitHub Pages veröffentlicht den Stamm von `main`. Alle App-Pfade sind relativ. Bei Änderungen die Cache-Version in `sw.js` erhöhen und neue Laufzeitdateien zur Liste hinzufügen. Vor dem Test einer neuen Version alte Tabs schließen.

- `src/capture.js` sammelt im AudioWorklet Mono-Blöcke mit Zeitstempel. `src/audio.js` setzt Segmente, Latenzkorrektur und synchrone Wiedergabe über dieselbe AudioContext-Uhr um.
- `src/pitch.js` nutzt eine YIN-Variante mit Energie- und Periodizitätsprüfung. Die Kurve enthält aufsteigend geordnete `{ time, hz }`-Punkte in Sekunden ab Spuranfang. `hz: null` unterbricht die Linie. Die Darstellung in `src/chart.js` berechnet die kontinuierliche Halbtonposition erst beim Zeichnen.
- `src/harmonics.js` prüft mögliche Oktav- und Obertonfehler anhand der normierten Autokorrelation. Die Korrektur läuft lokal auch bei älteren Referenzen ohne erneuten RMVPE-Durchlauf.
- `src/store.js` speichert Metadaten, Kurven und Audio (Float32-PCM, optional mit rechtem Kanal) in getrennten Objektspeichern innerhalb einer Transaktion. `src/portable.js` beschreibt das versionierte Austauschformat mit optionalem PCM16-Audio. Eine Minute Stereo bei 44,1 kHz belegt knapp 21 MB in IndexedDB und 11 MB im Export.
- `src/media.js` erzeugt eine Mono-Kopie mit 16 kHz. `src/analysis-worker.js` verwendet ONNX Runtime Web auf der CPU (WebAssembly, ein Thread). `src/rmvpe.js` verarbeitet je 256 Zielbilder mit jeweils 32 Kontextbildern links und rechts. Die Ausgabe hat 10 ms Zeitauflösung. Eingebettete Prüfwerte in `src/model.js` sichern Modellversion und Laufzeit ab.

### Quellen und Lizenzen

- [RMVPE von Wei et al.](https://arxiv.org/abs/2306.15412), [ONNX-Export von Scicom](https://huggingface.co/Scicom-intl/rmvpe-onnx/tree/df25b8a1296f183d0bd8ddabeb616f0dcbf26d54). RVC-Gewichte und Export unter [MIT](vendor/LICENSE-rmvpe-onnx.txt), ursprüngliches Projekt unter [Apache 2.0](vendor/LICENSE-rmvpe-original.txt). Die Gewichte werden erst auf Anforderung geladen.
- [ONNX Runtime Web 1.31.1](https://www.npmjs.com/package/onnxruntime-web/v/1.31.1). Die beiden Dateien `ort.wasm.bundle.min.mjs` und `ort-wasm-simd-threaded.wasm` stammen unverändert aus dem Verzeichnis `dist` des npm-Pakets. [MIT-Lizenz](vendor/LICENSE-onnxruntime.txt) und [Drittlizenzen](vendor/ThirdPartyNotices.txt).
