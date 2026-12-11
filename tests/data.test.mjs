import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, assemble, igorView, toCsv, checkReferences } from '../scripts/build.mjs';

const { db, errors } = load();
const hw = assemble(db);
const names = (list) => new Set(list.flatMap((e) => [e.name, ...(e.aliases ?? [])].map((n) => n.toLowerCase())));

test('all data is valid', () => {
  assert.deepEqual(errors, []);
});

test('every Igor device of 2026-12-11 is still a target with the same slug', () => {
  // Slugs are used by CI, Igor and the ImageWriter: removing or renaming one breaks downloads
  const slugs = ['x20', 'x21', 'raspberry-pi-2-4', 'raspberry-cm3-4', 'raspberry-cm0', 'raspberry-pi-5', 'rock5a', 'rock5b', 'rock3a', 'rock3b', 'rock3c',
    'rock-cm3', 'ochin-v1', 'ochin-v2', 'cubie-a7', 'zero3w', 'aura', 'pico', 'lyra', 'orange-pi-zero-3w', 'orange-pi-cm4', 'gcb', 'module-35', 'x86', 'jetson'];
  const have = new Set(hw.targets.map((t) => t.id));
  for (const s of slugs) assert.ok(have.has(s), `target ${s} is missing`);
});

test('every row of the old website tables is in the database', () => {
  // docs/hardware/*.md of the website before the catalog: nothing may get lost
  const legacy = {
    boards: ['Raspberry Pi Compute Module CM4', 'Raspberry Pi 4B', 'Raspberry Pi 3B+', 'Raspberry Pi 3B', 'Raspberry Pi 3B mini', 'Raspberry Pi 3A',
      'Raspberry Pi Compute Module CM3+', 'Raspberry Pi 2B v1.2', 'Raspberry Pi 3A+', 'Raspberry Pi Zero 2', 'Radxa Rock5B', 'Radxa Rock5A', 'Radxa CM3',
      'Core3566', 'Radxa Zero3W', 'Raspberry Pi 1', 'Raspberry Pi CM1', 'Raspberry Pi Zero', 'Raspberry Pi Zero W',
      'Jetson Nano 2GB', 'Jetson Nano 4GB', 'X86 Desktop/Laptop'],
    wifi: ['ALFA AWUS036ACH', 'BLM8812EU', 'ASUS USB-AC56', 'Taobao Card', 'ALFA AWUS1900', 'Tenda U12', 'Cudy AC 1300', 'Aigital AC1200', 'COMFAST 1300Mbps',
      'D-Link DWA-182', 'TP-LINK T3U Plus', 'TP-Link T3U', 'Netgear A6100'],
    cameras: ['SkyMaster HDR', 'SkyVision Pro', 'IMX477M', 'Pi Cam V1 (OV5647)', 'Pi Cam V2 (IMX219)', 'Pi Cam HQ (IMX477)', 'Arducam IMX477 Mini', 'IMX462',
      'Arducam IMX519 MINI', 'Arducam STARVIS IMX290', 'Arducam STARVIS IMX327', 'Arducam STARVIS IMX462', 'VEYE IMX 327E', 'VEYE IMX307', 'Hti-201', 'Hti-301',
      'Infiray T2 search', 'FLIR Boson 320', 'FLIR Boson 640', 'HC100F', 'Geekworn C779', 'Geekworm C790', 'IMX219 (Radxa)', 'Radxa IMX415',
      'Arducam IMX462 B0333 (Radxa)', 'Arducam IMX708 B0310 (Radxa)'],
    antennas: ['PCB Maple leaf', 'Flat Panel FY-05A', 'Planar Antenna', 'Panel IP-G23-F5258-HV', 'Flat Panel Antenna 23dB', 'Biquad Dual Diamond', 'Biquad Yagi Antenna', 'PCB patch array'],
    flight_controllers: ['Speedybee F405 Wing', 'SpeedyBee F405 Mini BLS 35A 20x20 Stack', 'Mateksys F405-WTE', 'Mateksys H743-Wing'],
    fc_firmware: ['INAV', 'ArduPilot', 'PX4', 'Betaflight'],
    chipsets: ['RTL8812AU', 'RTL8814AU', 'RTL8811AU', 'RTL8812BU', 'RTL8812EU'],
  };
  for (const [kind, rows] of Object.entries(legacy)) {
    const have = names(hw[kind]);
    for (const r of rows) assert.ok(have.has(r.toLowerCase()), `${kind}: "${r}" is missing`);
  }
});

test('every overlay of the old camera table is a driver', () => {
  // The docs tables show `driver`; notes are not shown there. IMX462 (Pivariety) listed "2", see TODO.md
  const overlays = {
    'arducam-skymaster-hdr-imx708': 'libcamera_imx708', 'arducam-skyvision-pro-imx519': 'libcamera_imx519', 'arducam-imx477m': 'libcamera_imx477',
    'raspberry-pi-camera-v1': 'MMAL', 'raspberry-pi-camera-v2': 'MMAL', 'raspberry-pi-camera-hq': 'MMAL', 'arducam-imx477-mini': 'libcamera_imx477', 'arducam-imx519-mini': 'libcamera_imx519',
    'arducam-starvis-imx290': 'libcamera_imx290', 'arducam-starvis-imx327': 'libcamera_imx327', 'arducam-starvis-imx462': 'libcamera_imx462',
    'veye-imx327e': 'veye_cam2m',
  };
  const byId = new Map(hw.cameras.map((c) => [c.id, c]));
  for (const [id, driver] of Object.entries(overlays)) assert.equal(byId.get(id)?.driver, driver, id);
});

