# Garment Studio (prototype)

Describe a garment in plain words. The app:

1. **Sketches it**: draws front and back technical flats from a set of measurements, not from internet images.
2. **Redraws it on request**: "make the sleeves 3 cm shorter" changes that one measurement and redraws the same design. You can also edit any measurement or detail directly in the right-hand panel.
3. **Shows it as a real garment**: photo-real front and back shots made from the sketch, with zoom, and an optional 3D model you can rotate (needs a fal.ai key).
4. **Exports a tech pack**: a 4-page A4 PDF for the manufacturer (overview, technical flats with measurement callouts and construction notes, graded size chart XS to XXL, bill of materials and revision history).

The sketch, the realistic photos and the tech pack all come from one garment spec (`shared/spec.js`), so they always match.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000.

### With AI (recommended)

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start
```

With a key set, Claude interprets each request and updates the garment spec, so it understands free-form requests and writes construction notes. Without a key the app uses a built-in offline parser that understands common requests (garment types, colours, fit, sleeves, necklines, zips, pockets, prints, and measurement changes like "2 inches longer" or "chest width 56 cm").

Optional: `CLAUDE_MODEL` (default `claude-opus-5-5`), `PORT` (default 3000).

### Realistic renders (fal.ai)

Set `FAL_KEY` (from fal.ai) to enable the **Realistic** tab:
- **Realistic photos**: photo-real front and back product shots made from the flat sketch (about 20 s, image model only).
- **Realistic 3D**: a textured 3D model you can rotate, built from the current front photo (about 1 min). It reuses existing photos, so you only pay for the 3D step. With no photos yet, it makes them first.

The photo fills the tab: scroll or pinch to zoom, drag to move, double-click to zoom in on a spot. The tech pack uses the photo-real shots when they match the current design.

Models are tried in order, and you can override them with comma-separated lists:
- `FAL_IMAGE_MODEL`, default `fal-ai/nano-banana-pro/edit,fal-ai/nano-banana/edit,fal-ai/flux-pro/kontext`
- `FAL_3D_MODEL`, default `fal-ai/hunyuan3d-v21,fal-ai/hunyuan3d/v2,fal-ai/trellis`

## Text on the garment

**＋ Add text** in the Sketch tab puts a phrase on the garment. Drag it anywhere, and use the bar above the sketch to edit the wording, size, colour and front/back, or to delete it. You can also ask in the chat (`print "STUDIO" on the back`). Each text element appears in the tech pack with its exact position and letter height.

## Voice input

The microphone button next to the chat box turns speech into text (Chrome, Edge and Safari; the button is hidden where the browser has no speech recognition). The words land in the chat box so you can check them before sending.

## Several designs and combined tech packs

Every design is kept in a library in your browser (**Designs** in the top bar), with its own chat, history and realistic photos. Use **Duplicate** to try variations of a design, such as other colours or lengths. Tick any number of designs and choose **Tech pack for selected** to get one PDF with each design's 4 pages. Designs are stored in this browser only, so another device or browser won't see them.

## Supported garments

T-shirt, tank top, polo shirt, long-sleeve tee, sweatshirt, hoodie, quarter-zip, cardigan, shirt, jacket, bomber, puffer, gilet, dress, trousers, jeans, joggers, cargo trousers, leggings, shorts, skirt.

On top of these, each design can carry free details placed anywhere in centimetres: colour-block panels, bands, edge stripes, seam and stitch lines, patches, zips, hardware and quilting. They are drawn on the sketch, listed in the tech pack, and can be recoloured or removed from the side panel. Hoods come as drawcord, plain, crossover or scuba, in 2 or 3 panels.

## Files

- `server.js`: web server and `/api/design` (Claude, with offline fallback), `/api/render` and `/api/asset`
- `render.js`: fal.ai pipeline, sketch to photo-real shots to textured 3D model
- `shared/spec.js`: garment data model, size grading, bill of materials, offline parser
- `public/sketch.js`: parametric flat sketch (SVG)
- `public/model-view.js`: viewer for the AI-generated 3D model (three.js)
- `public/techpack.js`: tech pack pages (printed to PDF by the browser)

## Mac app
`desktop/` wraps the same web app in a desktop window (Electron). It runs the server on the computer itself, so
sketches, tech packs and PDF downloads work without internet; AI chat and realistic photos are passed on to the
hosted service, so no API keys are stored on the computer.

- Try it: `cd desktop && npm install && npm start`
- Build: pushing a change under `desktop/` to `main` (or running the *Build Mac app* workflow by hand) builds
  `.dmg` files for Apple Silicon and Intel and publishes them as a GitHub release. Bump `version` in
  `desktop/package.json` for a new release. The app bundles the web files as they are at build time.
- Designs are stored per app. Use **Designs → Export / Import** to move them between the browser and the Mac app.

## Online features

With a `DATABASE_URL` (Postgres) set on the server, the app offers accounts: designs and artwork are saved online and kept in step on every device signed in, and a tech pack can be shared with a factory as a link (`/share/<token>`) where they can comment and record sample measurements against the spec. Without it, designs stay in the browser only.

`FAL_KEY` also enables generating artwork from a description (Add artwork).

The Mac app fetches the current screens from the hosted site each time it starts, so only changes to the app shell itself need a new download.
