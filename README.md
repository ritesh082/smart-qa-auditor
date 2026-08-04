# Browser Agent MCP Server

An AI-powered browser automation agent built with [Playwright](https://playwright.dev/) and the [Model Context Protocol (MCP) SDK](https://github.com/modelcontextprotocol/typescript-sdk).

## Project Structure

```
browser-agent/
├── src/
│   ├── mcp-server/
│   │   └── server.js        # MCP server entry point
│   ├── browser/
│   │   └── browserManager.js # Playwright browser lifecycle
│   ├── tools/
│   │   └── index.js         # Browser tool registry (placeholder)
│   └── utils/
│       └── logger.js        # File + console logger
├── logs/                    # Runtime log files
├── screenshots/             # Captured screenshots
├── .env                     # Environment variables (local only)
├── package.json
└── README.md
```

## Prerequisites

- Node.js 18+
- Playwright browsers installed

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Install Playwright browsers:
   ```bash
   npx playwright install chromium
   ```

3. Copy and configure environment variables:
   ```bash
   copy .env.example .env
   ```

## Running the MCP Server

```bash
npm start
```

The server communicates over **stdio** so it can be plugged into any MCP-compatible client (e.g. Claude Desktop, Cursor, VS Code extension).

## Environment Variables

| Variable           | Default | Description                          |
|--------------------|---------|--------------------------------------|
| `BROWSER_HEADLESS` | `true`  | Set to `false` to run with a visible browser window |

## Adding Browser Tools

1. Create a new file in `src/tools/`, e.g. `navigateTool.js`.
2. Export a `register(server)` function that calls `server.tool(...)`.
3. Import and call it from `src/tools/index.js`.
4. Register it in `src/mcp-server/server.js`.

## License

ISC
