# OpenHD hardware database

Boards, cameras, WiFi adapters, antennas and flight controllers that work with [OpenHD](https://openhdfpv.org/) – in one place, checked by CI.

- **Website:** the hardware catalog on openhdfpv.org is built from it.
- **Igor:** the devices (image targets) and manufacturers come from [`data/targets`](data/targets) and [`data/manufacturers`](data/manufacturers).
- **Everyone else:** use the published files below.

## Published files

GitHub Pages publishes every push to `main` at **https://openhd.github.io/hardware/**:

| File | Content |
| --- | --- |
| [`hardware.json`](https://openhd.github.io/hardware/hardware.json) | Everything, with reverse links (which boards a target serves, which adapters use a chipset, which cameras a board takes) |
| `<kind>.json`, e.g. [`wifi.json`](https://openhd.github.io/hardware/wifi.json) | One kind only |
| `csv/<kind>.csv` | For spreadsheets |
| [`igor.json`](https://openhd.github.io/hardware/igor.json) | Devices and manufacturers in the shape of Igor's catalog feed |
| `schema/*.schema.json` | JSON Schema of every kind |
| `images/…` | Pictures referenced by the entries |

`schema_version` changes only when a field is removed or changes its meaning. New fields can appear at any time.

## Layout

```
data/
  manufacturers/   who makes it; `imagewriter:` for those with images
  targets/         one image file each (an Igor device), e.g. raspberry-pi-2-4
  boards/          physical boards; `target:` says which image to flash
  cameras/
  chipsets/        WiFi chipsets, e.g. rtl8812au
  wifi/            WiFi adapters; `chipset:` refers to data/chipsets
  antennas/
  flight-controllers/
  fc-firmware/     INAV, ArduPilot, PX4, Betaflight
images/<kind>/     pictures, each used by an entry
schema/            JSON Schema per kind
scripts/           build.mjs (check + build), format.mjs (key order)
```

One file per entry. The file name is the `id`.

### Important fields

- `id`: lowercase, digits, dashes. **Never rename a published id** – Igor, the website and old links use it. Target ids are the slugs CI uploads images with.
- `support`: status per OpenHD release line, e.g. `{"2.6": supported, "3.0": experimental}`. Values: `recommended`, `supported`, `experimental`, `limited`, `unsupported`. A missing line means "not known".
  Keys can also be version ranges ([semver syntax](https://github.com/npm/node-semver#ranges)), so a change does not need one line per release:
  ```yaml
  support:
    "2.6": supported           # the whole 2.6 line ...
    "2.6.2": unsupported       # ... except 2.6.2 (the narrower key wins)
    ">=3.0.0-rc1 <3.0.2": experimental   # lower end included, upper end excluded
    ">=3.0.2 <=3.0.5": supported         # both ends included
  ```
  Ranges may overlap only if one lies completely inside the other. Pre-releases count: `"2.6"`, `"2.6.x"` and hyphen ranges like `"3.0.2 - 3.0.5"` include the release candidates of their lower end (3.0.2-rc1), `">=3.0.2"` does not. In `hardware.json`, `support` holds one status per line (the status of the newest version of the line that a key covers; for entries that only name whole lines nothing changes) so tables stay simple, and `support_ranges` keeps the ranges as written. `lines` lists the release lines.
- `lifecycle`: `active`, `legacy` (works, not for new builds) or `discontinued` (OpenHD dropped it).
- `docs`: path of the matching guide below the docs root of the website, e.g. `/hardware/raspberry`. The website adds the docs version.
- `verified`: `true` once a maintainer has checked every value. Entries imported from the old website start without it; the website shows their numbers as unchecked.
- `sources`: where the values come from.

## Working on it

```sh
npm ci
npm run format   # sorts the keys of every file
npm run check    # schema, references, formatting
npm test
npm run build    # writes dist/
```

See [CONTRIBUTING.md](CONTRIBUTING.md) to add hardware and [TODO.md](TODO.md) for what still needs checking.

## History

The first data (December 2026) was imported from the website's hardware pages (`docs/hardware/*.md`), its `static/data/hardware-configurator.json`, and Igor's device list. Where the configurator and the pages disagreed, the pages won. Values only the configurator had (power, interfaces, latency tier, price range) are kept but not verified.

## License

- **Data and schemas** (`data/`, `schema/`, the published JSON/CSV): [CC BY-SA 4.0](LICENSE-DATA) – credit "OpenHD contributors" and share changes under the same license.
- **Pictures** (`images/`): each entry names the license of its pictures in `images[].license`. Pictures taken over from the website are marked as not yet checked.
- **Scripts** (`scripts/`, `tests/`): [GPL-3.0](LICENSE), like OpenHD.

The published files are meant for programs; the Pages site asks search engines not to index it.
