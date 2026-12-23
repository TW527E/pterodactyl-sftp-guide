<?php

declare(strict_types=1);

namespace SftpGuide;

use Pterodactyl\Extensions\ExtensionProvider;
use Pterodactyl\Services\Extensions\ExtensionSettingDefinition;
use Pterodactyl\Services\Extensions\ExtensionSettingsDefinition;

/**
 * Registers the extension's settings. Every setting here is a frontend setting, which the panel
 * sends to every signed-in user, so none of them may hold a secret.
 */
class SettingsProvider extends ExtensionProvider
{
    /** A node name as shown in the panel: no |, ; or line breaks. */
    private const NAME = '[^|;\r\n]{1,64}';

    /** A DNS hostname. */
    private const HOST = '(?=[A-Za-z0-9.-]{1,253}\s*\|)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*';

    /** A TCP port from 1 to 65535. */
    private const PORT = '(?:[1-9]\d{0,3}|[1-5]\d{4}|6[0-4]\d{3}|65[0-4]\d{2}|655[0-2]\d|6553[0-5])';

    /** Interface strings that can be overridden, with the field type used to edit each. */
    private const TEXTS = [
        'title' => ['Card title', 'text'],
        'commandLabel' => ['Tunnel command label', 'text'],
        'commandHelp' => ['Text under the tunnel command', 'textarea'],
        'scriptsLabel' => ['Text before the download buttons', 'text'],
        'scriptMacos' => ['macOS / Linux button', 'text'],
        'scriptWindows' => ['Windows button', 'text'],
        'addressLabel' => ['Server address label', 'text'],
        'usernameLabel' => ['Username label', 'text'],
        'usernameFallback' => ['Username shown when the panel gives none', 'text'],
        'passwordNote' => ['Password note', 'textarea'],
        'launch' => ['Launch button', 'text'],
    ];

    public function boot(): void
    {
        // The panel drops an extension's whole frontend config if one value does not match its
        // declared type, and a cleared field is stored as null, so every value is normalized here.
        $text = static fn (mixed $value): string => is_string($value) ? $value : '';
        $choice = static fn (array $allowed, string $fallback): \Closure => static fn (mixed $value): string => in_array($value, $allowed, true) ? $value : $fallback;
        $lines = static fn (mixed $value): array => is_array($value) ? array_values(array_filter($value, 'is_string')) : [];

        $nodeItem = '/^\s*' . self::NAME . '\s*\|\s*' . self::HOST . '\s*\|\s*' . self::PORT . '\s*$/';
        $scriptItem = '/^\s*' . self::NAME . '\s*\|\s*(?:macos|windows)\s*\|\s*https:\/\/[^\s|]{1,2040}\s*$/i';

        $definitions = [
            ExtensionSettingDefinition::make('node_map', 'node_map', [])
                ->label('Node mapping')
                ->help('One line per node: node name|Cloudflare Access hostname|local port, for example "Node 1|sftp-node1.example.com|2022". The node name must match the panel exactly. Nodes without a line keep the original SFTP card.')
                ->list(['string', 'max:400', 'regex:' . $nodeItem], 50)
                ->normalizeUsing($lines)
                ->tab('Nodes')
                ->frontend()
                ->frontendType('array'),

            ExtensionSettingDefinition::make('script_mode', 'script_mode', 'generated')
                ->label('Script downloads')
                ->help('Generated: the extension builds a script with the values filled in, unless a custom link is set below. Custom links only: show a button only where a link is set. Off: no download buttons.')
                ->field('select', [
                    ['value' => 'generated', 'label' => 'Generated (custom links take priority)'],
                    ['value' => 'custom', 'label' => 'Custom links only'],
                    ['value' => 'off', 'label' => 'Off'],
                ])
                ->normalizeUsing($choice(['generated', 'custom', 'off'], 'generated'))
                ->tab('Scripts')
                ->frontend()
                ->frontendType('string'),

            ExtensionSettingDefinition::make('script_urls', 'script_urls', [])
                ->label('Custom script links')
                ->help('One line per node and platform: node name|macos or windows|https link, for example "Node 1|windows|https://drive.google.com/file/d/FILE_ID/view". Only https links are accepted. Google Drive file links are turned into direct downloads. Every signed-in user can see these links.')
                ->list(['string', 'max:2200', 'regex:' . $scriptItem], 100)
                ->normalizeUsing($lines)
                ->tab('Scripts')
                ->frontend()
                ->frontendType('array'),

            ExtensionSettingDefinition::make('language', 'language', 'auto')
                ->label('Language')
                ->help('Automatic follows the user\'s panel language, then their browser language.')
                ->field('select', [
                    ['value' => 'auto', 'label' => 'Automatic'],
                    ['value' => 'en', 'label' => 'English'],
                    ['value' => 'zh-TW', 'label' => '繁體中文'],
                ])
                ->normalizeUsing($choice(['auto', 'en', 'zh-TW'], 'auto'))
                ->tab('Text')
                ->frontend()
                ->frontendType('string'),
        ];

        foreach (self::TEXTS as $key => [$label, $field]) {
            $definition = ExtensionSettingDefinition::make('text_' . $key, 'text_' . $key, '', ['nullable', 'string', 'max:1000'])
                ->label($label)
                ->help('Leave empty to use the built-in text for the selected language. Shown as plain text in every language; {node}, {host}, {port} and {username} are filled in.')
                ->tab('Text')
                ->normalizeUsing($text)
                ->frontend()
                ->frontendType('string');

            $definitions[] = $field === 'textarea' ? $definition->textarea(1000) : $definition->field('text');
        }

        $this->registerSettings(new ExtensionSettingsDefinition($this->settings(), $definitions));
    }
}
