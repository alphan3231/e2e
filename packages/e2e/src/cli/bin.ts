#!/usr/bin/env node
import { unsupportedRuntimeMessage } from '../internal/runtime.ts';
import { packageVersion } from '@e2e-dev/core/lib/internal/package-version';
import { ignoreBrokenPipes } from './broken-pipe.ts';
import type { DoctorReport } from './doctor.ts';

/** Whether `args` ask for `e2e doctor --json`, which a host parses even when the runtime is refused. */
function wantsDoctorJson(args: readonly string[]): boolean {
  return args[0] === 'doctor' && args.includes('--json');
}

ignoreBrokenPipes([process.stdout, process.stderr]);

// Checked before the CLI module loads: that module and its dependencies are
// what an old runtime would fail on, with a stack trace instead of a sentence.
const unsupported = unsupportedRuntimeMessage();
if (unsupported !== undefined) {
  if (wantsDoctorJson(process.argv.slice(2))) {
    const version = packageVersion(import.meta.url, '../../package.json', '0.0.0');
    const report: DoctorReport = { schemaVersion: 'doctor-1', version, ok: false, checks: [{ id: 'node', status: 'fail', message: unsupported }] };
    // Exits once the report is flushed: a host reading a pipe would otherwise get it cut short.
    await new Promise((resolve) => process.stdout.write(`${JSON.stringify(report, null, 2)}\n`, resolve));
  } else {
    process.stderr.write(`${unsupported}\n`);
  }
  process.exit(2);
}

/** Whether `args` are `--version` or `-v` alone, which needs only the package version. */
function wantsVersionOnly(args: readonly string[]): boolean {
  return args.length === 1 && (args[0] === '--version' || args[0] === '-v');
}

// Printing the version needs neither the CLI module nor its command registry,
// telemetry, or update check, so a script that checks it skips loading them.
if (wantsVersionOnly(process.argv.slice(2))) {
  process.stdout.write(`${packageVersion(import.meta.url, '../../package.json', '0.0.0')}\n`);
} else {
  const { main } = await import('./index.ts');
  await main(process.argv);
  const { exitAfterGrace, exitIfStopped } = await import('./run-output.ts');
  await exitIfStopped();
  exitAfterGrace();
}
