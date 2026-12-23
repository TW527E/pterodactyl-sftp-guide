import { parseLanguage, parseOverrides, type LanguageSetting, type TextOverrides } from './i18n';
import { parseNodes, parseScriptMode, parseScriptUrls, type ScriptMode, type SftpNode } from './lib';

/** The settings, parsed once at setup. */
export interface SftpGuideConfig {
    readonly nodes: readonly SftpNode[];
    readonly scriptMode: ScriptMode;
    readonly scriptUrls: ReadonlyMap<string, string>;
    readonly language: LanguageSetting;
    readonly overrides: TextOverrides;
}

/** Builds the parsed settings from the raw frontend settings; every value falls back to a safe default. */
export function buildConfig(raw: Readonly<Record<string, unknown>>): SftpGuideConfig {
    return {
        // `nodes` is the 0.1/0.2 key; it is only read when the new setting is missing.
        nodes: parseNodes(raw.node_map ?? raw.nodes),
        scriptMode: parseScriptMode(raw.script_mode),
        scriptUrls: parseScriptUrls(raw.script_urls),
        language: parseLanguage(raw.language),
        overrides: parseOverrides(raw),
    };
}

let current: SftpGuideConfig = {
    nodes: [],
    scriptMode: 'generated',
    scriptUrls: new Map(),
    language: 'auto',
    overrides: {},
};

export function setConfig(config: SftpGuideConfig): void {
    current = config;
}

export function getConfig(): SftpGuideConfig {
    return current;
}
