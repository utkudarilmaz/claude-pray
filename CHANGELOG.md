# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.1] - 2026-12-15

### Added

- Setup wizard detects an existing claude-hud statusline and asks whether to show both plugins, replace claude-hud, or keep claude-hud and only save the prayer settings
- Input validation for stdin, config file, and API responses, with protection against prototype pollution and a timeout on API requests
- Preview screenshot in README
- MIT License

### Changed

- `dist/` directory is now committed to repository for direct plugin installation without requiring build step
- Settings are now read from `~/.claude/claude-pray.json` instead of `~/.claude/settings.json`, because Claude Code rejects unknown fields in `settings.json`
- Prayers within 15 minutes now show the time remaining in green (e.g., "in 12m") instead of "NOW"

### Fixed

- Setup command now registers and shows in the slash command menu. Commands are found from the `commands/` folder, the setup file name is lowercase, and the command declares its allowed tools
- Setup API check now follows Aladhan API redirects
- Statusline command now uses the correct plugin cache path (`claude-pray/claude-pray/*/`)
- Setup now chains claude-pray with an existing statusline command instead of overwriting it
- Prayer times cache now persists between statusline renders. The old in-memory cache was lost because each render is a new process, so the Aladhan API was called on every render. Timings are now stored in `~/.claude/claude-pray-cache.json` and refreshed after 30 minutes or when city, country, or method changes. Failed API calls are not cached

## [0.1.0] - 2026-02-06

### Added

- Initial release of claude-pray plugin
- Real-time prayer time display in Claude Code statusline
- Support for 15 calculation methods (ISNA, MWL, Umm Al-Qura, Shia Ithna-Ashari, etc.)
- Countdown timer showing time until next prayer (e.g., "in 1h 23m")
- "NOW" indicator when prayer time is within 15 minutes
- Automatic transition to next day's Fajr after Isha
- Interactive setup command (`/claude-pray:setup`)
- In-memory caching to minimize API calls
- Zero runtime dependencies (uses native Node.js fetch)
- Integration with Aladhan Prayer Times API
