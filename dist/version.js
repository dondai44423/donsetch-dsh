/**
 * Version housekeeping: the plugin release version, the donsetch
 * release a fresh install pins for its binary, and a strict semver
 * parser used for update decisions. No deps.
 */
/** Bump together with package.json on plugin releases. */
export const PLUGIN_VERSION = '1.1.5';
/**
 * The donsetch release a fresh plugin install downloads. Auto-update
 * then tracks newer releases per the configured channel; this pin is
 * the floor, not a ceiling. Bump on donsetch patch releases when the
 * plugin wants a newer baseline.
 */
export const PINNED_DONSETCH_VERSION = '5.8.5';
/** Archive digests for the baseline, refreshed by the pin workflow. */
export const PINNED_ARCHIVES = {
    'darwin-arm64': '4292b14e8535d0376a78ea03bb18ddfb3af1c13896585b8bb7512583073bacc7',
    'darwin-x64': '1b1e165500e083d160f65d733d4c31018a297efb2137c7e5455e2ac38acfe52b',
    'linux-arm64': 'f528116559e6629958a411747acc63f93d42545c317adee4286396755ee8c383',
    'linux-x64': 'ead9d3e2ce7e7775df900226699993ab6b8645769057d40e371778b0c0068624',
    'win32-x64': '46aaf4cae7a52a5d270aca2704e444d767e8cc8df038f711cf60d6a10fbffe4a',
};
/** All-numeric characters, base-independent digit check. */
function isDigit(ch) {
    return ch >= '0' && ch <= '9';
}
/**
 * Strict-ish semver: v-prefix allowed, dot-separated numeric core,
 * optional -prerelease.N suffix. Anything else returns null. This is
 * used to gate release tags before we ever trust or install them, so
 * it is intentionally conservative.
 */
export function parseSemver(input) {
    if (typeof input !== 'string')
        return null;
    let s = input.trim();
    if (!s)
        return null;
    if (s.startsWith('v') || s.startsWith('V'))
        s = s.slice(1);
    if (s.length > 64)
        return null;
    const dash = s.indexOf('-');
    let core = s;
    let prerelease = [];
    if (dash !== -1) {
        core = s.slice(0, dash);
        const pre = s.slice(dash + 1);
        if (!pre)
            return null;
        prerelease = pre.split('.').map((p) => p.toLowerCase());
        // Conservative charset: [0-9A-Za-z] per identifier. No dashes,
        // no dots besides separators, nothing that can smuggle control
        // characters into paths we later create from the version.
        if (prerelease.some((p) => p.length === 0 || p.length > 32 || !/^[0-9A-Za-z]+$/.test(p)))
            return null;
    }
    const parts = core.split('.');
    if (parts.length !== 3)
        return null;
    if (parts.some((p) => p.length === 0 || p.length > 9 || ![...p].every(isDigit)))
        return null;
    return {
        major: Number(parts[0]),
        minor: Number(parts[1]),
        patch: Number(parts[2]),
        prerelease,
    };
}
/** A validated tag has exactly one spelling on disk, without GitHub's prefix. */
export function versionString(v) {
    const pre = v.prerelease.length > 0 ? '-' + v.prerelease.join('.') : '';
    return `${v.major}.${v.minor}.${v.patch}${pre}`;
}
export function canonicalVersion(version) {
    const parsed = parseSemver(version);
    if (!parsed)
        throw new Error('donsetch version is not a valid semver');
    return versionString(parsed);
}
function comparePre(a, b) {
    // Release > prerelease.
    if (a.length === 0 && b.length === 0)
        return 0;
    if (a.length === 0)
        return 1;
    if (b.length === 0)
        return -1;
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
        const x = a[i];
        const y = b[i];
        if (x === undefined)
            return -1;
        if (y === undefined)
            return 1;
        if (x === y)
            continue;
        const xn = /^\d+$/.test(x);
        const yn = /^\d+$/.test(y);
        if (xn && yn) {
            const diff = BigInt(x) - BigInt(y);
            if (diff === 0n)
                continue;
            return diff < 0n ? -1 : 1;
        }
        if (xn)
            return -1; // numeric identifiers sort before alphanumeric
        if (yn)
            return 1;
        return x < y ? -1 : 1;
    }
    return 0;
}
/** -1 / 0 / 1. Non-semver inputs compare as "older than everything". */
export function compareSemver(a, b) {
    const pa = parseSemver(a);
    const pb = parseSemver(b);
    if (!pa && !pb)
        return 0;
    if (!pa)
        return -1;
    if (!pb)
        return 1;
    if (pa.major !== pb.major)
        return pa.major < pb.major ? -1 : 1;
    if (pa.minor !== pb.minor)
        return pa.minor < pb.minor ? -1 : 1;
    if (pa.patch !== pb.patch)
        return pa.patch < pb.patch ? -1 : 1;
    return comparePre(pa.prerelease, pb.prerelease);
}
/** True when `candidate` is strictly newer than `current`. */
export function isNewer(candidate, current) {
    return compareSemver(candidate, current) > 0;
}
/** Highest version in a list, by strict semver; null when none parse. */
export function highestVersion(versions) {
    let best = null;
    for (const v of versions) {
        if (parseSemver(v) === null)
            continue;
        if (best === null || isNewer(v, best))
            best = v;
    }
    return best;
}
