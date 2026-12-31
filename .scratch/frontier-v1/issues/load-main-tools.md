---
frontier: ticket
title: The tools most used are loaded at once instead of searched for
kind: build
status: open
triage: ready-for-agent
blocked_by: [held-edges-only]
---

Claude Code defers an MCP server's tools. Each one needed for the first time costs a request, `ToolSearch`, and in a long session every request reads the whole context again. A server can exempt a tool: `_meta: { 'anthropic/alwaysLoad': true }` in its `tools/list` entry (https://code.claude.com/docs/en/mcp.md, per-tool alwaysLoad).

Pilot of `frontier-launch.realistic-benchmark`, a session that opens with about 90,000 tokens, weighted by real use, against stock files. The prototype loads `list_efforts`, `get_tickets`, `update_ticket` and `create_tickets` at once and has the change of `held-edges-only`:

| | Requests | All tokens | Time | Chains |
| --- | --- | --- | --- | --- |
| Opus 5.6, build d27fc8f | 1.46 | 1.48 | 1.10 | 3 |
| Opus 5.6, prototype | 1.22 | 1.23 | 1.07 | 3 |
| Haiku 5.5, build d27fc8f | 1.01 | 0.94 | 0.77 | 8 |
| Haiku 5.5, prototype | 0.95 | 0.89 | 0.76 | 8 |

The four entries are about 2,100 tokens by this repository's measure, and a session that never touches the tracker would carry them too. The handshake already sends some text only where the workspace holds an unfinished Ticket; the same condition fits here.

## Acceptance criteria

- [ ] The four tools carry the key only in a workspace that holds an `open` or `claimed` Ticket
- [ ] What a session pays for it is measured in Claude Code and written down
- [ ] A client that does not know the key behaves as before
