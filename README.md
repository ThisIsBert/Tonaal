# Tonaal

[Tonaal öffnen](https://thisisbert.github.io/Tonaal/) · Gesang üben und die eigene Tonhöhe in Echtzeit sehen.

## Erste Schritte

- **Mikrofon** einschalten und singen. Die Live-Ansicht ist flüchtig. Beim Ausschalten kommt die vorherige Spur zurück.
- **Rote Taste** zum Aufnehmen drücken. Die Wiedergabetaste pausiert die Aufnahme und setzt sie fort. Die rote Taste beendet sie. Über die Diskette speicherst du deine Spur lokal.
- **Klaviatur** antippen oder darüberstreichen. Die Stimmung ist A4 = 440 Hz, die Notennamen sind deutsch (H statt B).
- **Grafik** ziehen, mit zwei Fingern oder dem Mausrad zoomen. Für getrennten Zeit- und Tonhöhenzoom die Finger horizontal bzw. vertikal bewegen. Zum Springen in die Zeitachse tippen. Die Taste neben dem Plus passt die Ansicht ein.
- **Schleife** aktivieren und an den beiden Rändern aufziehen. Ziehe zwischen den Rändern, um die ganze Auswahl zu verschieben. Die Schleife gilt für die Wiedergabe.

## Nachsingen

Über **+ Referenz** kannst du die aktuelle Aufnahme, eine gespeicherte Spur oder eine generierte Übung wählen. Eine Übung kann ein gehaltener Ton, ein Intervall, eine Dur-Tonleiter oder eine kurze Melodie sein. Drücke die rote Taste, um ab dem Anfang mitzusingen. Kopfhörer verhindern, dass das Mikrofon die Referenz aufnimmt.

Der **Spurname** öffnet die Lautstärke- und Stummschaltung für die eigene Stimme und bis zu sechs Referenzen. Die Oktavtasten verschieben nur die Referenzkurve. Die Aufnahme bleibt in ihrer ursprünglichen Tonart. Für weitere Stimmen jede Aufnahme einzeln speichern und als Referenz hinzufügen.

In den **Einstellungen** lässt sich die Anzeige glätten. Tonaal nutzt die vom Browser gemeldeten Latenzen. Erscheint deine Stimme gegenüber der Referenz zum Beispiel 50 ms zu spät, erhöhe die Korrektur vor der nächsten Aufnahme um 50 ms. Nicht alle Geräte melden die gesamte Verzögerung.

## Installation und Daten

Öffne Tonaal einmal mit Internetverbindung. Danach kann die App über den Service Worker offline starten. Auf Android lässt sie sich über das Browsermenü installieren. Das Mikrofon wird erst bei Live-Ansicht oder Aufnahme angefordert.

Aufnahmen liegen ausschließlich im lokalen Browserspeicher (IndexedDB). Das Speichern umfasst die aktuelle Einzelspur mit Audio und Tonhöhen, keine ganze Mischung. Beim Löschen der Websitedaten, im Privatmodus oder bei Speicherknappheit können Aufnahmen verloren gehen. Der Papierkorb im Hauptfenster leert die Ansicht. Zum dauerhaften Löschen einer gespeicherten Aufnahme den Papierkorb unter **Aufnahmen** verwenden.

Die Erkennung ist auf eine einzelne Stimme ausgelegt. Hintergrundmusik, Raumhall und mehrere gleichzeitige Stimmen können die Messung stören. Für lange Sitzungen braucht unkomprimiertes Mono-Audio bei 48 kHz rund 11 MiB pro Minute und Spur.

## Entwicklung

Die App besteht aus statischen Dateien ohne Build-Schritt oder externe Laufzeitabhängigkeiten. Im Repository starten und `http://localhost:8029/` öffnen.

```sh
python -m http.server 8029 --bind 127.0.0.1
node --test test/tonaal.test.mjs
```

GitHub Pages veröffentlicht den Stamm von `main`. Alle App-Pfade sind relativ. Bei Änderungen die Cache-Version in `sw.js` erhöhen und neue Laufzeitdateien zur Liste hinzufügen. Vor dem Test einer neuen Version alte Tabs schließen.

- `src/capture.js` sammelt im AudioWorklet Mono-Blöcke mit Zeitstempel. `src/audio.js` setzt Segmente, Latenzkorrektur und synchrone Wiedergabe über dieselbe AudioContext-Uhr um.
- `src/pitch.js` nutzt eine YIN-Variante mit Energie- und Periodizitätsprüfung. Die Kurve enthält aufsteigend geordnete `{ time, hz }`-Punkte in Sekunden ab Spuranfang. `hz: null` unterbricht die Linie. Die Darstellung in `src/chart.js` berechnet die kontinuierliche Halbtonposition erst beim Zeichnen.
- `src/store.js` speichert Metadaten, Kurven und Audio (`{ rate, samples }` mit Mono-Float32-PCM) in getrennten Objektspeichern innerhalb einer Transaktion. `src/exercise.js` und `src/example.js` erzeugen Spuren im selben Format.
- Musikimport, Gesangstrennung, KI-Analyse und unabhängige Änderungen von Tonart und Tempo sind mögliche spätere Erweiterungen.
