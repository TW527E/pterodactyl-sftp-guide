import type { CSSProperties } from 'react';
import { Button, Card, CopyOnClick, Input, Label, LinkButton, useCurrentServerRequired, useCurrentUser, type ViewProps } from '@pterodactyl/sdk';
import { getConfig } from './config';
import { pickLocale, translate, type TextKey } from './i18n';
import {
    buildCmdScript,
    buildShScript,
    findNode,
    resolveScript,
    safeSftpUser,
    scriptFileName,
    tunnelCommand,
    type Platform,
    type SftpNode,
} from './lib';

// Only panel components and theme variables, no stylesheet of its own, so the card matches the
// native ones and follows the active theme.
const space = (n: number) => `calc(var(--spacing) * ${n})`;
const field: CSSProperties = { marginTop: space(6) };
const help: CSSProperties = { marginTop: space(2), fontSize: '0.75rem', lineHeight: 1.5, color: 'var(--muted-foreground)', whiteSpace: 'pre-line' };
const scripts: CSSProperties = { marginTop: space(3), display: 'flex', alignItems: 'center', gap: space(2), flexWrap: 'wrap' };
const footer: CSSProperties = { marginTop: space(6), display: 'flex', alignItems: 'center', gap: space(4), flexWrap: 'wrap' };
const note: CSSProperties = { flex: '1 1 14rem', borderLeft: '4px solid var(--accent)', padding: space(3) };
const noteText: CSSProperties = { margin: 0, fontSize: '0.75rem', lineHeight: 1.5, color: 'var(--foreground)', whiteSpace: 'pre-line' };

function download(fileName: string, content: string, mime: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ScriptButton({ node, platform, sftpUser, label, locale }: { node: SftpNode; platform: Platform; sftpUser: string | undefined; label: string; locale: 'en' | 'zh-TW' }) {
    const { scriptMode, scriptUrls } = getConfig();
    const source = resolveScript(scriptMode, scriptUrls, node, platform);
    if (!source) return null;

    if (source.kind === 'url') {
        return (
            <LinkButton href={source.url} target='_blank' rel='noopener noreferrer' size='xsmall' color='grey' isSecondary>
                {label}
            </LinkButton>
        );
    }

    const onClick =
        platform === 'macos'
            ? () => download(scriptFileName(node, platform), buildShScript(node, sftpUser, locale), 'text/x-shellscript')
            : () => download(scriptFileName(node, platform), buildCmdScript(node, sftpUser), 'application/octet-stream');

    return (
        <Button.Text size='xsmall' isSecondary onClick={onClick}>
            {label}
        </Button.Text>
    );
}

/**
 * Replaces the panel's "SFTP Details" card. For a node with a Cloudflare Access mapping it shows the
 * tunnel command and the local address; for any other node it renders the card below it unchanged.
 */
export default function SftpDetails({ model, Default, className }: ViewProps<'server.sftp'>) {
    const server = useCurrentServerRequired();
    const user = useCurrentUser();
    const config = getConfig();
    const node = findNode(config.nodes, server.attributes?.node);

    if (!model.allowed) return null;
    if (!node) return <Default />;

    const browserLanguages = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
    const locale = pickLocale(config.language, user?.language, browserLanguages);
    const sftpUser = safeSftpUser(model.username);
    const vars = { node: node.name, host: node.host, port: node.port, username: sftpUser ?? '' };
    const t = (key: TextKey) => translate(key, locale, config.overrides, vars);

    const command = tunnelCommand(node);
    const address = `sftp://127.0.0.1:${node.port}`;
    const macos = <ScriptButton node={node} platform='macos' sftpUser={sftpUser} label={t('scriptMacos')} locale={locale} />;
    const windows = <ScriptButton node={node} platform='windows' sftpUser={sftpUser} label={t('scriptWindows')} locale={locale} />;
    const hasScripts = resolveScriptsVisible(node);

    return (
        <Card title={t('title')} className={className}>
            <div>
                <Label>{t('commandLabel')}</Label>
                <CopyOnClick text={command}>
                    <Input type='text' value={command} readOnly title={command} aria-label={t('commandLabel')} />
                </CopyOnClick>
                <p style={help}>{t('commandHelp')}</p>
                {hasScripts && (
                    <div style={scripts}>
                        <span style={{ ...help, marginTop: 0 }}>{t('scriptsLabel')}</span>
                        {macos}
                        {windows}
                    </div>
                )}
            </div>
            <div style={field}>
                <Label>{t('addressLabel')}</Label>
                <CopyOnClick text={address}>
                    <Input type='text' value={address} readOnly aria-label={t('addressLabel')} />
                </CopyOnClick>
            </div>
            <div style={field}>
                <Label>{t('usernameLabel')}</Label>
                <CopyOnClick text={sftpUser ?? ''}>
                    <Input type='text' value={sftpUser ?? t('usernameFallback')} readOnly aria-label={t('usernameLabel')} />
                </CopyOnClick>
            </div>
            <div style={footer}>
                <div style={note}>
                    <p style={noteText}>{t('passwordNote')}</p>
                </div>
                {sftpUser && (
                    <LinkButton href={`sftp://${sftpUser}@127.0.0.1:${node.port}`} color='grey' isSecondary>
                        {t('launch')}
                    </LinkButton>
                )}
            </div>
        </Card>
    );
}

function resolveScriptsVisible(node: SftpNode): boolean {
    const { scriptMode, scriptUrls } = getConfig();
    return resolveScript(scriptMode, scriptUrls, node, 'macos') !== null || resolveScript(scriptMode, scriptUrls, node, 'windows') !== null;
}
