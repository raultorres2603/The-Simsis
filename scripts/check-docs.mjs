#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..');
const DOCS_ROOT = join(REPO_ROOT, 'docs');

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.turbo',
  '.wrangler',
  '.agents',
]);

const EXTERNAL_SCHEME = /^(?:https?:|mailto:|tel:|data:)/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_VALUES = new Set(['draft', 'living', 'frozen', 'deprecated']);
const ADR_STATUS_VALUES = new Set(['proposed', 'accepted', 'rejected', 'superseded', 'deprecated']);
const OWNER_VALUES = new Set([
  'product',
  'game-design',
  'engineering',
  'art',
  'docs',
  'agent-workflow',
  'qa',
]);
const REQUIRED_METADATA = [
  'Status',
  'Owner',
  'Last reviewed',
  'Source of truth',
  'Related spec',
  'Related code',
];
const ADR_METADATA = ['Date', 'Deciders', 'Supersedes', 'Superseded by'];

const GAME_DOCUMENTS = [
  'README.md',
  'vision.md',
  'world.md',
  'characters.md',
  'systems.md',
  'controls.md',
  'hud.md',
  'art-bible.md',
  'content-voice.md',
  'roadmap.md',
];
const TECHNICAL_DOCUMENTS = [
  'README.md',
  'architecture.md',
  'development.md',
  'networking.md',
  'persistence.md',
  'rendering-performance.md',
  'assets-licensing.md',
  'testing.md',
  'deployment.md',
  'agents-workflow.md',
  'documentation.md',
];
const ADR_DOCUMENTS = [
  'README.md',
  'template.md',
  'ADR-0001-zero-cost-stack.md',
  'ADR-0002-durable-objects-over-colyseus.md',
  'ADR-0003-local-postgres-auth-shim.md',
  'ADR-0004-debian-slim-workerd.md',
];
const TEMPLATE_DOCUMENTS = [
  'spec.md',
  'task.md',
  'game-design-doc.md',
  'technical-doc.md',
  'adr.md',
];

const SUPABASE_CONFIG = 'supabase/config.jsonc';

const REQUIRED_FILES = [
  'docs/README.md',
  ...GAME_DOCUMENTS.map((name) => `docs/game/${name}`),
  ...TECHNICAL_DOCUMENTS.map((name) => `docs/technical/${name}`),
  ...ADR_DOCUMENTS.map((name) => `docs/adr/${name}`),
  ...TEMPLATE_DOCUMENTS.map((name) => `docs/templates/${name}`),
  'docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md',
  'docs/art-direction.md',
  'docs/reference/plaza-style.webp',
  'docs/tasks/TASK-001.md',
  'docs/tasks/TASK-003.md',
  'docs/tasks/TASK-004.md',
  'docs/specs/TASK-001-completion.md',
  'docs/specs/TASK-003-visual-upgrade.md',
  'docs/specs/TASK-004-documentation-system.md',
  'docs/reviews/TASK-001-review-round-1.md',
  'docs/reviews/TASK-001-review-round-2.md',
  'docs/reviews/TASK-001/final-verification.md',
  'docs/reviews/TASK-003/phase-3.1-evidence.md',
  'docs/reviews/TASK-003/phase-3.1-review.md',
  'scripts/check-docs.mjs',
  'package.json',
  '.github/workflows/ci.yml',
  'README.md',
  'AGENTS.md',
  'THIRD_PARTY_NOTICES.md',
];

// Local services guard (TASK-029). Every compose service and every documented
// CLI-stack service must appear in the development Local services table, and every
// web VITE variable must be passed by the compose web service. A host-only
// variable can be allowlisted here with a short reason comment.
const COMPOSE_CONFIG = 'compose.yaml';
const LOCAL_SERVICES_DOC = 'docs/technical/development.md';
const CLI_STACK_SERVICES = ['Auth', 'REST', 'Studio', 'Mailpit', 'Postgres (CLI stack)'];
const HOST_ONLY_VITE_VARS = new Map([
  // Example: ['VITE_LOCAL_ONLY', 'Only used by a documented host-only probe.'],
]);

const PORTAL_REQUIRED_LINKS = [
  'docs/game/README.md',
  'docs/technical/README.md',
  'docs/adr/README.md',
  'docs/templates',
  'docs/tasks',
  'docs/specs',
  'docs/reviews',
  'docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md',
  'docs/art-direction.md',
  'docs/reference/plaza-style.webp',
  'README.md',
  'AGENTS.md',
  'docs/technical/documentation.md',
];

const errors = [];
const warnings = [];
const contentCache = new Map();
const headingCache = new Map();
let internalLinkCount = 0;
let externalLinkCount = 0;

function toPosix(value) {
  return value.split(sep).join('/');
}

function toRepoRelative(absolutePath) {
  return toPosix(relative(REPO_ROOT, absolutePath));
}

function fromRepoRelative(relativePath) {
  return join(REPO_ROOT, ...relativePath.split('/'));
}

function isExcludedPath(relativePath) {
  return relativePath === 'docs/reference' || relativePath.startsWith('docs/reference/');
}

function readText(relativePath) {
  if (!contentCache.has(relativePath)) {
    contentCache.set(relativePath, readFileSync(fromRepoRelative(relativePath), 'utf8'));
  }
  return contentCache.get(relativePath);
}

