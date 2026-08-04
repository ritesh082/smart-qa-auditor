# Model Context Protocol (MCP) Integration Reference

`browser-agent` implements a Model Context Protocol (MCP) server over Standard I/O (Stdio), exposing browser automation capabilities to MCP-compatible client hosts.

---

## Currently Implemented MCP Tools

The server registers 11 tools with the MCP protocol via `@modelcontextprotocol/sdk`:

| Tool Name | Input Parameters | Description |
|---|---|---|
| `browser.open` | `{ url?: string, headless?: boolean }` | Launches Chromium browser instance and opens initial URL. |
| `browser.goto` | `{ url: string }` | Navigates active page to target URL. |
| `browser.read` | `{}` | Evaluates page DOM, builds structured snapshot, and assigns Stable IDs (`BTN_001`, `INPUT_001`). |
| `browser.find` | `{ id: string }` | Verifies visibility and enabled status of element by Stable ID in cached Element Map. |
| `browser.click` | `{ id: string }` | Scrolls to element, clicks with up to 2 retries, and waits for navigation settlement. |
| `browser.type` | `{ id: string, text: string }` | Scrolls to input, clears value, and fills using Playwright `fill()`. |
| `browser.wait` | `{ ms?: number, loadState?: string, navigation?: boolean, timeout?: number }` | Waits for fixed duration, navigation, or DOM load state. |
| `browser.askHuman` | `{ reason: string, question: string }` | Pauses workflow, emits buzzer bell, captures screenshot, and prompts human operator. |
| `browser.resume` | `{}` | Resumes paused workflow state. |
| `browser.upload` | `{ id: string, filePath: string }` | Uploads local file to `<input type="file">` element by Stable ID. |
| `browser.download` | `{ timeout?: number }` | Waits for browser file download event and saves file into `downloads/` directory. |

---

## Protocol Communication

- **Transport**: Standard Input/Output (`stdio`) JSON-RPC via `StdiServerTransport`.
- **Response Format**: All tools return structured MCP text content containing JSON payloads:
  ```json
  {
    "content": [
      {
        "type": "text",
        "text": "{\n  \"success\": true,\n  \"message\": \"...\"\n}"
      }
    ]
  }
  ```

---

## Connecting an MCP Client

To connect an MCP client host (such as Claude Desktop or custom MCP client integration):

### Configuration (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "browser-agent": {
      "command": "node",
      "args": ["d:/browser-agent/src/index.js"],
      "env": {
        "BROWSER_HEADLESS": "true"
      }
    }
  }
}
```

---

## Roadmap & Planned Features (v2.0)
> [!NOTE]
> **Planned / Future Capability**:
> Autonomous LLM decision loops, automatic prompt-to-workflow translation, and direct multi-agent planning integrations are part of the Version 2.0 roadmap. Core v1.0 provides the robust execution and MCP tool layer.
