import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STRINGS, TEXT_KEYS, parseLanguage, parseOverrides, pickLocale, translate } from '../src/client/i18n.ts';

describe('strings', () => {
    it('defines every key in every locale', () => {
        for (const locale of Object.keys(STRINGS) as (keyof typeof STRINGS)[]) {
            for (const key of TEXT_KEYS) assert.ok(STRINGS[locale][key].length > 0, `${locale}.${key}`);
        }
    });
});

describe('pickLocale', () => {
    it('uses the fixed setting first', () => {
        assert.equal(pickLocale('zh-TW', 'en', ['en-US']), 'zh-TW');
        assert.equal(pickLocale('en', 'zh_TW', ['zh-TW']), 'en');
    });

    it('follows a non-English panel language, then the browser', () => {
        assert.equal(pickLocale('auto', 'zh_TW', ['en-US']), 'zh-TW');
        assert.equal(pickLocale('auto', 'en', ['zh-Hant-TW', 'en']), 'zh-TW');
        assert.equal(pickLocale('auto', 'en', ['fr-FR', 'en-GB']), 'en');
        assert.equal(pickLocale('auto', undefined, []), 'en');
    });

    it('treats unknown settings as automatic', () => {
        assert.equal(parseLanguage('de'), 'auto');
        assert.equal(parseLanguage('zh-TW'), 'zh-TW');
    });
});

describe('overrides', () => {
    it('uses non-empty text settings only', () => {
        const overrides = parseOverrides({ text_title: '  Files  ', text_launch: '   ', text_unknown: 'x', text_commandLabel: 3 });
        assert.deepEqual(overrides, { title: 'Files' });
    });

    it('caps long overrides', () => {
        assert.equal(parseOverrides({ text_title: 'a'.repeat(5000) }).title?.length, 1000);
    });

    it('fills known placeholders and leaves markup as plain text', () => {
        const text = translate('title', 'en', { title: '<b>{node}</b> on {port} {other}' }, { node: 'Node 1', port: 2022 });
        assert.equal(text, '<b>Node 1</b> on 2022 {other}');
    });

    it('does not treat $ patterns in values specially', () => {
        assert.equal(translate('title', 'en', { title: '{node}' }, { node: '$& $1' }), '$& $1');
    });

    it('falls back to the locale default', () => {
        assert.equal(translate('commandLabel', 'zh-TW', {}), '開隧道指令');
    });
});