function walkMarkdown(directory) {
  const results = [];
  if (!existsSync(directory)) {
    return results;
  }
  const entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
    left.name.localeCompare(right.name),
  );
  for (const entry of entries) {
    const absolutePath = join(directory, entry.name);
    const relativePath = toRepoRelative(absolutePath);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name) || isExcludedPath(relativePath)) {
        continue;
      }
      results.push(...walkMarkdown(absolutePath));
    } else if (entry.isFile() && extname(entry.name).toLowerCase() === '.md') {
      results.push(relativePath);
    }
  }
  return results.sort();
}

function splitLines(content) {
  return content.split(/\r?\n/);
}

function unfencedLines(content) {
  const lines = splitLines(content);
  const result = [];
  let fence = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const marker = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (!fence) {
      if (marker) {
        fence = { character: marker[1][0], length: marker[1].length };
        continue;
      }
      result.push({ number: index + 1, text: line });
      continue;
    }
    if (marker && marker[1][0] === fence.character && marker[1].length >= fence.length) {
      fence = null;
    }
  }
  return result;
}

function stripInlineCode(text) {
  return text.replace(/`[^`\n]*`/g, '');
}

function headingSlug(text, counts) {
  const base = text
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
  const count = counts.get(base) ?? 0;
  counts.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

function headingSlugs(relativePath) {
  if (!headingCache.has(relativePath)) {
    const slugs = new Set();
    const counts = new Map();
    for (const line of unfencedLines(readText(relativePath))) {
      const match = line.text.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (match) {
        slugs.add(headingSlug(match[2], counts));
      }
    }
    headingCache.set(relativePath, slugs);
  }
  return headingCache.get(relativePath);
}

function parseLinkTarget(rawTarget) {
  let target = rawTarget.trim();
  if (!target) {
    return '';
  }
  if (target.startsWith('<')) {
    const close = target.indexOf('>');
    if (close !== -1) {
      return target.slice(1, close);
    }
  }
  const titleMatch = target.match(/^(\S+)(?:\s+["'(].*)?$/s);
  if (titleMatch) {
    target = titleMatch[1];
  }
  return target;
}

function extractLinks(text) {
  const links = [];
  let cursor = 0;
  while (cursor < text.length) {
    const marker = text.indexOf('](', cursor);
    if (marker === -1) {
      break;
    }
    const open = text.lastIndexOf('[', marker);
    if (open === -1) {
      cursor = marker + 2;
      continue;
    }
    const label = text.slice(open + 1, marker);
    if (label.includes(']')) {
      cursor = marker + 2;
      continue;
    }
    let index = marker + 2;
    let depth = 1;
    let inAngle = false;
    let raw = '';
    while (index < text.length) {
      const character = text[index];
      if (character === '<') {
        inAngle = true;
      } else if (character === '>') {
        inAngle = false;
      } else if (!inAngle && character === '(') {
        depth += 1;
      } else if (!inAngle && character === ')') {
        depth -= 1;
        if (depth === 0) {
          break;
        }
      }
      raw += character;
      index += 1;
    }
    if (depth !== 0) {
      break;
    }
    links.push(parseLinkTarget(raw));
    cursor = index + 1;
  }
  return links;
}

function resolveTarget(relativePath, target) {
  if (EXTERNAL_SCHEME.test(target)) {
    return { external: true };
  }
  const hashIndex = target.indexOf('#');
  let pathPart = hashIndex === -1 ? target : target.slice(0, hashIndex);
  const hash = hashIndex === -1 ? '' : target.slice(hashIndex + 1);
  const queryIndex = pathPart.indexOf('?');
  if (queryIndex !== -1) {
    pathPart = pathPart.slice(0, queryIndex);
  }
  if (!pathPart) {
    return { relativePath, hash };
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    decoded = pathPart;
  }
  if (decoded.startsWith('/')) {
    decoded = decoded.replace(/^\/+/, '');
  }
  if (isAbsolute(decoded) || /^[A-Za-z]:[\\/]/.test(decoded)) {
    return { outside: true };
  }
  const baseDirectory = dirname(fromRepoRelative(relativePath));
  const absolutePath = resolve(baseDirectory, decoded);
  const resolvedRelative = toRepoRelative(absolutePath);
  if (resolvedRelative === '..' || resolvedRelative.startsWith('../')) {
    return { outside: true };
  }
  return { relativePath: resolvedRelative, hash };
}

function linkTargets(relativePath) {
  const targets = new Set();
  for (const line of unfencedLines(readText(relativePath))) {
    for (const target of extractLinks(stripInlineCode(line.text))) {
      if (!target) {
        continue;
      }
      const resolved = resolveTarget(relativePath, target);
      if (resolved.relativePath && !resolved.external) {
        targets.add(resolved.relativePath.replace(/\/+$/, ''));
      }
    }
  }
  return targets;
}

function sectionText(content, heading) {
  const lines = unfencedLines(content);
  const headingIndex = lines.findIndex(
    (line) => line.text.trim().toLowerCase() === heading.toLowerCase(),
  );
  if (headingIndex === -1) {
    return '';
  }
  const collected = [];
  for (let index = headingIndex + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index].text)) {
      break;
    }
    collected.push(lines[index].text);
  }
  return collected.join('\n');
}

function hasInternalLinkInText(relativePath, text) {
  for (const line of splitLines(text)) {
    for (const target of extractLinks(stripInlineCode(line))) {
      if (!target) {
        continue;
      }
      const resolved = resolveTarget(relativePath, target);
      if (!resolved.external && !resolved.outside && resolved.relativePath) {
        return true;
      }
    }
  }
  return false;
}

function addError(relativePath, line, message) {
  errors.push({ relativePath, line, message });
}

function addWarning(relativePath, line, message) {
  warnings.push({ relativePath, line, message });
}

function parseMetadata(content) {
  const rawLines = splitLines(content);
  const h1 = unfencedLines(content).find((line) => /^#\s+\S/.test(line.text));
  if (!h1) {
    return { error: 'missing H1 heading' };
  }
  const fields = new Map();
  const block = [];
  let index = h1.number;
  while (index < rawLines.length && rawLines[index].trim() === '') {
    index += 1;
  }
  for (; index < rawLines.length; index += 1) {
    if (!rawLines[index].startsWith('>')) {
      break;
    }
    block.push({ number: index + 1, text: rawLines[index] });
  }
  if (block.length === 0) {
    return { error: 'missing metadata block immediately after the H1' };
  }
  for (const line of block) {
    const match = line.text.match(/^>\s*\*\*([^*]+):\*\*\s*(.*)$/);
    if (!match) {
      return { error: 'metadata field must be a single line', line: line.number };
    }
    const label = match[1].trim();
    const value = match[2].trim();
    if (fields.has(label)) {
      return { error: `duplicate metadata field "${label}"`, line: line.number };
    }
    fields.set(label, { value, line: line.number });
  }
  return { fields };
}

function isValidDate(value) {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function pathTokens(value) {
  const tokens = [];
  const pattern = /`([^`]+)`/g;
  let match = pattern.exec(value);
  while (match) {
    tokens.push(match[1].trim());
    match = pattern.exec(value);
  }
  return tokens;
}

function validateMetadataPath(relativePath, field, path, line) {
  if (!path) {
    addError(relativePath, line, `metadata field "${field}" contains an empty path`);
    return;
  }
  if (
    path.startsWith('<') ||
    path.includes('<') ||
    path.includes('>') ||
    path.includes('*') ||
    path.includes('?') ||
    path.includes('[') ||
    path.includes(']') ||
    path.includes('{') ||
    path.includes('}') ||
    path.includes('://') ||
    path.startsWith('..') ||
    path.startsWith('/')
  ) {
    addError(relativePath, line, `metadata path "${path}" must be a repository-relative path`);
    return;
  }
  if (!existsSync(fromRepoRelative(path))) {
    addError(relativePath, line, `metadata path "${path}" does not exist`);
  }
  if (field === 'Related spec') {
    if (!path.startsWith('docs/specs/') || !path.endsWith('.md')) {
      addError(
        relativePath,
        line,
        `metadata path "${path}" must be a Markdown file under docs/specs/`,
      );
    }
  }
}

function validateMetadata(relativePath, content, adr = false) {
  const parsed = parseMetadata(content);
  if (parsed.error) {
    addError(relativePath, parsed.line, parsed.error);
    return;
  }
  const { fields } = parsed;
  const required = adr ? [...REQUIRED_METADATA, ...ADR_METADATA] : REQUIRED_METADATA;
  for (const field of required) {
    if (!fields.has(field)) {
      addError(relativePath, fields.get('Status')?.line, `missing metadata field "${field}"`);
    }
  }
  if (!fields.has('Status') || !fields.has('Owner')) {
    return;
  }
  const status = fields.get('Status');
  const owner = fields.get('Owner');
  const allowedStatuses = adr ? ADR_STATUS_VALUES : STATUS_VALUES;
  if (!status.value) {
    addError(relativePath, status.line, 'metadata field "Status" is empty');
  } else if (!allowedStatuses.has(status.value)) {
    addError(relativePath, status.line, `invalid status "${status.value}"`);
  }
  if (!owner.value) {
    addError(relativePath, owner.line, 'metadata field "Owner" is empty');
  } else if (!OWNER_VALUES.has(owner.value)) {
    addError(relativePath, owner.line, `invalid owner "${owner.value}"`);
  } else {
    const expected = expectedOwner(relativePath);
    if (expected && owner.value !== expected) {
      addError(
        relativePath,
        owner.line,
        `owner "${owner.value}" does not match the ownership table (expected "${expected}")`,
      );
    }
  }
  const reviewed = fields.get('Last reviewed');
  if (reviewed && !isValidDate(reviewed.value)) {
    addError(relativePath, reviewed.line, `invalid "Last reviewed" date "${reviewed.value}"`);
  }
  if (adr) {
    const decisionDate = fields.get('Date');
    if (decisionDate && !isValidDate(decisionDate.value)) {
      addError(relativePath, decisionDate.line, `invalid "Date" date "${decisionDate.value}"`);
    }
    for (const field of ['Deciders', 'Supersedes', 'Superseded by']) {
      const entry = fields.get(field);
      if (entry && !entry.value) {
        addError(relativePath, entry.line, `metadata field "${field}" is empty`);
      }
    }
    for (const field of ['Supersedes', 'Superseded by']) {
      const entry = fields.get(field);
      if (entry && entry.value !== 'none' && !entry.value.includes('ADR-')) {
        addError(relativePath, entry.line, `metadata field "${field}" must be "none" or an ADR`);
      }
    }
  }
  for (const field of ['Source of truth', 'Related spec', 'Related code']) {
    const entry = fields.get(field);
    if (!entry) {
      continue;
    }
    const tokens = pathTokens(entry.value);
    if (tokens.length === 0) {
      addError(
        relativePath,
        entry.line,
        `metadata field "${field}" must contain a backticked path`,
      );
      continue;
    }
    for (const token of tokens) {
      validateMetadataPath(relativePath, field, token, entry.line);
    }
  }
  if (reviewed && isValidDate(reviewed.value)) {
    const reviewedAt = new Date(`${reviewed.value}T00:00:00Z`).getTime();
    const daysOld = Math.floor((Date.now() - reviewedAt) / 86_400_000);
    if (status.value === 'living' && daysOld > 90) {
      addWarning(
        relativePath,
        reviewed.line,
        `"Last reviewed" is ${daysOld} days old; living docs are reviewed every 90 days`,
      );
    }
    if (status.value === 'draft' && daysOld > 14) {
      addWarning(
        relativePath,
        reviewed.line,
        `"Last reviewed" is ${daysOld} days old; draft docs must be resolved within 14 days`,
      );
    }
  }
}

function isMetadataDocument(relativePath) {
  if (relativePath === 'docs/README.md' || relativePath === 'docs/adr/README.md') {
    return true;
  }
  if (relativePath.startsWith('docs/game/') && relativePath.endsWith('.md')) {
    return true;
  }
  if (relativePath.startsWith('docs/technical/') && relativePath.endsWith('.md')) {
    return true;
  }
  return /^docs\/adr\/ADR-.*\.md$/.test(relativePath);
}

function expectedOwner(relativePath) {
  if (
    relativePath === 'docs/README.md' ||
    relativePath === 'docs/adr/README.md' ||
    relativePath === 'docs/technical/README.md' ||
    relativePath === 'docs/technical/documentation.md'
  ) {
    return 'docs';
  }
  if (relativePath === 'docs/game/art-bible.md') {
    return 'art';
  }
  if (relativePath === 'docs/game/README.md') {
    return 'game-design';
  }
  if (relativePath === 'docs/game/vision.md' || relativePath === 'docs/game/roadmap.md') {
    return 'product';
  }
  if (relativePath.startsWith('docs/game/')) {
    return 'game-design';
  }
  if (relativePath === 'docs/technical/testing.md') {
    return 'qa';
  }
  if (relativePath === 'docs/technical/agents-workflow.md') {
    return 'agent-workflow';
  }
  if (relativePath.startsWith('docs/technical/')) {
    return 'engineering';
  }
  return undefined;
}

function isAdr(relativePath) {
  return /^docs\/adr\/ADR-.*\.md$/.test(relativePath);
}

function checkRequiredFiles() {
  for (const relativePath of REQUIRED_FILES) {
    if (!existsSync(fromRepoRelative(relativePath))) {
      addError(relativePath, undefined, 'required file is missing');
    }
  }
}

// Email templates are wired by path in the Supabase CLI config. Catch a typo
// before a stack restart silently falls back to the stock Supabase mail.
function checkSupabaseTemplates() {
  if (!existsSync(fromRepoRelative(SUPABASE_CONFIG))) {
    return;
  }
  const lines = splitLines(readText(SUPABASE_CONFIG));
  const contentPathPattern = /"content_path"\s*:\s*"([^"]+)"/;
  lines.forEach((line, index) => {
    if (line.trim().startsWith('//')) return;
    const match = line.match(contentPathPattern);
    if (!match) return;
    const target = match[1];
    if (isAbsolute(target) || /^[a-z][a-z0-9+.-]*:/i.test(target)) {
      addError(
        SUPABASE_CONFIG,
        index + 1,
        `email template content_path "${target}" must be repository-relative`,
      );
      return;
    }
    if (!existsSync(join(REPO_ROOT, target))) {
      addError(
        SUPABASE_CONFIG,
        index + 1,
        `email template content_path "${target}" points at a missing file`,
      );
    }
  });
}

