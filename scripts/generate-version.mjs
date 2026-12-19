#!/usr/bin/env node
/**
 * Generates the FleetMan deploy version string:
 *   v{major}.{minor}.{YYMMDD}{hexIteration}
 *
 * Example: v0.8.261218a
 *   - major.minor: read from root package.json ("0.8.0" -> "0.8")
 *   - YYMMDD: current date in America/Montevideo (UTC-3)
 *   - hexIteration: 1-indexed daily deploy counter in lowercase hex (1..9, a..f, 10..),
 *     counted via the GitHub Actions REST API for the current workflow on the target branch.
 *
 * Fallbacks:
 *   - Pull request previews: v{major}.{minor}.{YYMMDD}-pr{number}
 *   - Local execution (no GITHUB_ACTIONS / GITHUB_TOKEN): v{major}.{minor}.{YYMMDD}-local
 *   - GitHub API failure: v{major}.{minor}.{YYMMDD}-{shortSha}
 *
 * Usage:
 *   node scripts/generate-version.mjs --workflow gcp-frontend-pipeline.yml
 *   (Also reads WORKFLOW_FILE, GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_REF_NAME,
 *    GITHUB_RUN_ID, GITHUB_EVENT_NAME, GITHUB_SHA, PR_NUMBER from env.)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TIME_ZONE = 'America/Montevideo';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function getMajorMinor() {
  const pkgPath = path.join(ROOT_DIR, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const raw = String(pkg.version || '0.0.0');
  const [major = '0', minor = '0'] = raw.split('.');
  return `${major}.${minor}`;
}

/**
 * Formats a Date into YYYY-MM-DD in America/Montevideo timezone.
 */
function formatLocalYmd(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '0000';
  const month = parts.find((p) => p.type === 'month')?.value ?? '00';
  const day = parts.find((p) => p.type === 'day')?.value ?? '00';
  return `${year}-${month}-${day}`;
}

function toYyMmDd(ymd) {
  const [year, month, day] = ymd.split('-');
  return `${year.slice(-2)}${month}${day}`;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--workflow' && argv[i + 1]) {
      args.workflow = argv[++i];
    } else if (argv[i] === '--branch' && argv[i + 1]) {
      args.branch = argv[++i];
    }
  }
  return args;
}

/**
 * Counts how many deploy runs (push or workflow_dispatch) for the given workflow
 * and branch have occurred today in America/Montevideo up to and including the current run.
 */
async function countDailyWorkflowRuns({ token, repo, workflowFile, branch, currentRunId, todayYmd }) {
  // Query starting 24h before today's UTC date to safely include late-night Montevideo runs (UTC-3)
  const queryStart = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const url = new URL(
    `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/runs`
  );
  url.searchParams.set('branch', branch);
  url.searchParams.set('per_page', '100');
  url.searchParams.set('created', `>=${queryStart}`);

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'fleetman-version-generator',
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API responded with HTTP ${response.status}`);
  }

  const payload = await response.json();
  const runs = Array.isArray(payload.workflow_runs) ? payload.workflow_runs : [];

  const currentIdNum = currentRunId ? Number(currentRunId) : null;

  const todaysDeployRuns = runs.filter((run) => {
    if (!run?.created_at) return false;
    const isDeployEvent = run.event === 'push' || run.event === 'workflow_dispatch';
    if (!isDeployEvent) return false;
    if (run.conclusion === 'skipped') return false;
    const runYmd = formatLocalYmd(new Date(run.created_at));
    if (runYmd !== todayYmd) return false;
    if (currentIdNum && Number(run.id) > currentIdNum) return false;
    return true;
  });

  // Ensure the current run itself is always counted even if GitHub API lags slightly
  const includesCurrent =
    currentIdNum !== null && todaysDeployRuns.some((run) => Number(run.id) === currentIdNum);
  const count = todaysDeployRuns.length + (currentIdNum && !includesCurrent ? 1 : 0);

  return Math.max(1, count);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const majorMinor = getMajorMinor();
  const now = new Date();
  const todayYmd = formatLocalYmd(now);
  const yymmdd = toYyMmDd(todayYmd);

  const isCi = Boolean(process.env.GITHUB_ACTIONS);
  const eventName = process.env.GITHUB_EVENT_NAME || '';
  const prNumber = process.env.PR_NUMBER || '';

  // PR preview builds get an explicit PR suffix and do not affect dev's daily counter
  if (isCi && eventName === 'pull_request' && prNumber) {
    process.stdout.write(`v${majorMinor}.${yymmdd}-pr${prNumber}\n`);
    return;
  }

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  const workflowFile = args.workflow || process.env.WORKFLOW_FILE;
  const branch = args.branch || process.env.GITHUB_REF_NAME || 'dev';
  const currentRunId = process.env.GITHUB_RUN_ID;

  if (!isCi || !token || !repo || !workflowFile) {
    process.stdout.write(`v${majorMinor}.${yymmdd}-local\n`);
    return;
  }

  try {
    const iteration = await countDailyWorkflowRuns({
      token,
      repo,
      workflowFile,
      branch,
      currentRunId,
      todayYmd,
    });
    const hexIteration = iteration.toString(16);
    process.stdout.write(`v${majorMinor}.${yymmdd}${hexIteration}\n`);
  } catch (err) {
    const shortSha = (process.env.GITHUB_SHA || 'dev').slice(0, 7);
    console.error(`[generate-version] Warning: ${err.message}. Falling back to commit SHA.`);
    process.stdout.write(`v${majorMinor}.${yymmdd}-${shortSha}\n`);
  }
}

main();
