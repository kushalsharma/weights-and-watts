// Launches an isolated headless Chrome (own profile, own port) with GPU access.
import puppeteer from 'puppeteer-core';
import { mkdtempSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
export async function launch({ width = 1920, height = 1080 } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'sandbox-chrome-'));
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || execSync('command -v google-chrome || command -v chromium', { encoding: 'utf8' }).trim(), headless: true, userDataDir: dir, defaultViewport: { width, height },
    ignoreDefaultArgs: ['--mute-audio'],
    args: ['--use-gl=angle', '--use-angle=gl-egl', '--ozone-platform=headless', '--ignore-gpu-blocklist', '--no-first-run', '--autoplay-policy=no-user-gesture-required',
      `--window-size=${width},${height}`, '--disable-extensions', '--disable-background-networking', '--password-store=basic', '--mute-audio'],
  });
  browser.on('disconnected', () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* temp dir */ } });
  return browser;
}