function checkPortal() {
  const portal = 'docs/README.md';
  if (!existsSync(fromRepoRelative(portal))) {
    return;
  }
  const content = readText(portal);
  const targets = linkTargets(portal);
  for (const required of PORTAL_REQUIRED_LINKS) {
    if (!targets.has(required)) {
      addError(portal, undefined, `portal does not link "${required}"`);
    }
  }
  const headings = [
    '## Start here',
    '## Two tracks',
    '## Source of truth precedence',
    '## Documentation map',
    '## How to contribute',
    '## Validation',
    '## Ownership and review',
    '## Status legend',
    '## Historical records',
  ];
  const unfenced = unfencedLines(content);
  for (const heading of headings) {
    if (!unfenced.some((line) => line.text.trim() === heading)) {
      addError(portal, undefined, `portal is missing "${heading}"`);
    }
  }
}

function checkIndexCoverage() {
  const indexes = [
    { index: 'docs/game/README.md', directory: 'docs/game', pattern: /\.md$/ },
    { index: 'docs/technical/README.md', directory: 'docs/technical', pattern: /\.md$/ },
    { index: 'docs/adr/README.md', directory: 'docs/adr', pattern: /^ADR-.*\.md$/ },
  ];
  for (const entry of indexes) {
    if (!existsSync(fromRepoRelative(entry.index))) {
      continue;
    }
    const targets = linkTargets(entry.index);
    const documents = walkMarkdown(fromRepoRelative(entry.directory))
      .map((relativePath) => toPosix(relativePath))
      .filter((relativePath) => relativePath !== entry.index)
      .filter((relativePath) => entry.pattern.test(relativePath.split('/').pop() ?? ''));
    for (const document of documents) {
      if (!targets.has(document)) {
        addError(document, undefined, `document is not linked from ${entry.index}`);
      }
    }
    if (entry.index === 'docs/adr/README.md' && !targets.has('docs/adr/template.md')) {
      addError(entry.index, undefined, 'ADR index does not link the template pointer');
    }
    if (entry.index === 'docs/adr/README.md') {
      const headings = [
        '## Purpose',
        '## Status legend',
        '## Decision records',
        '## Creating an ADR',
        '## Superseding an ADR',
        '## Related sources',
      ];
      const unfenced = unfencedLines(readText(entry.index));
      for (const heading of headings) {
        if (!unfenced.some((line) => line.text.trim() === heading)) {
          addError(entry.index, undefined, `ADR index is missing "${heading}"`);
        }
      }
    }
  }
}

