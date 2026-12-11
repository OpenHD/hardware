# Adding or correcting hardware

By contributing you agree that your data is published under CC BY-SA 4.0 and code under GPL-3.0 (see README).

Not into Git? [Open an issue](https://github.com/OpenHD/hardware/issues/new?template=hardware.yml) and we add it.

1. Copy a similar file, e.g. `data/wifi/asus-usb-ac56.yaml`, and name it after the new `id`.
2. Fill in what you know. Leave out what you don't – no guesses. Put your evidence in `sources` (OpenHD version you tested, link to a forum post, PR, test report).
3. Run `npm run format && npm run check && npm test`.
4. Open a pull request. CI runs the same checks.

## Rules

- **Exact revisions.** WiFi adapters change chipsets between revisions; name the revision and add `usb_ids` (from `lsusb`) when you can.
- **One status per release line.** Tested with 2.6 only? Set `"2.6"` and leave `"3.0"` out.
- **Don't rename ids.** If a name was wrong, change `name` and keep the old one in `aliases`.
- **Removing hardware:** set `lifecycle: discontinued` and `"<line>": unsupported` instead of deleting the file. Targets are never deleted; set `archived: true`.
- **New targets** (image files) must match the slug CI uploads with, and their manufacturer needs an `imagewriter:` block. The `icon` must be one the ImageWriter has built in.
- **Pictures:** only your own or ones you may share. Put them in `images/<kind>/<id>.<ext>` (webp or jpg, at most ~300 KB, about 1200 px wide) and fill in `source`, `license` and `alt`. CI rejects pictures no entry uses.
- **Prices:** set `price.checked` to the date you looked it up.