test('Igor view has the fields of Igor\'s catalog feed', () => {
  const v = igorView(hw);
  assert.ok(v.devices.length >= 25);
  for (const d of v.devices) assert.deepEqual(Object.keys(d).sort(), ['archived', 'boards', 'description', 'icon', 'manufacturer', 'manufacturer_name', 'name', 'position', 'slug'].sort());
  for (const m of v.manufacturers) assert.deepEqual(Object.keys(m).sort(), ['description', 'icon', 'name', 'position', 'slug']);
  const makers = new Set(v.manufacturers.map((m) => m.slug));
  for (const d of v.devices) assert.ok(makers.has(d.manufacturer), `${d.slug}: manufacturer ${d.manufacturer} not in the Igor view`);
});

test('reverse links are filled in', () => {
  assert.ok(hw.targets.find((t) => t.id === 'raspberry-pi-2-4').boards.includes('raspberry-pi-4b'));
  assert.ok(hw.chipsets.find((c) => c.id === 'rtl8812au').adapters.includes('asus-usb-ac56'));
  assert.ok(hw.boards.find((b) => b.id === 'raspberry-pi-4b').cameras.includes('arducam-skymaster-hdr-imx708'));
});

test('broken references are reported', () => {
  const bad = structuredClone(db);
  bad.boards.push({ id: 'ghost', name: 'Ghost', manufacturer: 'nobody', target: 'nowhere' });
  bad.wifi.push({ id: 'ghost-wifi', name: 'G', chipset: 'rtl0000' });
  const e = checkReferences(bad).join('\n');
  assert.match(e, /manufacturer "nobody"/);
  assert.match(e, /target "nowhere"/);
  assert.match(e, /chipset "rtl0000"/);
});

test('CSV quotes separators and defuses formulas', () => {
  const csv = toCsv([{ id: 'a', name: 'x, "y"', tx_power: '=1+1', bands: ['2.4', '5.8'] }]);
  assert.equal(csv, 'id,name,tx_power,bands\na,"x, ""y""","\'=1+1","2.4; 5.8"\n');
});

test('support ranges: exceptions, exclusive ends, one status per line', async () => {
  const { checkSupport, statusAt, supportByLine } = await import('../scripts/versions.mjs');
  const s = { '2.6': 'supported', '2.6.2': 'unsupported', '>=3.0.0-rc1 <3.0.2': 'experimental', '>=3.0.2 <=3.0.5': 'supported' };
  assert.deepEqual(checkSupport(s), []);
  assert.equal(statusAt(s, '2.6.1'), 'supported');
  assert.equal(statusAt(s, '2.6.2'), 'unsupported');
  assert.equal(statusAt(s, '3.0.0-rc1'), 'experimental');
  assert.equal(statusAt(s, '3.0.2'), 'supported');
  assert.equal(statusAt(s, '3.0.6'), undefined);
  assert.deepEqual(supportByLine(s, ['2.6', '3.0']), { '2.6': 'supported', '3.0': 'supported' });
  assert.equal(checkSupport({ '2.6': 'supported', '>=2.6.3 <3.0': 'limited' }).length, 1, 'partial overlap is an error');
  assert.equal(checkSupport({ 'two six': 'supported' }).length, 1);
  assert.deepEqual(supportByLine({ '>2.6.99999': 'supported' }, ['2.6']), { '2.6': 'supported' }, 'no fixed patch ceiling');
  assert.deepEqual(supportByLine({ '>=3.0.0-rc1 <3.0.0-rc3': 'experimental', '3.0.0-rc1': 'unsupported' }, ['3.0']), { '3.0': 'experimental' }, 'interval after a bound counts');
  assert.deepEqual(supportByLine({ '2.6.0 - 2.6.4': 'supported', '>=2.6.5 <2.7': 'unsupported' }, ['2.6']), { '2.6': 'unsupported' });
  assert.deepEqual(supportByLine({ '>3.0.0 <3.0.2-rc1': 'supported' }, ['3.0']), { '3.0': 'supported' }, 'range ending before a prerelease');
  assert.equal(checkSupport({ '3.0': 'supported', '<3.0.0': 'unsupported' }).length, 1, 'overlap only on 3.0 pre-releases is caught');
  assert.deepEqual(checkSupport({ '2.6': 'supported', '2.6.0 - 2.6.3 || 2.6.5': 'limited' }), [], 'split union inside a line');
  assert.equal(checkSupport({ '2.6.0 - 2.6.4 || >=2.6.5-0 <2.7.0-0': 'supported', '2.6': 'limited' }).length, 1, 'same versions written as a union');
  assert.deepEqual(supportByLine({ '0.0': 'unsupported' }), { '0.0': 'unsupported' }, 'whole line 0.0');
  const one = assemble({ ...db, chipsets: [{ id: 'x', name: 'X', support: { '>=2.6.3': 'supported', '2.6.0 - 2.6.2': 'unsupported' } }] });
  assert.deepEqual(one.chipsets[0].support, { '2.6': 'supported', '3.0': 'supported' }, 'open-ended range reaches 3.0');
  assert.ok(one.chipsets[0].support_ranges);
});