function checkGameDocuments() {
  const directory = join(DOCS_ROOT, 'game');
  if (!existsSync(directory)) {
    return;
  }
  const chapters = new Set();
  for (const relativePath of walkMarkdown(directory)) {
    if (!relativePath.endsWith('.md')) {
      continue;
    }
    const content = readText(relativePath);
    const unfenced = unfencedLines(content);
    const unfencedText = unfenced.map((line) => line.text).join('\n');
    const h1 = unfenced.find((line) => /^#\s+\S/.test(line.text));
    if (!h1) {
      addError(relativePath, undefined, 'game document is missing an H1 heading');
      continue;
    }
    if (relativePath === 'docs/game/README.md') {
      for (const heading of [
        '## How to read this codex',
        '## Chapters',
        '## Status labels',
        '## In this build',
        '## Future season',
        '## Glossary',
        '## Related sources',
      ]) {
        if (!unfenced.some((line) => line.text.trim() === heading)) {
          addError(relativePath, undefined, `game cover is missing "${heading}"`);
        }
      }
      if (!/\*\*Player promise:\*\*/i.test(unfencedText)) {
        addError(relativePath, undefined, 'game cover is missing a Player promise callout');
      }
      continue;
    }
    const chapterMatch = h1.text.match(/^#\s+0([1-9])\s+—\s+/);
    if (!chapterMatch) {
      addError(relativePath, h1.number, 'game chapter H1 must use the form "# 01 — Title"');
      continue;
    }
    const chapterNumber = chapterMatch[1];
    if (chapters.has(chapterNumber)) {
      addError(relativePath, h1.number, `duplicate game chapter number 0${chapterNumber}`);
    }
    chapters.add(chapterNumber);
    if (!unfenced.some((line) => /^>\s*\*\*Player question:\*\*/.test(line.text))) {
      addError(relativePath, undefined, 'game chapter is missing a Player question callout');
    }
    if (
      !/(?:\*\*(?:In this build|Prototype note|Next season|Future season):\*\*)/i.test(unfencedText)
    ) {
      addError(relativePath, undefined, 'game chapter is missing a status callout');
    }
    const related = sectionText(content, '## Related sources');
    if (!related) {
      addError(relativePath, undefined, 'game chapter is missing "## Related sources"');
    } else if (!hasInternalLinkInText(relativePath, related)) {
      addError(relativePath, undefined, 'game chapter Related sources has no internal link');
    }
    if (relativePath === 'docs/game/vision.md' && !/\*\*Player promise:\*\*/i.test(unfencedText)) {
      addError(relativePath, undefined, 'vision chapter is missing a Player promise callout');
    }
  }
}

function checkTechnicalDocuments() {
  const directory = join(DOCS_ROOT, 'technical');
  if (!existsSync(directory)) {
    return;
  }
  for (const relativePath of walkMarkdown(directory)) {
    if (!relativePath.endsWith('.md')) {
      continue;
    }
    const content = readText(relativePath);
    const unfenced = unfencedLines(content);
    if (!unfenced.some((line) => line.text.trim() === '## Purpose')) {
      addError(relativePath, undefined, 'technical document is missing "## Purpose"');
    }
    if (
      relativePath !== 'docs/technical/README.md' &&
      !unfenced.some((line) => line.text.trim() === '## Verification')
    ) {
      addError(relativePath, undefined, 'technical document is missing "## Verification"');
    }
    const related = sectionText(content, '## Related sources');
    if (!related) {
      addError(relativePath, undefined, 'technical document is missing "## Related sources"');
    } else if (!hasInternalLinkInText(relativePath, related)) {
      addError(relativePath, undefined, 'technical document Related sources has no internal link');
    }
    if (relativePath === 'docs/technical/architecture.md') {
      const targets = linkTargets(relativePath);
      if (!targets.has('docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md')) {
        addError(
          relativePath,
          undefined,
          'architecture document does not link the canonical handbook',
        );
      }
    }
  }
}

function checkTemplates() {
  const checks = [
    {
      path: 'docs/templates/spec.md',
      markers: ['## 14. Documentation impact', 'Documentation required'],
    },
    {
      path: 'docs/templates/task.md',
      markers: ['## Documentation impact', 'Docs updated/verified', 'Reviewer result'],
    },
    {
      path: 'docs/templates/game-design-doc.md',
      markers: [
        '**Player question:**',
        '**Player promise:**',
        '**In this build:**',
        '**Future season:**',
        '## Related sources',
      ],
    },
    {
      path: 'docs/templates/technical-doc.md',
      markers: [
        '## Purpose',
        '## Source of truth',
        '## Current behavior',
        '## Operational rules',
        '## Failure modes',
        '## Verification',
        '## Related sources',
      ],
    },
    {
      path: 'docs/templates/adr.md',
      markers: [
        '## Context',
        '## Decision',
        '## Consequences',
        '## Alternatives considered',
        '## Links',
      ],
    },
  ];
  for (const check of checks) {
    if (!existsSync(fromRepoRelative(check.path))) {
      continue;
    }
    const content = unfencedLines(readText(check.path))
      .map((line) => line.text)
      .join('\n');
    for (const marker of check.markers) {
      if (!content.includes(marker)) {
        addError(check.path, undefined, `template is missing "${marker}"`);
      }
    }
  }
  const pointer = 'docs/adr/template.md';
  if (existsSync(fromRepoRelative(pointer))) {
    const targets = linkTargets(pointer);
    if (!targets.has('docs/templates/adr.md')) {
      addError(pointer, undefined, 'ADR template pointer does not link docs/templates/adr.md');
    }
  }
}

function validateFutureSpecContent(content) {
  const messages = [];
  const unfenced = unfencedLines(content);

  const headingIndex = unfenced.findIndex(
    (line) => line.text.trim() === '## 14. Documentation impact',
  );

  if (headingIndex === -1) {
    messages.push('future spec is missing "## 14. Documentation impact"');
    return messages;
  }

  const sectionLines = [];
  for (let index = headingIndex + 1; index < unfenced.length; index += 1) {
    if (/^##\s+/.test(unfenced[index].text)) {
      break;
    }
    sectionLines.push(unfenced[index].text);
  }
  const sectionContent = sectionLines.join('\n');

  if (!/Documentation required\s*:/i.test(sectionContent)) {
    messages.push('future spec section 14 is missing the "Documentation required:" field');
  }
  if (!/Game Codex\s*:/i.test(sectionContent)) {
    messages.push('future spec section 14 is missing the "Game Codex:" field');
  }
  if (!/Engineering Manual\s*:/i.test(sectionContent)) {
    messages.push('future spec section 14 is missing the "Engineering Manual:" field');
  }

  return messages;
}

function checkFutureSpecs() {
  const directory = join(DOCS_ROOT, 'specs');
  if (!existsSync(directory)) {
    return;
  }
  for (const relativePath of walkMarkdown(directory)) {
    const name = relativePath.split('/').pop() ?? '';
    const match = name.match(/^TASK-(\d+)-.*\.md$/);
    if (!match) {
      continue;
    }
    if (Number(match[1]) < 4) {
      continue;
    }
    for (const message of validateFutureSpecContent(readText(relativePath))) {
      addError(relativePath, undefined, message);
    }
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function composeServiceNames(text) {
  const lines = splitLines(text);
  const start = lines.findIndex((line) => /^services:\s*$/.test(line));
  if (start === -1) {
    return [];
  }
  const names = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() !== '' && /^\S/.test(line)) {
      break;
    }
    const match = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
    if (match) {
      names.push(match[1]);
    }
  }
  return names;
}

function composeWebEnvKeys(text) {
  const lines = splitLines(text);
  const start = lines.findIndex((line) => /^ {2}web:\s*$/.test(line));
  if (start === -1) {
    return [];
  }
  const keys = [];
  let inEnvironment = false;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^ {2}\S/.test(line)) {
      break;
    }
    if (/^ {4}environment:\s*$/.test(line)) {
      inEnvironment = true;
      continue;
    }
    if (!inEnvironment) {
      continue;
    }
    const match = line.match(/^ {6}([A-Za-z_][A-Za-z0-9_]*):/);
    if (match) {
      keys.push(match[1]);
      continue;
    }
    if (/^ {4}\S/.test(line)) {
      inEnvironment = false;
    }
  }
  return keys;
}

