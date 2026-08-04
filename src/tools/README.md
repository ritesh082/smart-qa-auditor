# MCP Tools Registry (`src/tools/`)

## Purpose
The `src/tools/` directory contains all Model Context Protocol (MCP) tool registrations. Each file exposes a specific browser tool schema and handler via `@modelcontextprotocol/sdk`.

## Registered Tools
- `browser.open.js`: Open browser instance.
- `browser.goto.js`: Navigate page URL.
- `browser.find.js`: Fast element lookup by Stable ID.
- `browser.click.js`: Click element by Stable ID.
- `browser.type.js`: Type text into input by Stable ID.
- `browser.read.js`: Capture page DOM snapshot.
- `browser.wait.js`: Delay or load state wait.
- `browser.askHuman.js`: Pause workflow and prompt human.
- `browser.resume.js`: Resume paused workflow.
- `browser.upload.js`: Upload file to `<input type="file">`.
- `browser.download.js`: Wait for download and save file.
- `index.js`: Tool registry importing and initializing all tools on the MCP server instance.

## Rules & Constraints
- **One Tool Per File**: Each tool resides in its own single-responsibility module (`browser.<action>.js`).
- **Input Validation**: Use Zod schemas for strict input parameter validation.
- **Structured Output**: Tools return structured JSON payload wrappers without throwing raw unhandled exceptions.
