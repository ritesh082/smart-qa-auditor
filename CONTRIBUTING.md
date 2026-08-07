# Contributing Guide — Personal AI Browser QA Agent

Thank you for your interest in contributing to the **Personal AI Browser QA Agent**!

---

## 📐 Architecture Principles & Code Standards

1. **Strict Decoupling & Encapsulation**:
   - `BrowserManager` must **never** expose internal Playwright `Page` or `Context` handles.
   - Provider details (SDKs, API keys, JSON mode flags) must remain strictly contained within their respective provider files.
   - `Workflow Engine` communicates strictly with `AIOrchestrator`.

2. **Error Safety & Non-Throwing Invariants**:
   - Evidence collection, assertion execution, and diagnostic reporting must **never** throw unhandled exceptions.
   - Return normalized result envelopes (`{ success, provider, operation, data, error }`).

3. **Memory & Resource Caps**:
   - Always bound in-memory arrays (history, evidence, routing logs) at **100 entries**.

---

## 🧪 Testing Requirements

Before submitting any code changes, ensure all regression test suites pass:

```bash
# Run all 29 regression smoke tests
npm run test:all
```

When adding a new feature or tool:
- Include a dedicated smoke test under `tests/smoke.<feature>.js`.
- Add the test script to `package.json` and append it to the `test:all` execution chain.

---

## 🌿 Branching Strategy & Workflow

1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feature/my-new-feature
   ```
2. Make clean, modular commits following conventional commit guidelines:
   - `feat: add new assertion condition`
   - `fix: handle edge case in locator recovery`
   - `docs: update API reference for new tool`
3. Push to your fork and submit a Pull Request (PR) against `main`.

---

## 📝 Pull Request Checklist

- [ ] All 29 regression tests pass locally (`npm run test:all`).
- [ ] Code follows project ESLint and formatting standards.
- [ ] Documentation is updated in relevant `.md` files.
- [ ] PR description clearly explains the motivation and technical changes.