function localServicesRows() {
  const lines = unfencedLines(readText(LOCAL_SERVICES_DOC));
  const start = lines.findIndex((line) => line.text.trim() === '## Local services');
  if (start === -1) {
    return null;
  }
  const rows = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^##\s+/.test(line.text)) {
      break;
    }
    const text = line.text.trim();
    if (!text.startsWith('|')) {
      continue;
    }
    const cells = text
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 3) {
      continue;
    }
    if (cells.every((cell) => /^:?-{3,}:?$/.test(cell))) {
      continue;
    }
    if (cells[0].toLowerCase() === 'service') {
      continue;
    }
    rows.push({
      line: line.number,
      name: cells[0].replace(/`/g, '').trim(),
      startedBy: cells[1],
      absent: cells[2],
    });
  }
  return rows;
}

function webSourceFiles(directory) {
  const results = [];
  if (!existsSync(directory)) {
    return results;
  }
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') {
        continue;
      }
      results.push(...webSourceFiles(absolutePath));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      results.push(absolutePath);
    }
  }
  return results;
}

function usedWebViteVariables() {
  const names = new Set();
  const pattern = /import\.meta\.env\.(VITE_[A-Z0-9_]+)/g;
  for (const absolutePath of webSourceFiles(fromRepoRelative('apps/web/src'))) {
    const content = readFileSync(absolutePath, 'utf8');
    for (const match of content.matchAll(pattern)) {
      names.add(match[1]);
    }
  }
  return [...names].sort();
}

function checkLocalServices() {
  if (!existsSync(fromRepoRelative(COMPOSE_CONFIG))) {
    return;
  }
  const rows = localServicesRows();
  if (!rows) {
    addError(LOCAL_SERVICES_DOC, undefined, 'missing "## Local services" table');
    return;
  }
  const services = composeServiceNames(readText(COMPOSE_CONFIG));
  const rowNames = new Map(rows.map((row) => [row.name.toLowerCase(), row]));
  for (const service of services) {
    if (!rowNames.has(service.toLowerCase())) {
      addError(
        LOCAL_SERVICES_DOC,
        undefined,
        `Local services table is missing compose service "${service}"`,
      );
    }
  }
  for (const service of CLI_STACK_SERVICES) {
    if (!rowNames.has(service.toLowerCase())) {
      addError(
        LOCAL_SERVICES_DOC,
        undefined,
        `Local services table is missing CLI-stack service "${service}"`,
      );
    }
  }
  for (const row of rows) {
    if (!row.absent) {
      addError(LOCAL_SERVICES_DOC, row.line, `row "${row.name}" has no absent behavior`);
    }
    const namesCompose = services.some((service) =>
      // The name of the service is escaped.
      // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
      new RegExp(`\\b${escapeRegExp(service)}\\b`, 'i').test(row.startedBy),
    );
    const namesCli =
      CLI_STACK_SERVICES.some((service) => service.toLowerCase() === row.name.toLowerCase()) &&
      /`supabase start[^`]*`/.test(row.startedBy);
    if (!namesCompose && !namesCli) {
      addError(
        LOCAL_SERVICES_DOC,
        row.line,
        `row "${row.name}" names no compose service or documented CLI-stack starter`,
      );
    }
  }
}

function checkWebVitePassthrough() {
  const passed = new Set(composeWebEnvKeys(readText(COMPOSE_CONFIG)));
  for (const name of usedWebViteVariables()) {
    if (passed.has(name) || HOST_ONLY_VITE_VARS.has(name)) {
      continue;
    }
    addError(
      COMPOSE_CONFIG,
      undefined,
      `web VITE variable "${name}" is not passed by the compose web service; pass it or allowlist it as host-only in scripts/check-docs.mjs`,
    );
  }
}

function checkInternalLinks(relativePath) {
  if (relativePath.startsWith('docs/templates/')) {
    return;
  }
  const content = readText(relativePath);
  for (const line of unfencedLines(content)) {
    const text = stripInlineCode(line.text);
    for (const target of extractLinks(text)) {
      if (!target) {
        continue;
      }
      const resolved = resolveTarget(relativePath, target);
      if (resolved.external) {
        externalLinkCount += 1;
        continue;
      }
      internalLinkCount += 1;
      if (resolved.outside) {
        addError(relativePath, line.number, `link "${target}" points outside the repository`);
        continue;
      }
      const destination = resolved.relativePath;
      if (!existsSync(fromRepoRelative(destination))) {
        addError(relativePath, line.number, `broken link "${target}"`);
        continue;
      }
      if (!resolved.hash) {
        continue;
      }
      if (!destination.endsWith('.md')) {
        continue;
      }
      let hash = resolved.hash;
      try {
        hash = decodeURIComponent(hash);
      } catch {
        // Keep the original fragment when it is not valid percent-encoding.
      }
      if (hash && !headingSlugs(destination).has(hash)) {
        addError(relativePath, line.number, `broken heading fragment "#${hash}" in "${target}"`);
      }
    }
  }
}

function isPlaceholderSecret(value) {
  const normalized = value.replace(/[`"' ]/g, '').toLowerCase();
  return (
    normalized === '' ||
    normalized === '...' ||
    normalized.includes('<') ||
    normalized.includes('${') ||
    normalized.startsWith('your-') ||
    normalized.includes('example') ||
    normalized.includes('changeme')
  );
}

function checkSecrets(relativePath) {
  const lines = splitLines(readText(relativePath));
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (/-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/.test(line)) {
      addError(relativePath, index + 1, 'forbidden private-key PEM block');
    }
    if (/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/.test(line)) {
      addError(relativePath, index + 1, 'forbidden JWT-like token');
    }
    if (/\bBearer\s+[A-Za-z0-9._~+/=-]{20,}\b/.test(line)) {
      addError(relativePath, index + 1, 'forbidden bearer token');
    }
    for (const name of ['SUPABASE_SERVICE_ROLE_KEY', 'CLOUDFLARE_API_TOKEN']) {
      const pattern = new RegExp(`\\b${name}\\s*[:=]\\s*(\\S+)`);
      const match = line.match(pattern);
      if (match && !isPlaceholderSecret(match[1])) {
        addError(relativePath, index + 1, `forbidden ${name} assignment`);
      }
    }
  }
}

function runSelfTests() {
  let failures = 0;
  const cases = [];

  function assert(label, content, expectedMessages) {
    const actual = validateFutureSpecContent(content);
    const ok =
      actual.length === expectedMessages.length &&
      expectedMessages.every((pattern) => actual.some((message) => message.includes(pattern)));
    cases.push({ label, ok, actual, expectedMessages });
    if (!ok) {
      failures += 1;
    }
  }

  // Case 1: Valid spec with proper section 14 heading and all fields
  assert(
    'valid spec with proper section 14 should pass',
    [
      '# TASK-005 — Test',
      '',
      '## 1. Title',
      '',
      'Some context.',
      '',
      '## 14. Documentation impact',
      '',
      '- **Documentation required:** yes',
      '- **Game Codex:** `docs/game/vision.md` — update',
      '- **Engineering Manual:** `docs/technical/testing.md` — update',
      '',
    ].join('\n'),
    [],
  );

  // Case 2: Prose mention of "## 14. Documentation impact" is not a real heading
  assert(
    'prose mention of ## 14. should fail (not an actual heading)',
    [
      '# TASK-005 — Test',
      '',
      '## 1. Title',
      '',
      'Every spec must include ## 14. Documentation impact in its body.',
      '',
      '- **Documentation required:** yes',
      '- **Game Codex:** `docs/game/vision.md` — update',
      '- **Engineering Manual:** `docs/technical/testing.md` — update',
      '',
    ].join('\n'),
    ['missing "## 14. Documentation impact"'],
  );

  // Case 3: Using ### (h3) instead of ## (h2) should fail
  assert(
    '### 14. (h3 instead of h2) should fail',
    [
      '# TASK-005 — Test',
      '',
      '## 1. Title',
      '',
      '### 14. Documentation impact',
      '',
      '- **Documentation required:** yes',
      '- **Game Codex:** `docs/game/vision.md` — update',
      '- **Engineering Manual:** `docs/technical/testing.md` — update',
      '',
    ].join('\n'),
    ['missing "## 14. Documentation impact"'],
  );

  // Case 4: Fields present but outside section 14 should fail
  assert(
    'fields outside section 14 should fail',
    [
      '# TASK-005 — Test',
      '',
      '## 1. Title',
      '',
      '- **Documentation required:** yes',
      '- **Game Codex:** `docs/game/vision.md` — update',
      '- **Engineering Manual:** `docs/technical/testing.md` — update',
      '',
      '## 14. Documentation impact',
      '',
      'No fields here.',
      '',
    ].join('\n'),
    [
      'section 14 is missing the "Documentation required:" field',
      'section 14 is missing the "Game Codex:" field',
      'section 14 is missing the "Engineering Manual:" field',
    ],
  );

  // Case 5: Section 14 heading inside a fenced code block should not count
  assert(
    '## 14. inside a fenced code block should fail',
    [
      '# TASK-005 — Test',
      '',
      '## 1. Title',
      '',
      '```',
      '## 14. Documentation impact',
      '',
      '- **Documentation required:** yes',
      '- **Game Codex:** `docs/game/vision.md` — update',
      '- **Engineering Manual:** `docs/technical/testing.md` — update',
      '```',
      '',
    ].join('\n'),
    ['missing "## 14. Documentation impact"'],
  );

  // Case 6: Section 14 with only some fields should report the missing ones
  assert(
    'partial fields in section 14 should report only missing ones',
    [
      '# TASK-005 — Test',
      '',
      '## 14. Documentation impact',
      '',
      '- **Documentation required:** yes',
      '- **Game Codex:** `docs/game/vision.md` — update',
      '',
    ].join('\n'),
    ['section 14 is missing the "Engineering Manual:" field'],
  );

  console.log(`docs:check self-test: ${cases.length} case(s), ${failures} failure(s)`);
  for (const testCase of cases) {
    const status = testCase.ok ? 'PASS' : 'FAIL';
    console.log(`  [${status}] ${testCase.label}`);
    if (!testCase.ok) {
      console.log(`    expected: ${JSON.stringify(testCase.expectedMessages)}`);
      console.log(`    actual:   ${JSON.stringify(testCase.actual)}`);
    }
  }
  if (failures > 0) {
    process.exitCode = 1;
  }
}

function printHelp() {
  console.log(`Usage: node scripts/check-docs.mjs [--help] [--self-test]

Validates documentation files, metadata, indexes, templates, internal links,
heading fragments, future-spec section 14, and forbidden secret patterns.
The check uses only Node built-ins, does not use the network, and does not
write files.

Options:
  --self-test  Run the validator's built-in negative/positive test suite and exit.

Exit codes:
  0  no errors (warnings may still be printed)
  1  validation errors`);
}

function compareMessages(left, right) {
  const fileOrder = left.relativePath.localeCompare(right.relativePath);
  if (fileOrder !== 0) {
    return fileOrder;
  }
  const lineOrder = (left.line ?? 0) - (right.line ?? 0);
  if (lineOrder !== 0) {
    return lineOrder;
  }
  return left.message.localeCompare(right.message);
}

function formatMessage(entry) {
  return entry.line
    ? `${entry.relativePath}:${entry.line}: ${entry.message}`
    : `${entry.relativePath}: ${entry.message}`;
}

function main() {
  const argumentsList = process.argv.slice(2);
  if (argumentsList.includes('--help') || argumentsList.includes('-h')) {
    printHelp();
    return;
  }
  if (argumentsList.includes('--self-test')) {
    runSelfTests();
    return;
  }
  const unknownArguments = argumentsList.filter(
    (argument) => argument !== '--help' && argument !== '-h' && argument !== '--self-test',
  );
  if (unknownArguments.length > 0) {
    console.error(`docs:check: unknown argument(s): ${unknownArguments.join(', ')}`);
    printHelp();
    process.exitCode = 1;
    return;
  }

  const documentationFiles = walkMarkdown(DOCS_ROOT);
  const rootFiles = ['README.md', 'AGENTS.md', 'THIRD_PARTY_NOTICES.md'].filter((file) =>
    existsSync(fromRepoRelative(file)),
  );
  const scannedFiles = [...documentationFiles, ...rootFiles];

  checkRequiredFiles();
  checkSupabaseTemplates();
  checkPortal();
  checkIndexCoverage();
  checkGameDocuments();
  checkTechnicalDocuments();
  checkTemplates();
  checkFutureSpecs();
  checkLocalServices();
  checkWebVitePassthrough();

  for (const relativePath of scannedFiles) {
    if (isMetadataDocument(relativePath) && existsSync(fromRepoRelative(relativePath))) {
      validateMetadata(relativePath, readText(relativePath), isAdr(relativePath));
    }
    checkInternalLinks(relativePath);
    checkSecrets(relativePath);
  }

  errors.sort(compareMessages);
  warnings.sort(compareMessages);

  if (errors.length > 0) {
    console.log(`docs:check: ${errors.length} error(s), ${warnings.length} warning(s)`);
    for (const entry of errors) {
      console.log(formatMessage(entry));
    }
    for (const entry of warnings) {
      console.log(`warning: ${formatMessage(entry)}`);
    }
    process.exitCode = 1;
    return;
  }

  for (const entry of warnings) {
    console.log(`warning: ${formatMessage(entry)}`);
  }
  console.log(
    `docs:check: OK (${scannedFiles.length} docs, ${internalLinkCount} internal links, ${externalLinkCount} external links skipped, ${warnings.length} warnings)`,
  );
}

main();
