# Changelog

## 2.0.0-beta.4

### Fixed

- A poll that cannot read the system working mode no longer forgets a known
  temperature override and its checkpoint. HomeKit shows the user targets for
  that poll, and the override continues once the controller reports Auto again.
- A temperature-override checkpoint is restored after a restart when the active
  week-program entry has a hot-water target above 60 °C. The panel allows up to
  65 °C there. Checkpoints that could never be restored are no longer saved.

### Security

- The development dependency `nodemon` now uses a patched `minimatch`
  (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4). The published package is not
  affected, because `minimatch` is not a runtime dependency.

## 2.0.0-beta.3

### Changed

- Node.js 26 is supported and tested alongside Node.js 22 and 24.
- Repeated connection and polling failures are logged once per outage, with the
  recovery logged when updates resume.
- Releases fail unless the GitHub pre-release setting matches the version, so a
  beta cannot be published with the npm `latest` tag.

### Fixed

- Registers first read in 2.0 (inlet-fan output, system working mode, and filter
  counters) no longer stop all HomeKit updates when a controller rejects them or
  reports an unexpected value. Fan speed falls back to the user target, and
  temperatures fall back to user targets when the working mode is unavailable.
- Modbus timeouts and closed connections are logged and reported to HomeKit with
  their reason instead of an empty message.
- A configured device that is missing its name no longer removes its cached
  accessory and the HomeKit rooms, scenes, and automations attached to it.
- Shutting down before the first complete poll after a restart no longer
  discards a recent temperature-override checkpoint.
- The release package check now requires every compiled module and the
  changelog.

## 2.0.0-beta.2

### Fixed

- Constrained the hot-water thermostat to Off and Heat and reject unsupported
  Cool or Auto requests from HomeKit clients.

## 2.0.0-beta.1

### Upgrade notes

- Node.js 22.10 or newer in the Node 22 or Node 24 release lines is required.
- Homebridge 1.8 and 2.x are supported.
- Existing accessory UUIDs and HomeKit service identities are preserved.

### Changed

- Week schedules are now read without copying schedule values into user
  registers. Room and hot-water overrides are tracked independently, and
  recent validated overrides survive short Homebridge restarts.
- Fan speed now reports the controller's effective inlet-fan output, including
  automatic adjustments made for humidity, cooling, or system balancing.
- Fan pause and hot-water pause updates are serialized so concurrent HomeKit
  actions cannot overwrite each other in the shared controller register.
- Filter maintenance is exposed using the controller's time-based inlet and
  outlet filter counters. Invalid counters no longer interrupt unrelated
  polling updates.
- The TypeScript, lint, test, Homebridge, and Node.js toolchain has been
  modernized. The expanded mocked test suite covers protocol conversions,
  reconnects, schedules, overrides, pause behavior, and HomeKit mappings.

### Added

- Read-only CTS 700 diagnostic and settings-inventory commands for hardware
  investigation without controller writes.
- Automated GitHub Release publishing to npm using trusted publishing and
  provenance.
- CI on Node.js 22 and 24, dependency review, CodeQL analysis, Dependabot,
  security policy, contribution guidance, and coding-agent instructions.

### Fixed

- Corrected signed register decoding, temperature limits and scaling, schedule
  boundary handling, Modbus reconnect behavior, and failed-write state
  tracking.
- Improved warnings for connection failures and missing device configuration.
- Repaired README images and replaced the unavailable CTS 700 register-manual
  link with a preserved revision.
- Reduced the published package by excluding development screenshots and other
  repository-only assets.
