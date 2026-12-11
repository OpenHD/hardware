// Version ranges in `support`.
//
// A key of `support` is a semver range (https://github.com/npm/node-semver#ranges):
//   "2.6"              the whole 2.6 line (= 2.6.x)
//   "2.6.2"            exactly one release
//   ">=2.6.3 <3.0"     from 2.6.3 on, 3.0 excluded
//   "2.6.0 - 2.6.4"    both ends included
//   ">=3.0.0-rc1"      pre-releases count (release candidates sort before the release)
// Keys may overlap only if one lies completely inside the other; then the narrower
// one wins. That is how exceptions are written:
//   "2.6": supported
//   "2.6.2": unsupported      # everything in 2.6 except 2.6.2
import semver from 'semver';

// intersects() is left without includePrerelease: with it, it reports adjacent ranges as overlapping
const OPT = { includePrerelease: true };
const LINE = /^\d+\.\d+$/;

/** Problems with one support map, as strings. */
export function checkSupport(support = {}) {
  const errors = [];
  const keys = Object.keys(support);
  for (const k of keys) if (!semver.validRange(k, OPT)) errors.push(`support: "${k}" is not a version range`);
  const valid = keys.filter((k) => semver.validRange(k, OPT));
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const [a, b] = [valid[i], valid[j]];
      if (!semver.intersects(a, b)) continue;
      const ab = semver.subset(a, b, OPT), ba = semver.subset(b, a, OPT);
      if (ab && ba) errors.push(`support: "${a}" and "${b}" mean the same versions`);
      else if (!ab && !ba) errors.push(`support: "${a}" and "${b}" overlap; one must lie inside the other`);
    }
  }
  return errors;
}

/** Status of one release (e.g. "2.6.3"), or undefined if unknown. The narrowest matching key wins. */
export function statusAt(support = {}, version) {
  const hits = Object.keys(support).filter((k) => semver.satisfies(version, k, OPT));
  const narrowest = hits.find((k) => hits.every((o) => semver.subset(k, o, OPT)));
  return narrowest === undefined ? undefined : support[narrowest];
}

/** Every release line named by any bound of the given ranges, sorted. */
export function linesIn(ranges) {
  const set = new Set();
  for (const r of ranges) {
    if (!semver.validRange(r, OPT)) continue;
    for (const set_ of new semver.Range(r, OPT).set) {
      for (const c of set_) if (c.semver.version) {
        // "<3.0.0-0" is the upper end of 2.x, not part of 3.0
        if (c.operator === '<' && c.semver.patch === 0 && c.semver.prerelease.join('.') === '0') continue;
        set.add(`${c.semver.major}.${c.semver.minor}`);
      }
    }
  }
  return [...set].sort((a, b) => semver.compare(`${a}.0`, `${b}.0`));
}

/**
 * One status per release line, for tables: the status of the newest release of the
 * line that any key covers (the newest release of all if a key is open-ended).
 */
export function supportByLine(support = {}, lines = linesIn(Object.keys(support))) {
  const out = {};
  for (const l of lines) {
    const [maj, min] = l.split('.').map(Number);
    const candidates = [`${l}.99999`];
    for (const k of Object.keys(support)) {
      if (!semver.validRange(k, OPT)) continue;
      for (const set of new semver.Range(k, OPT).set) for (const c of set) {
        const v = c.semver;
        if (!v.version || v.major !== maj || v.minor !== min) continue;
        candidates.push(v.version);
        if (c.operator === '<' && v.patch > 0 && !v.prerelease.length) candidates.push(`${maj}.${min}.${v.patch - 1}`);
      }
    }
    candidates.sort((a, b) => semver.rcompare(a, b));
    for (const v of candidates) {
      const s = statusAt(support, v);
      if (s !== undefined) { out[l] = s; break; }
    }
  }
  return out;
}

/** True if the map uses anything but whole lines, i.e. a table cell would hide detail. */
export const hasRanges = (support = {}) => Object.keys(support).some((k) => !LINE.test(k));
