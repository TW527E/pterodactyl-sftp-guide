# SFTP Guide for Pterodactyl Panel 2.0

A Pterodactyl Panel 2.0 extension for nodes whose SFTP port sits behind [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/non-http/). On those nodes the address in the panel's **SFTP Details** card cannot be reached directly, so this extension replaces that card with one that tells people how to connect:

- the `cloudflared access tcp` command for the server's node, copied with one click;
- the local address (`sftp://127.0.0.1:<port>`) and the server's SFTP username;
- download buttons for a ready-made macOS/Linux (`.sh`) or Windows (`.cmd`) script, or for your own files, such as Google Drive links.

The card uses the panel's own components and theme variables, so it looks like the cards around it and follows the active theme. Servers on nodes without a mapping keep the original card, and people without the `file.sftp` permission see nothing, as before.

[繁體中文說明](#繁體中文)

## Requirements

- Pterodactyl Panel 2.0 (extension SDK 2.x).
- For each node, a Cloudflare Access self-hosted application that exposes the node's SFTP port over TCP, for example `sftp-node1.example.com`. Users need [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) on their computer.

## Install

1. Download `sftp-guide-<version>.pteroext` from [Releases](../../releases).
2. In the panel, open **Admin → Extensions → Install** and upload the file. If an older version is installed, choose to replace it.
3. Open the extension's settings and fill in the node mapping.

From the command line: `php artisan p:extension:install sftp-guide-<version>.pteroext --enable`.

## Settings

Every setting is sent to the browser of every signed-in user. Do not put tokens, passwords or anything private in them.

### Nodes

**Node mapping**: one line per node, `node name|Cloudflare Access hostname|local port`.

```
Node 1|sftp-node1.example.com|2022
Node 2|sftp-node2.example.com|2023
```

The node name must match the name in the panel exactly (case included). The local port is the port people's tunnels listen on; using the node's SFTP port keeps it easy to remember.

### Scripts

**Script downloads**

| Value | Effect |
| --- | --- |
| Generated (default) | The extension builds a script with the node and username filled in. A custom link below replaces it for that node and platform. |
| Custom links only | A button appears only where a custom link is set. |
| Off | No download buttons. |

**Custom script links**: one line per node and platform, `node name|macos or windows|https link`.

```
Node 1|windows|https://drive.google.com/file/d/FILE_ID/view?usp=sharing
Node 1|macos|https://files.example.com/sftp-node1.sh
```

Only `https://` links are accepted. Google Drive file links (`/file/d/<id>/…`, `open?id=…`, `uc?id=…`) are turned into direct downloads; the file must be shared as "Anyone with the link".

### Text

**Language**: Automatic (the user's panel language, then their browser language), English or 繁體中文.

Every piece of text on the card has its own field, for example **Text under the tunnel command**. Leave a field empty to use the built-in text for the selected language. Overrides are shown as plain text, never as HTML, and these placeholders are filled in: `{node}`, `{host}`, `{port}`, `{username}`.

## Upgrading from 0.1 or 0.2

0.3.0 replaces the old settings (`nodes`, `show_scripts`) with the ones above. After upgrading, enter the node mapping again, one node per line.

## Troubleshooting

**The settings form still shows the old fields after an upgrade.** The panel replaces the extension's files, but if PHP's opcache is set not to check for changed files (`opcache.validate_timestamps=0`, common in production images), PHP keeps running the old code until it restarts. Restart the panel's PHP process or container, or set `opcache.validate_timestamps=1`.

## Build from source

The SDK is not published to npm; it ships with the panel source. CI builds against the panel release set in `PANEL_REF` in `.github/workflows/ci.yml`.

```bash
git clone https://github.com/pterodactyl/panel.git --branch v2.0.0 --depth 1 .panel
npm pkg set 'devDependencies.@pterodactyl/sdk=file:./.panel/packages/sdk'
npm install
npm run typecheck && npm run lint && npm test
npm run build
npm run pack        # writes build/sftp-guide-<version>.pteroext
```

Inside a panel checkout you can instead place this repository at `extensions/sftp-guide`, where the default SDK path (`file:../../packages/sdk`) already points to the panel's SDK.

## Releases

Set the same version in `extension.json` and `package.json`, then either:

- open **Actions → CI → Run workflow** on `main`, which builds the package and publishes release `v<version>` with the `.pteroext` attached; or
- push a tag `v<version>`, which does the same for that tag.

Every push and pull request runs the typecheck, lint, tests, PHP syntax check, build and packaging; the package is kept as a workflow artifact for 14 days.

## Security notes

- Hostnames, ports and node names are validated in PHP when saved and again in the browser; anything else is ignored.
- Generated scripts quote every value; the Windows script contains ASCII only and strips characters that `cmd` treats specially.
- Custom links must be `https://` without credentials. Text overrides are rendered as text by React.
- The extension adds no routes, database tables or server-side logic beyond its settings.

## License

[MIT](LICENSE). Release packages include the license file.

---

## 繁體中文

這是 Pterodactyl Panel 2.0 的擴充，給 SFTP 埠放在 Cloudflare Access 後面的節點用。這種節點在面板「SFTP Details」卡片上的位址連不到，所以這個擴充把那張卡片換成：

- 這台伺服器所在節點的 `cloudflared access tcp` 指令，點一下複製；
- 隧道開著時的本機位址（`sftp://127.0.0.1:埠`）和 SFTP 帳號；
- 下載按鈕：擴充自動產生已填好的 macOS／Linux（`.sh`）或 Windows（`.cmd`）腳本，或改成你自己的檔案（例如 Google 雲端硬碟連結）。

卡片用的是面板自己的元件和主題變數，樣式和旁邊的卡片一樣。沒有設定的節點維持原生卡片，沒有 `file.sftp` 權限的人照樣看不到。

**安裝**：從 [Releases](../../releases) 下載 `.pteroext`，到 Admin → Extensions → Install 上傳；已經裝過舊版就選取代。

**設定**（所有登入的使用者都讀得到，不要放 token 或私人資料）：

- **Node mapping**：每行一個節點，`節點名稱|Cloudflare Access 主機名稱|本機埠`，節點名稱要和面板上完全一樣。
- **Script downloads**：自動產生（自訂連結優先）、只用自訂連結、關閉。
- **Custom script links**：每行一個，`節點名稱|macos 或 windows|https 連結`。只接受 https；Google 雲端硬碟的檔案連結會自動轉成直接下載，檔案要設成「知道連結的任何人」。
- **Language**：自動（先看面板語言，再看瀏覽器語言）、English、繁體中文。
- **Text** 分頁：卡片上每一段文字都有自己的欄位，例如「Text under the tunnel command」。空白就用內建文字；內容一律當純文字顯示，可用 `{node}`、`{host}`、`{port}`、`{username}`。

**授權**：[MIT](LICENSE)。

**從 0.1／0.2 升級**：0.3.0 換了設定格式，升級後要重新填節點對應，一行一個節點。

**升級後設定還是舊欄位**：PHP 的 opcache 如果設成不檢查檔案變更（`opcache.validate_timestamps=0`），換了擴充檔案後 PHP 仍會跑舊程式，要重啟面板的 PHP（或容器），或把 `opcache.validate_timestamps` 設成 1。
