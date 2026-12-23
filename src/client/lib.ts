// Pure helpers with no SDK or DOM dependency, so they can be unit tested with `node --test`.

export interface SftpNode {
    /** Node name exactly as it appears in the panel. */
    name: string;
    /** Cloudflare Access hostname that fronts the node's SFTP port. */
    host: string;
    /** Local port the tunnel listens on. */
    port: number;
}

export type Platform = 'macos' | 'windows';
export type ScriptMode = 'generated' | 'custom' | 'off';
export type ScriptSource = { kind: 'generated' } | { kind: 'url'; url: string };

export const HOST_RE = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
const NAME_FORBIDDEN_RE = /[|;\r\n]/;
const SFTP_USER_RE = /^[A-Za-z0-9_.-]{1,200}$/;
const MAX_ITEMS = 100;
const MAX_URL_LENGTH = 2048;

function toItems(raw: unknown, legacySeparator: string | null): string[] {
    if (Array.isArray(raw)) return raw.filter((item): item is string => typeof item === 'string').slice(0, MAX_ITEMS);
    if (typeof raw === 'string' && legacySeparator !== null) return raw.split(legacySeparator).slice(0, MAX_ITEMS);
    return [];
}

function parsePort(text: string): number | undefined {
    if (!/^\d{1,5}$/.test(text)) return undefined;
    const port = Number(text);
    return port >= 1 && port <= 65535 ? port : undefined;
}

function validName(name: string): boolean {
    return name !== '' && name.length <= 64 && !NAME_FORBIDDEN_RE.test(name) && !name.includes('\0');
}

/**
 * Parses the "Node mapping" setting: a list of `node name|access hostname|local port` items.
 * A single string with items separated by `;` (the 0.x format) is accepted too.
 * Malformed items are skipped; the first item for a node name wins.
 */
export function parseNodes(raw: unknown): SftpNode[] {
    const out: SftpNode[] = [];
    const seen = new Set<string>();
    for (const item of toItems(raw, ';')) {
        const fields = item.split('|');
        if (fields.length !== 3) continue;
        const name = fields[0].trim();
        const host = fields[1].trim();
        const port = parsePort(fields[2].trim());
        if (!validName(name) || !HOST_RE.test(host) || port === undefined || seen.has(name)) continue;
        seen.add(name);
        out.push({ name, host, port });
    }
    return out;
}

/** Finds the mapping for a panel node name; surrounding whitespace is ignored, case is not. */
export function findNode(nodes: readonly SftpNode[], nodeName: unknown): SftpNode | undefined {
    if (typeof nodeName !== 'string') return undefined;
    const target = nodeName.trim();
    return nodes.find((n) => n.name === target);
}

/**
 * Accepts an https download link and returns the URL to send people to, or undefined.
 * Google Drive file links (`/file/d/<id>/view`, `open?id=<id>`, `uc?id=<id>`) become direct downloads.
 * Anything that is not https, carries credentials or is too long is rejected.
 */
export function normalizeDownloadUrl(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const text = raw.trim();
    if (text === '' || text.length > MAX_URL_LENGTH || /\s/.test(text)) return undefined;
    let url: URL;
    try {
        url = new URL(text);
    } catch {
        return undefined;
    }
    if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.hostname === '') return undefined;

    if (url.hostname === 'drive.google.com') {
        const fromPath = /^\/file\/d\/([A-Za-z0-9_-]{10,200})(?:\/|$)/.exec(url.pathname)?.[1];
        const fromQuery = url.pathname === '/open' || url.pathname === '/uc' ? url.searchParams.get('id') : null;
        const id = fromPath ?? (fromQuery && /^[A-Za-z0-9_-]{10,200}$/.test(fromQuery) ? fromQuery : undefined);
        if (id) return `https://drive.google.com/uc?export=download&id=${id}`;
    }

    return url.href;
}

/**
 * Parses the "Custom script links" setting: a list of `node name|macos or windows|https://...` items.
 * Returns a map keyed by `scriptKey(node, platform)`; invalid items are skipped and the first one wins.
 */
