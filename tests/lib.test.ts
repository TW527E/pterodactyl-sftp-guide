import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    buildCmdScript,
    buildShScript,
    cmdSafe,
    findNode,
    normalizeDownloadUrl,
    parseNodes,
    parseScriptMode,
    parseScriptUrls,
    resolveScript,
    safeSftpUser,
    scriptFileName,
    tunnelCommand,
} from '../src/client/lib.ts';

const node = { name: 'Node 1', host: 'sftp-node1.example.com', port: 2022 };

describe('parseNodes', () => {
    it('reads list items and trims whitespace', () => {
        assert.deepEqual(parseNodes([' Node 1 | sftp-node1.example.com | 2022 ', 'Node 2|sftp-node2.example.com|2023']), [
            node,
            { name: 'Node 2', host: 'sftp-node2.example.com', port: 2023 },
        ]);
    });

    it('accepts the 0.x single-string format', () => {
        assert.deepEqual(parseNodes('Node 1|sftp-node1.example.com|2022;;'), [node]);
    });

    it('skips malformed items', () => {
        const bad = [
            'Node|bad host.example.com|22',
            'Node|-bad.example.com|22',
            'Node|a..b.example.com|22',
            'Node|ok.example.com|0',
            'Node|ok.example.com|65536',
            'Node|ok.example.com|22|extra',
            '|ok.example.com|22',
            'x'.repeat(65) + '|ok.example.com|22',
            'Node|$(touch pwned).example.com|22',
            42,
            null,
        ];
        assert.deepEqual(parseNodes(bad), []);
    });

    it('keeps the first item for a repeated node name', () => {
        assert.equal(parseNodes(['A|first.example.com|1', 'A|second.example.com|2'])[0].host, 'first.example.com');
    });

    it('returns nothing for other types', () => {
        assert.deepEqual(parseNodes(undefined), []);
        assert.deepEqual(parseNodes({}), []);
    });
});

describe('findNode', () => {
    it('matches the exact name, ignoring surrounding whitespace', () => {
        assert.equal(findNode([node], ' Node 1 '), node);
        assert.equal(findNode([node], 'node 1'), undefined);
        assert.equal(findNode([node], 7), undefined);
    });
});

describe('normalizeDownloadUrl', () => {
    it('accepts https links', () => {
        assert.equal(normalizeDownloadUrl(' https://files.example.com/a.sh '), 'https://files.example.com/a.sh');
    });

    it('rejects other schemes, credentials and junk', () => {
        for (const value of ['http://files.example.com/a.sh', 'javascript:alert(1)', 'data:text/html,x', 'https://user:pass@example.com/a', 'https://exa mple.com', '', 'not a url', 5]) {
            assert.equal(normalizeDownloadUrl(value), undefined, String(value));
        }
        assert.equal(normalizeDownloadUrl('https://example.com/' + 'a'.repeat(2100)), undefined);
    });

    it('turns Google Drive file links into direct downloads', () => {
        const direct = 'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOp';
        assert.equal(normalizeDownloadUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing'), direct);
        assert.equal(normalizeDownloadUrl('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp'), direct);
        assert.equal(normalizeDownloadUrl('https://drive.google.com/uc?id=1AbCdEfGhIjKlMnOp&export=download'), direct);
    });

    it('leaves other Drive links alone', () => {
        assert.equal(normalizeDownloadUrl('https://drive.google.com/drive/folders/abc'), 'https://drive.google.com/drive/folders/abc');
    });
});

describe('script links', () => {
    const urls = parseScriptUrls(['Node 1|macos|https://files.example.com/a.sh', 'Node 1|LINUX|https://x.example.com', 'Node 1|windows|http://insecure.example.com/a.cmd']);

    it('keeps only valid items', () => {
        assert.equal(urls.size, 1);
    });

    it('resolves per mode and platform', () => {
        assert.deepEqual(resolveScript('generated', urls, node, 'macos'), { kind: 'url', url: 'https://files.example.com/a.sh' });
        assert.deepEqual(resolveScript('generated', urls, node, 'windows'), { kind: 'generated' });
        assert.equal(resolveScript('custom', urls, node, 'windows'), null);
        assert.equal(resolveScript('off', urls, node, 'macos'), null);
    });

    it('defaults unknown modes to generated', () => {
        assert.equal(parseScriptMode('custom'), 'custom');
        assert.equal(parseScriptMode('weird'), 'generated');
        assert.equal(parseScriptMode(undefined), 'generated');
    });
});

describe('usernames and commands', () => {
    it('accepts panel usernames only', () => {
        assert.equal(safeSftpUser('someone.a1b2c3d4'), 'someone.a1b2c3d4');
        assert.equal(safeSftpUser('a;rm -rf /'), undefined);
        assert.equal(safeSftpUser(''), undefined);
        assert.equal(safeSftpUser(null), undefined);
    });

    it('builds the tunnel command and file names', () => {
        assert.equal(tunnelCommand(node), 'cloudflared access tcp --hostname sftp-node1.example.com --url 127.0.0.1:2022');
        assert.equal(scriptFileName(node, 'macos'), 'sftp-tunnel-sftp-node1.sh');
        assert.equal(scriptFileName(node, 'windows'), 'sftp-tunnel-sftp-node1.cmd');
    });

    it('makes cmd text inert', () => {
        assert.equal(cmdSafe('a&b|c<d>e^f%g"h'), 'a_b_c_d_e_f_g_h');
    });
});

describe('generated scripts', () => {
    const tricky = { name: `It's "Node" $(id) & more`, host: 'sftp-node1.example.com', port: 2022 };

    it('produces valid bash that quotes every value', () => {
        for (const locale of ['en', 'zh-TW'] as const) {
            const dir = mkdtempSync(join(tmpdir(), 'sftp-guide-'));
            const file = join(dir, 'tunnel.sh');
            writeFileSync(file, buildShScript(tricky, 'someone.a1b2c3d4', locale));
            execFileSync('bash', ['-n', file]);
            // Run it with a fake cloudflared that prints its arguments instead of connecting.
            writeFileSync(join(dir, 'cloudflared'), '#!/bin/sh\necho "ARGS:$*"\n', { mode: 0o755 });
            const out = execFileSync('bash', [file], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } }).toString();
            assert.match(out, /ARGS:access tcp --hostname sftp-node1\.example\.com --url 127\.0\.0\.1:2022/);
            assert.ok(out.includes(tricky.name), 'node name printed literally');
            assert.ok(out.includes('someone.a1b2c3d4'));
        }
    });

    it('rejects a node that failed validation', () => {
        assert.throws(() => buildShScript({ ...node, host: 'bad host; rm -rf ~' }, undefined));
        assert.throws(() => buildCmdScript({ ...node, port: 70000 }, undefined));
    });

    it('writes an ASCII-only cmd with CRLF line endings', () => {
        const cmd = buildCmdScript(tricky, undefined);
        assert.ok([...cmd].every((ch) => ch.charCodeAt(0) < 128));
        assert.ok(cmd.includes('\r\n'));
        assert.ok(!cmd.includes('$(id)'));
        assert.ok(cmd.includes('your-panel-username.server-id'));
    });
});
