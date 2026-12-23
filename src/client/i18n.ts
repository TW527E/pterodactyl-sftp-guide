// Interface text. Every string can be overridden from the extension settings; overrides are plain text.

export type Locale = 'en' | 'zh-TW';
export type LanguageSetting = 'auto' | Locale;

export const TEXT_KEYS = [
    'title',
    'commandLabel',
    'commandHelp',
    'scriptsLabel',
    'scriptMacos',
    'scriptWindows',
    'addressLabel',
    'usernameLabel',
    'usernameFallback',
    'passwordNote',
    'launch',
] as const;

export type TextKey = (typeof TEXT_KEYS)[number];
export type TextOverrides = Partial<Record<TextKey, string>>;
/** Values that `{name}` placeholders in any string are replaced with. */
export type TextVars = Partial<Record<'node' | 'host' | 'port' | 'username', string | number>>;

export const STRINGS: Record<Locale, Record<TextKey, string>> = {
    en: {
        title: 'SFTP Details',
        commandLabel: 'Tunnel command',
        commandHelp:
            'Click to copy. Install cloudflared first (Mac: brew install cloudflared, Windows: winget install Cloudflare.cloudflared) and keep the window open while you use SFTP. The first time, a browser opens so you can sign in with a code sent to your email.',
        scriptsLabel: 'Or download a ready-made script:',
        scriptMacos: 'macOS / Linux',
        scriptWindows: 'Windows',
        addressLabel: 'Server address (while the tunnel is open)',
        usernameLabel: 'Username',
        usernameFallback: 'your-panel-username.server-id',
        passwordNote: 'Your SFTP password is your panel password. This node cannot be reached directly; open the tunnel above first.',
        launch: 'Launch SFTP',
    },
    'zh-TW': {
        title: 'SFTP 連線',
        commandLabel: '開隧道指令',
        commandHelp:
            '點一下就會複製。先安裝 cloudflared（Mac：brew install cloudflared，Windows：winget install Cloudflare.cloudflared），執行時視窗要一直開著；第一次會開瀏覽器，用 email 收驗證碼登入。',
        scriptsLabel: '或下載已填好的腳本：',
        scriptMacos: 'macOS / Linux',
        scriptWindows: 'Windows',
        addressLabel: '伺服器位址（隧道開著時）',
        usernameLabel: '帳號',
        usernameFallback: '你的面板帳號.伺服器ID',
        passwordNote: '密碼和登入面板的密碼一樣。這台節點不能直接連，要先開上面的隧道。',
        launch: '開啟 SFTP 軟體',
    },
};

const MAX_OVERRIDE_LENGTH = 1000;

export function parseLanguage(raw: unknown): LanguageSetting {
    return raw === 'en' || raw === 'zh-TW' ? raw : 'auto';
}

function localeOf(tag: unknown): Locale | undefined {
    if (typeof tag !== 'string') return undefined;
    const lower = tag.trim().toLowerCase().replace('_', '-');
    if (lower === 'zh' || lower.startsWith('zh-')) return 'zh-TW';
    if (lower === 'en' || lower.startsWith('en-')) return 'en';
    return undefined;
}

/**
 * The locale to show: the admin's fixed choice, else the panel user's language, else the
 * browser's languages, else English. The panel stores "en" for most users, so a browser
 * language other than English wins over the panel's default.
 */
export function pickLocale(setting: LanguageSetting, userLanguage: unknown, browserLanguages: readonly unknown[] = []): Locale {
    if (setting !== 'auto') return setting;
    const fromUser = localeOf(userLanguage);
    if (fromUser && fromUser !== 'en') return fromUser;
    for (const tag of browserLanguages) {
        const found = localeOf(tag);
        if (found) return found;
    }
    return fromUser ?? 'en';
}

/** Reads `text_<key>` settings into overrides; blank or non-string values fall back to the defaults. */
export function parseOverrides(config: Readonly<Record<string, unknown>>): TextOverrides {
    const out: TextOverrides = {};
    for (const key of TEXT_KEYS) {
        const value = config[`text_${key}`];
        if (typeof value === 'string' && value.trim() !== '') out[key] = value.trim().slice(0, MAX_OVERRIDE_LENGTH);
    }
    return out;
}

/** The text for a key with `{node}`, `{host}`, `{port}` and `{username}` filled in; unknown placeholders stay as written. */
export function translate(key: TextKey, locale: Locale, overrides: TextOverrides, vars: TextVars = {}): string {
    const template = overrides[key] ?? STRINGS[locale][key];
    return template.replace(/\{(node|host|port|username)\}/g, (match, name: keyof TextVars) => {
        const value = vars[name];
        return value === undefined ? match : String(value);
    });
}
