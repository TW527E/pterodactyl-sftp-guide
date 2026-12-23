// Fails when extension.json, package.json and (on a tag build) the tag disagree on the version.
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const tag = process.argv[2];

const problems = [];
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version)) problems.push(`extension.json version "${manifest.version}" is not semver`);
if (manifest.version !== pkg.version) problems.push(`extension.json (${manifest.version}) and package.json (${pkg.version}) differ`);
if (tag !== undefined && tag !== `v${manifest.version}`) problems.push(`tag ${tag} does not match version ${manifest.version}`);

if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
}
console.log(`version ${manifest.version} ok`);
