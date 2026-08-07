# Changelog — Personal AI Browser QA Agent

All notable changes to the **Personal AI Browser QA Agent** project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-08-07 — Version 1.0 Production Release

### Added
- **AI Orchestrator & Intelligent Provider Routing (Sprint 45)**: Capability-driven routing, multi-provider failover chain (`OpenAI -> Claude -> Gemini -> Local`), routing strategies (`smart`, `cost`, `latency`, `health`), and orchestrator diagnostics.
- **Google Gemini Provider Integration (Sprint 44)**: Integrated Google GenAI SDK with JSON mode enforcement (`responseMimeType: 'application/json'`), retry policy, and token statistics tracking.
- **Anthropic Claude Provider Integration (Sprint 43)**: Real Anthropic Claude SDK integration with standardized envelope response structure and prompt template layer.
- **OpenAI Provider Integration (Sprint 42)**: OpenAI SDK integration with token usage tracking, JSON mode enforcement, and 429/5xx retry policy.
- **AI Provider Architecture Foundation (Sprint 41)**: Decoupled provider layer with `IProvider` interface, `ProviderManager`, `LocalProvider`, and schema validation layer.
- **Test Evidence Engine (Sprint 40)**: Non-throwing evidence collector creating `metadata.json`, `screenshot.png`, `dom.html`, console errors, network failures, trace, and video file references.
- **Smart Assertion Engine (Sprint 39)**: Single unified `assert()` interface supporting 13 assertion types with built-in retry loop.
- **Self-Healing Locator Engine (Sprint 38)**: 4-tier element recovery algorithm with confidence scoring (≥ 0.80 threshold).
- **Playwright CLI Capabilities (Sprints 33–37)**:
  - Code Execution Engine (`browser_execute_code`)
  - Element Attribute Inspection (`browser_inspect_attributes`)
  - Screencast Video Recording (`browser_start_video_recording`)
  - Storage State Serialization (`browser_save_storage_state`)
  - ZIP Tracing (`browser_start_tracing`)
- **Execution Reliability Engine (Sprint 32)**: Adaptive wait strategy, transient error retries, and browser state stability.
- **AI Decision & Reasoning Layer (Sprint 31)**: Planner, Reasoner, Validator, and Autonomous AI Workflow Orchestrator.
- **Human-in-the-Loop Engine (Sprint 4 & V2.3A)**: Intervention detector for CAPTCHAs, OTPs, manual logins, and pause/resume primitives.
- **MCP Tool Protocol Layer**: 26 registered tools exposing all browser capabilities to MCP clients.

---

## [0.1.0] - Initial Prototype
- Initial Playwright browser wrapper.
- Basic navigation and DOM inspection.
- Prototype workflow execution.
