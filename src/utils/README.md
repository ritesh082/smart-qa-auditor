# Utilities (`src/utils/`)

## Purpose
The `src/utils/` directory contains helper utilities shared across the repository.

## Key Modules
- **`logger.js`**: Timestamped logging utility that outputs strictly to stderr (reserving stdout for MCP JSON-RPC transport) and writes log lines to `logs/agent.log`.

## Rules
- Keep utility functions pure, modular, and lightweight.
