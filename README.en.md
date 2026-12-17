# Jawab: Web Reading Assistant

[Bahasa Indonesia](README.md) | **English**

Jawab is a Chrome Extension (Manifest V3, vanilla JS/HTML/CSS, no build step) that helps you read web content without switching tabs. Select text or capture part of a page, then ask Jawab to explain, summarize, translate, or extract it. Anything you want to revisit can be saved to a local library.

Jawab started as a tool for reading technical documentation, articles, study material, and error messages while coding, without copying and pasting back and forth into a chatbot. It is designed as a reading assistant that gives explanations, not as a tool for completing exams or graded assignments.

There is no permanent chat, no permanent sidebar, no account, and no telemetry. By default, AI requests run when you press a process button.

Current version: **v0.3.9**.

## Features

- **Select text or code**: explain, summarize, translate, save, or copy without leaving the page.
- **Capture a page region**: take part of a page as an image, preview it, then explain, summarize, translate, extract its text, save it, or download it. Optional automatic answering after capture is available in Settings.
- **Custom questions**: ask something specific about the selected text or image.
- **Follow-up questions**: after the first answer, keep the conversation going in the same panel without selecting again. The snippet/image context and previous answers are carried along.
- **Local library**: save text, code, and image snippets with search, filters, favorites, editing, deletion, copying, downloads, AI reprocessing, and JSON export/import.
- **Bring your own key**: use your own official API key from Google Gemini, OpenAI, or Anthropic Claude. Custom OpenAI-compatible endpoints are also supported for advanced use.
- **Local storage**: snippets stay in your browser. By default, text or images are only sent to your chosen provider when you press an AI process button.

## Tutorial

### 1. Install the extension

Jawab is not on the Chrome Web Store yet, so installation currently uses developer mode:

1. Download `jawab.zip` and extract it to a permanent folder, or clone this repository. Do not delete or move the extracted folder after installing the extension.

   ```bash
   git clone https://github.com/CL4Y0101/bacaai.git
   ```

2. Open `chrome://extensions` in Chrome or `brave://extensions` in Brave.
3. Turn on **Developer mode** in the top right corner.
4. Click **Load unpacked**, then choose the folder that directly contains `manifest.json`.
5. Pin the Jawab icon to the toolbar from the puzzle icon.
6. Refresh any tab that was already open before installation, because the content script is not injected into old tabs.

On macOS, the **Alt** key in shortcuts is **Option**.

To update, overwrite the old folder with the new ZIP contents, click reload on the Jawab card in `chrome://extensions`, then refresh any open tabs.

### 2. Connect an AI provider

1. Right-click the Jawab icon and choose **Options**. Alternatively, open `chrome://extensions`, find Jawab, then open **Details** and **Extension options**.
2. Choose a provider. Jawab defaults to **Custom** with an empty endpoint, so if you do not have your own endpoint, switch to Google Gemini, OpenAI, or Anthropic Claude. To start for free, Google Gemini from Google AI Studio is usually the easiest option because it has a free tier.
3. Enter your own API key. The default model is fine to start with.
4. Click **Simpan** (Save).
5. Click **Tes koneksi (teks)** to make sure the key and text model work.
6. If you want to use region capture, also click **Tes vision (gambar)**. A successful text test does not prove that the model can read images.

Connection tests use the real API, so they may consume provider quota or cost.

### 3. Explain selected text

1. Open an article, documentation page, or anything else you want to read.
2. Select the text or code that is confusing you.
3. Click the **?** button that appears near the selection.
4. Choose **Jelaskan** (Explain), **Ringkas** (Summarize), or **Terjemahkan** (Translate). You can also write your own question, such as "explain this with a simple example" or "which part matters most".
5. Read the result in the small panel. Copy it if needed.
6. Want to ask more? Use the **Tanya lanjut** (follow-up) box under the answer, for example "can you give an example" or "what does that part mean", then press Enter. No need to select again, the context is carried along.

For code, use code mode and enter the language if Jawab does not recognize it, such as `js`, `python`, or `php`.

### 4. Capture part of a page

This is useful for diagrams, tables, error messages, slides, and page content that cannot be selected as text.

1. Click the floating scissors button, click the Jawab toolbar icon, or press `Alt+Shift+S`.
2. Drag a box around the area you want to read.
3. Check the capture preview. If you selected the wrong area, cancel with **ESC** and try again.
4. Choose **Jelaskan** (Explain), **Ringkas** (Summarize), **Terjemahkan** (Translate), or **Ekstrak Teks** (Extract Text). You can also write a custom question about the image.
5. Choose **Simpan** (Save) to put the capture in your library, or **Unduh** (Download) to save it as a JPG file.

