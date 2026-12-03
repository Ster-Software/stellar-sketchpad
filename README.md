# Sketchpad voor Stellar Studio

Schetsen en diagrammen tekenen in je project. Een schets is een `.sketch.svg`: een gewone SVG die overal te bekijken
is (ook op GitHub, licht en donker), met de tekening als gegevens erin, zodat Sketchpad hem weer kan bewerken.

## Gebruik

- **Zijbalk** (het oranje icoon): de schetsen van het project, nieuwste eerst. **+** maakt een nieuwe in `sketches/`;
  rechtsklik voor hernoemen, openen in de editor en verwijderen.
- **Paneel Schets**: een oneindig vlak met bovenin de gereedschappen: selecteren (V), schuiven (H), pen (P), lijn (L),
  pijl (A), rechthoek (R), ellips (O), tekst (T) en gum (E), plus kleur en dikte. Shift maakt lijnen recht in stappen
  van 15° en vormen vierkant. Scrollen schuift, knijpen of ⌘ + scrollen zoomt; Spatie ingedrukt houden schuift ook.
  ⌘Z / ⇧⌘Z, Delete voor de selectie. Alles wordt meteen opgeslagen.
- **Afbeeldingen**: plak (⌘V) of sleep een afbeelding in de schets en teken eroverheen. Met selecteren verplaats je
  hem, de hoek rechtsonder maakt hem groter of kleiner; de gum laat afbeeldingen staan. Afbeeldingen liggen altijd
  onder lijnen, vormen en tekst. Ze gaan mee in het bestand.
- **Kopiëren**: ⌘C (of Ctrl+C) zet de hele schets als afbeelding op het klembord, om te plakken in een chat of document.
- **Naar chat**: stuurt de schets als afbeelding naar een open chat of een nieuwe.
- **Agents**: de MCP-tools `sketchpad_list`, `sketchpad_read` en `sketchpad_draw`. Een agent kan zo een diagram
  tekenen; het verschijnt in het paneel en is met ⌘Z terug te draaien.

## Ontwikkelen

`node --test test/` draait de tests. Koppel de map in Stellar met *Map koppelen* in Extensies.
