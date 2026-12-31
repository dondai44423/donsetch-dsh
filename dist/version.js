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
export const PINNED_DONSETCH_VERSION = '5.9.3';
/** Archive digests for the baseline, refreshed by the pin workflow. */
export const PINNED_ARCHIVES = {
    'darwin-arm64': '5f8850a440ac206a0f5339a8666578a509052f0e4e6947a01f03e211289dbd0d',
    'darwin-x64': 'c34978652755132f237fe6c64577417209b0fdbc6a4300117b847f4d16ea397d',
    'linux-arm64': 'b13529c7d9933ca72004b41ab2afaf1f2898a9548cf3ac49b9c794ecf6b8a733',
    'linux-x64': '1aaa4e51aa8dcf37baddd973db926736fcf366554884edd62067a9edc0b66bc3',
    'win32-x64': 'd337d75aae4a3a26920e7ba879073f5853a4ad218de887b39a0c8a2ab467abe9',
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
