# Source Directory

This directory contains the TypeScript source code for the claude-pray plugin.

## Files

- `index.ts` - Entry point that orchestrates stdin → config → render → stdout
- `stdin.ts` - Parses JSON input from Claude Code via stdin
- `config.ts` - Reads settings from ~/.claude/claude-pray.json
- `prayer-times.ts` - Fetches and calculates prayer times from Aladhan API
- `cache.ts` - Reads and writes the prayer times cache in ~/.claude/claude-pray-cache.json (30 minute TTL)
- `validation.ts` - Safe JSON parsing and schema validators
- `types.ts` - TypeScript interfaces, types, and constants

## Subdirectories

- `render/` - Output rendering and formatting logic