export function parseScriptUrls(raw: unknown): Map<string, string> {
    const out = new Map<string, string>();
    for (const item of toItems(raw, null)) {
        const first = item.indexOf('|');
        const second = first < 0 ? -1 : item.indexOf('|', first + 1);
        if (second < 0) continue;
        const name = item.slice(0, first).trim();
        const platform = item.slice(first + 1, second).trim().toLowerCase();
        const url = normalizeDownloadUrl(item.slice(second + 1));
        if (!validName(name) || (platform !== 'macos' && platform !== 'windows') || !url) continue;
        const key = scriptKey(name, platform);
        if (!out.has(key)) out.set(key, url);
    }
    return out;
}

export function scriptKey(nodeName: string, platform: Platform): string {
    return JSON.stringify([nodeName, platform]);
}

export function parseScriptMode(raw: unknown): ScriptMode {
    return raw === 'custom' || raw === 'off' ? raw : 'generated';
}

/**
 * What the download button for a platform should do: a custom link wins, otherwise the generated
 * script in "generated" mode. `null` hides the button.
 */
export function resolveScript(mode: ScriptMode, urls: ReadonlyMap<string, string>, node: SftpNode, platform: Platform): ScriptSource | null {
    if (mode === 'off') return null;
    const url = urls.get(scriptKey(node.name, platform));
    if (url) return { kind: 'url', url };
    return mode === 'generated' ? { kind: 'generated' } : null;
}

/** The SFTP username the panel reports (`user.serverid`); anything unusual is kept out of scripts. */
export function safeSftpUser(value: unknown): string | undefined {
    return typeof value === 'string' && SFTP_USER_RE.test(value) ? value : undefined;
}

export function tunnelCommand(node: SftpNode): string {
    return `cloudflared access tcp --hostname ${node.host} --url 127.0.0.1:${node.port}`;
}

