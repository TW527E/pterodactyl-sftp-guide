# Changelog

## 0.3.1

- Fix: saving the settings with an empty text field stored null, which the panel rejected as a string, so it sent the card no settings at all and the original SFTP card stayed. Every setting is now normalized before it reaches the browser.
- The settings provider moved to a new class and file (`SftpGuide\SettingsProvider`). On servers whose PHP opcache does not check file changes, replacing 0.2 with 0.3.0 kept running the old provider, so the settings form showed the old fields; a new file is always loaded fresh.
- The node mapping falls back to the 0.1/0.2 `nodes` value when the new setting is missing.

## 0.3.0

- Settings in tabs: one line per node in **Node mapping**, script downloads (generated, custom links only, off) and custom https links per node and platform.
- Google Drive file links become direct downloads.
- Interface text in English and Traditional Chinese, picked from the panel or browser language or fixed in the settings; every string can be overridden as plain text with `{node}`, `{host}`, `{port}` and `{username}` placeholders.
- The generated macOS/Linux script follows the selected language.
- Licensed under MIT; release packages include LICENSE.
- Breaking: the 0.x settings `nodes` and `show_scripts` are replaced; enter the node mapping again after upgrading.

## 0.2.0

- Replaces the panel's SFTP Details card instead of adding a block above the settings page.

## 0.1.0

- First version.
