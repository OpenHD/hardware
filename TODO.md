# To check

Open questions about the data. Fix the entry, tick the box (or delete the line) in the same pull request.

## Needs someone who knows

- [ ] **CM4 / CM3+ images (Evo 2.6):** both point to target `raspberry-cm3-4`, which has no stable image in Igor, so the catalog says "no stable image". In 2.6 they are probably flashed with the `raspberry-pi-2-4` image. If so: decide how a board names a different target per release line. Files: `data/boards/raspberry-pi-cm4.yaml`, `data/boards/raspberry-pi-cm3-plus.yaml`.
- [ ] **Radxa cameras:** the old page marks Arducam IMX462 B0333 and IMX708 B0310 as *recommended*, but it also says no compatible adapter seems to exist for the ROCK 5 yet. Which one is true? Files: `data/cameras/arducam-imx462-b0333.yaml`, `data/cameras/arducam-imx708-b0310.yaml`.
- [ ] **IMX708 B0310 autofocus:** OpenHD does not support autofocus cameras. Is the B0310 a fixed-focus variant? Same for `arducam-imx519-mini` (the configurator listed autofocus, the page says fixed focus).
- [ ] **Albatross 3.0 status:** almost every entry has no `"3.0"` status yet. Fill it in, starting with the boards that have 3.0 images.
- [ ] **Boards known only from Igor** have no status, roles or specs: X20, X21, Luckfox Aura/Pico/Lyra, Orange Pi Zero 3W/CM4, Orqa GCB, UXV Module-35, Raspberry Pi 5, CM0, ROCK 3A/3B/3C.
- [ ] **Cubie A7:** Igor has one target `cubie-a7`; OpenHD knows two platforms (A7S = 31, A7Z = 32). Are both boards real and served by that one image? Files: `data/boards/radxa-cubie-a7s.yaml`, `data/boards/radxa-cubie-a7z.yaml`.
- [ ] **Raspberry Pi Zero 2:** named "Zero 2 W" here (the only model sold); the old page said "Zero 2". Confirm.
- [ ] **Radxa Core3566:** which image does it use? It has no target.
- [ ] **Jetson target:** the Jetson is discontinued. Should target `jetson` get `archived: true` (no new images, old ones stay downloadable)?

## Data quality

- [ ] **Unchecked values:** nothing is `verified: true` yet. Values only the old configurator had (power, interfaces, latency tier, price range, roles of some Pis) are the least reliable.
- [ ] **Prices** are from the old camera table (several Arducams at $37) and have no `price.checked` date.
- [ ] **Arducam IMX462 (Pivariety):** the old camera table lists "2" as its overlay. What is the real driver/overlay? File: `data/cameras/arducam-imx462-pivariety.yaml`.
- [ ] **VEYE IMX307:** no price and no overlay in the old table.
- [ ] **TX power** of Aigital AC1200 and COMFAST 1300Mbps is unknown ("low power").
- [ ] **BLM8812EU notes** repeat the summary and the certification warning; shorten them.
- [ ] **USB ids** (`usb_ids`) are missing for every WiFi adapter; they let diagnostics recognise the adapter.

## Pictures and licenses

- [ ] **Picture licenses:** the five photos taken over from the website (BLM8812EU, Taobao card, FLIR Boson 320, Hti-201, Hti-301) say "unknown". Find the source or replace them with own photos.
- [ ] **More pictures:** 21 photos from DietPi-Website, Wikimedia Commons and the Raspberry Pi documentation (all CC). Not exhaustive: run `grep -L "^images:" data/*/*.yaml` for every entry without a picture. Known gaps: Radxa photos (docs/static/home/product-pictures; license notice covers "documentation text", photos unclear – ask Radxa, then re-add ROCK 3B/3C, CM3, Cubie A7S/A7Z, IMX219 from git history), Luckfox (docs have no license; ask Luckfox), Orange Pi CM4, Pi Camera V1, Radxa Core3566 and IMX415, X20/X21, Arducam/VEYE cameras, WiFi adapters.
- [ ] **Logos:** Arducam and VEYE use the sponsor logos from the website (colour PNG). A one-colour SVG would match the others.