/** Single-quoted bash string. */
function shQuote(value: string): string {
    return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Keeps only characters that are inert in a cmd `echo` line. */
export function cmdSafe(value: string): string {
    return value.replace(/[^A-Za-z0-9 ._:-]/g, '_');
}

const SH_TEXT = {
    en: {
        header: 'Opens an SFTP tunnel to a Pterodactyl node through Cloudflare Access (macOS / Linux).',
        usage: 'Usage: chmod +x this file, then run it. Keep the window open while you use SFTP; press Ctrl+C to close the tunnel.',
        missing: 'cloudflared was not found. Install it first:',
        busy: 'Local port $PORT is already in use. Is this tunnel already open?',
        connecting: 'Connecting to node "{node}" through {host}',
        browser: 'The first time (or when the login expires) a browser window opens: sign in to Cloudflare Access.',
        fill: 'Once the tunnel is up, use these in your SFTP client:',
        host: 'Host:     ',
        port: 'Port:     ',
        protocol: 'Protocol: ',
        username: 'Username: ',
        password: 'Password: your panel password',
        keepOpen: 'Keep this window open while you use SFTP; press Ctrl+C to close the tunnel.',
        userHint: 'your-panel-username.server-id',
    },
    'zh-TW': {
        header: '透過 Cloudflare Access 開 Pterodactyl 節點的 SFTP 隧道（macOS / Linux 用）。',
        usage: '用法：chmod +x 這個檔案再執行。使用 SFTP 期間視窗要一直開著，按 Ctrl+C 關閉隧道。',
        missing: '找不到 cloudflared，請先安裝：',
        busy: '本機的 $PORT 埠已經被佔用，是不是已經開過這個隧道了？',
        connecting: '正在透過 {host} 連線到節點「{node}」',
        browser: '第一次使用（或登入過期）時會開瀏覽器，請登入 Cloudflare Access。',
        fill: '隧道建立後，在 SFTP 軟體填入：',
        host: '主機：',
        port: '埠：  ',
        protocol: '協定：',
        username: '帳號：',
        password: '密碼：你的面板密碼',
        keepOpen: '使用期間請保持這個視窗開著，按 Ctrl+C 關閉隧道。',
        userHint: '你的面板帳號.伺服器ID',
    },
} as const;

export type ScriptLocale = keyof typeof SH_TEXT;

/** A bash script for macOS and Linux with every value quoted. Throws on a host that failed validation. */
export function buildShScript(node: SftpNode, sftpUser: string | undefined, locale: ScriptLocale = 'en'): string {
    if (!HOST_RE.test(node.host) || !Number.isInteger(node.port) || node.port < 1 || node.port > 65535) throw new Error('invalid node');
    const t = SH_TEXT[locale];
    const user = sftpUser !== undefined && SFTP_USER_RE.test(sftpUser) ? sftpUser : t.userHint;
    const connecting = t.connecting.replace(/\{(node|host)\}/g, (_, key: string) => (key === 'node' ? node.name : node.host));
    return `#!/usr/bin/env bash
# ${t.header}
# ${t.usage}

set -euo pipefail

HOST=${shQuote(node.host)}
PORT=${node.port}
SFTP_USER=${shQuote(user)}

if ! command -v cloudflared >/dev/null 2>&1; then
  echo ${shQuote(t.missing)}
  echo "  macOS:  brew install cloudflared"
  echo "  Linux:  https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/"
  exit 1
fi

if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "${t.busy}"
  exit 1
fi

echo
echo ${shQuote(connecting)}
echo ${shQuote(t.browser)}
echo
echo ${shQuote(t.fill)}
echo ${shQuote(`  ${t.host}127.0.0.1`)}
echo "  ${t.port}$PORT"
echo ${shQuote(`  ${t.protocol}SFTP`)}
echo "  ${t.username}$SFTP_USER"
echo ${shQuote(`  ${t.password}`)}
echo
echo ${shQuote(t.keepOpen)}
echo

exec cloudflared access tcp --hostname "$HOST" --url "127.0.0.1:$PORT"
`;
}

/** A Windows .cmd that needs no PowerShell. ASCII only, so it reads the same in every code page. */
export function buildCmdScript(node: SftpNode, sftpUser: string | undefined): string {
    if (!HOST_RE.test(node.host) || !Number.isInteger(node.port) || node.port < 1 || node.port > 65535) throw new Error('invalid node');
    const user = sftpUser !== undefined && SFTP_USER_RE.test(sftpUser) ? sftpUser : 'your-panel-username.server-id';
    const lines = [
        '@echo off',
        'rem Opens an SFTP tunnel to a Pterodactyl node through Cloudflare Access.',
        'rem Double-click to run. Keep this window open while you use SFTP. Press Ctrl+C to close.',
        'setlocal',
        `set "HOST=${node.host}"`,
        `set "PORT=${node.port}"`,
        'where cloudflared >nul 2>&1',
        'if errorlevel 1 (',
        '  echo cloudflared was not found. Install it first:',
        '  echo   winget install --id Cloudflare.cloudflared',
        '  echo Then open a new window and run this file again.',
        '  pause',
        '  exit /b 1',
        ')',
        'netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul 2>&1',
        'if not errorlevel 1 (',
        '  echo Local port %PORT% is already in use. Is this tunnel already open?',
        '  pause',
        '  exit /b 1',
        ')',
        'echo.',
        `echo Connecting to node "${cmdSafe(node.name)}" through %HOST%`,
        'echo The first time (or when the login expires) a browser window opens.',
        'echo Sign in to Cloudflare Access there.',
        'echo.',
        'echo Once the tunnel is up, use these in WinSCP or FileZilla:',
        'echo   Host:      127.0.0.1',
        'echo   Port:      %PORT%',
        'echo   Protocol:  SFTP',
        `echo   Username:  ${user}`,
        'echo   Password:  your panel password',
        'echo.',
        'cloudflared access tcp --hostname %HOST% --url 127.0.0.1:%PORT%',
        'echo.',
        'echo Tunnel closed.',
        'pause',
        '',
    ];
    return lines.join('\r\n');
}

export function scriptFileName(node: SftpNode, platform: Platform): string {
    const slug = node.host.split('.')[0].replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) || 'node';
    return `sftp-tunnel-${slug}.${platform === 'macos' ? 'sh' : 'cmd'}`;
}