This mode requires a model that supports image input (vision). By default, captures are previewed first. In Settings > Capture, enable **Answer questions right after capture** to send each successful capture to your selected provider automatically. This may use quota or incur charges.

### 5. Save and revisit snippets in the Library

1. While the selection panel or capture preview is open, add a title if needed, then click **Simpan** (Save).
2. Open the Library with `Alt+Shift+L` or the link on the Settings page.
3. Search snippets by keyword, filter by type, or mark important ones as favorites.
4. Saved snippets can be edited, copied, downloaded, deleted, or processed again with AI.
5. Use JSON export for backups. JSON import can move your library to another browser.

Saving, searching, editing, copying, and downloading work offline without an API key. Only AI processing buttons use a provider.

### 6. Adjust the appearance

Open Settings, section **Tampilan** (Appearance), if you want to change how Jawab appears on pages:

- The **floating scissors button** can be dragged to a comfortable position, and its position is saved.
- **Scissors button and panel opacity** can be adjusted for visual comfort.

## Supported providers

- **Google Gemini**, API key from Google AI Studio.
- **OpenAI**, API key from platform.openai.com.
- **Anthropic Claude**, API key from console.anthropic.com.
- **Custom**, your own OpenAI-compatible endpoint for advanced use.

Jawab uses official provider API keys or your own endpoint. It does not use ChatGPT, Claude, or Gemini account login, and it does not use unofficial internal APIs.

Gemini returns its answer all at once. OpenAI, Anthropic, and Custom support streaming when the endpoint supports it.

Current default models: OpenAI `gpt-4o-mini`, Anthropic `claude-sonnet-5`, and Gemini `gemini-2.5-flash`. Model names can be edited in Settings.

## Privacy and permissions

- Snippets and images are stored locally in IndexedDB under the extension origin. Jawab has no cloud sync.
- By default, text or images are sent to your chosen provider when you press an AI process button. If automatic answering after capture is enabled, each captured image is sent immediately after a successful capture. This may use quota or incur charges.
- API keys are stored in `chrome.storage.local`. This is not an encrypted vault, so anyone with access to the browser profile can read them. Do not install Jawab with a personal key on a shared computer.
- The `storage` permission is used for settings and appearance preferences, restricted to trusted extension contexts.
- The `activeTab` and `scripting` permissions are used for region capture and content script injection when the extension is activated from the toolbar.
- The `downloads` permission is used to download captured images and JSON backups.
- Permanent host permissions only cover the official Anthropic, OpenAI, and Google APIs. A Custom endpoint asks for its origin permission separately when you save or test its settings.

## Troubleshooting

- **The ? button or scissors button does not appear**: refresh the tab. Tabs opened before installation do not have the Jawab content script yet. Also make sure the folder chosen in Load unpacked directly contains `manifest.json`, not a wrapper folder around it.
- **Screenshot permission is not active**: click the Jawab toolbar icon or use `Alt+Shift+S`. If it still fails, open `chrome://extensions`, click **Details** on Jawab, and set **Site access** to **On all sites**.
- **Connection test fails**: check the API key, model name, provider quota, and internet connection. For a Custom endpoint, also check the base URL and origin permission. The default Custom provider starts empty, so fill in its endpoint or switch providers first.
- **Region capture cannot be processed**: make sure the selected model supports vision, then run **Tes vision (gambar)** in Settings.
- **The extension does not work on a specific page**: system pages such as `chrome://`, `brave://`, the Chrome Web Store, `file://` pages, and the built-in PDF viewer are restricted by Chrome. Jawab does not bypass those restrictions.
- **Capture cancels itself**: the tab, scroll position, zoom, or viewport size changed while capturing. Try again without moving the page.

## Limitations

- AI output can be wrong. Check explanations, summaries, and translations before using them for important decisions.
- Jawab reads the text or region you select. It does not automatically read the whole page.
- API keys and usage costs are the user's responsibility.

## Development

```text
manifest.json      Manifest V3
background.js      Service worker: providers, streaming, capture, message validation
content.js         Text selection, region capture, popup panel
options.html/js    Provider and appearance settings
library.html/js    Local snippet library and export/import
storage.js         IndexedDB layer
defaults.js        Shared non-secret defaults
tests/             Node regression tests with mocks, no real API calls
```

Run the tests:

```bash
node tests/run-tests.js
```

## Status and license

Jawab is currently a personal version and is not yet licensed for public use. For the public open-source version under the MIT license, see [BacaAI](https://github.com/CL4Y0101/bacaai).
