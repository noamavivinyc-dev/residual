# Legwork Atlas - presentation demo

Open `http://127.0.0.1:8877/#0` and refresh if an older walkthrough is already on screen.

- **Play demo** selects New York City and London, frames the map, draws a connection, and advances through survey design, example response collection, follow-up, and comparison without further clicks.
- **Manual mode:** search the two city fields (34,258 bundled city records) or select locations on the map. Drag to pan; use the zoom controls or wheel. Run comparison uses the chosen city names.
- The comparison is entirely local frontend presentation behavior. It makes no Flashpoint calls, publishes nothing, and spends nothing. Every city pair uses the same prepared example distributions, labeled illustrative; these are not empirical city findings.
- **Open the recorded Amherst reporting demo** returns to the existing saved reporting walkthrough and its separately approved live filing controls.
- The map, libraries, and city catalog are bundled under `static/assets/maps/`, with source attribution and licenses. The raw JSON assets use `.data` filenames because the existing server serializes `application/json` responses as Python objects.
- Implementation: `world-demo.js` and `world-demo.css`, loaded by `stage.html`; `stage.js` initializes the new opening screen and leaves keyboard handling to its city search controls.

Verified in the browser: automatic New York City/London sequence; manual Tokyo/Paris search, selection, framing, and result; return to the original reporting walkthrough. JavaScript syntax checks and the seven HTTP tests passed.

This change is available on localhost; no public deployment was made.
