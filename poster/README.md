# DevHabit vinyl banner

Two print-ready versions present the complete developer analytics platform:

- **With background:** pale blue geometric artwork and dark navy lettering.
- **Without background:** plain white, with the same high-contrast content. This is opaque white, not a transparent image.

The previous dark design is replaced. Copy is shorter, the project headline is 340px, the tagline is 140px and all native poster text is at least 76px at full resolution. Three concise feature labels replace the longer feature paragraphs. The analytics screenshot focuses on three large weekly totals and a readable activity chart, instead of a miniature dashboard full of controls. The original terminal logo and five collaborators remain. Event name, date and university are omitted; the team uses a single readable column alongside the QR code. The title/tagline do not feature the 3D city.

## Export

Edit all poster wording and metadata in [copy.ts](copy.ts), then run:

    npm run poster:export

The script uses local fonts and cached avatars, generates the QR locally, and exports both variants automatically:

| File | Dimensions | Density |
| --- | --- | --- |
| exports/poster-with-background-3600x4500.png | 3600 × 4500 | 150 DPI |
| exports/poster-without-background-3600x4500.png | 3600 × 4500 | 150 DPI |
| exports/poster-with-background-2400x3000.png | 2400 × 3000 | 100 DPI |
| exports/poster-without-background-2400x3000.png | 2400 × 3000 | 100 DPI |
| exports/poster-with-background-1200x1500.png | 1200 × 1500 | 50 DPI preview |
| exports/poster-without-background-1200x1500.png | 1200 × 1500 | 50 DPI preview |
| exports/poster-comparison.png | 2400 × 1500 | Side-by-side review only |

The generic poster-3600x4500.png, poster-2400x3000.png and poster-1200x1500.png filenames remain aliases for the background version. An existing previous preview was preserved as poster-previous-1200x1500.png during this revision.

Print either **3600 × 4500 master at 24 × 30 inches**, not the comparison sheet. Important content stays at least 225px / 1.5 inches from all edges. The background extends to every edge. The QR is 600 × 600px, equivalent to 4 × 4 inches, with a white quiet zone.

## Preview routes

- Application: http://localhost:8080/poster?variant=background
- Plain version: http://localhost:8080/poster?variant=plain
- Isolated preview: npx vite --config scripts/poster-preview.config.mjs, then the same URLs on http://127.0.0.1:8190.

The route is a fixed print canvas; zoom out to see the entire banner. The export uses the same component in an isolated server, without application auth or external font requests. No dashboard functionality is changed.

## Screenshot provenance

The analytics image is a browser capture of the actual TrendsCard component, with print-only CSS that enlarges text and removes interactive controls. A local, read-only capture adapter supplies deterministic fixture rows. Its three weekly totals are calculated from those same rows rather than typed separately. It is not a signed-in live account capture, and its numbers are not evidence of achieved productivity improvements. This provenance is kept in poster-validation.json and the print notes; there is no fixture/demo label on the printed design.

All dates on the chart come from the source rows. Five spaced date labels replace the cramped interactive axis. The exporter checks that visible text in the screenshot remains at least 60px after scaling into the poster.

To use your own authenticated screenshot instead:

    $env:POSTER_SCREENSHOT = 'C:\path\to\dashboard.png'
    npm run poster:export
    Remove-Item Env:POSTER_SCREENSHOT

Use a high-resolution landscape screenshot with large labels. Capture-font checks apply to the built-in capture; supplied screenshots must be reviewed manually.

## Validation and tools

exports/poster-validation.json records both variant audits, exact PNG dimensions and DPI, font loading, safe margins, clipping/overlap checks, screenshot font scale and QR decoding from each exported master. PRINT-NOTES.txt accompanies the PNGs. Exports are ignored by Git.

The script starts/stops its own Vite processes on 8190 and 8191 and uses installed Chrome when Playwright Chromium is unavailable. Node 22.18+ or 24+ is required to import copy.ts. POSTER_BASE_URL selects an existing preview server; POSTER_CHROMIUM_EXECUTABLE selects a browser. Avatars are reused locally; POSTER_REFRESH_AVATARS=1 explicitly refreshes them, with colored-initial fallbacks if unavailable. Final rendering blocks external requests.

## Editable details

- Event name, date and university are intentionally omitted from the poster.
- GitHub/QR: https://github.com/Ye-Thihaa/DevHabit.
- Five names and cached avatar sources follow the existing team.json.

This work changes only poster files, the poster route and the poster exporter, not dashboard/business logic.
