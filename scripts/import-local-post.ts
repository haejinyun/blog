/**
 * 로컬 원고 폴더의 글 하나를 content/posts 로 가져온다.
 *
 * 사용법: pnpm import:local <원고 .md 경로> [--date <ISO 8601>] [--force]
 *
 * 원고 폴더 규칙 (예: socket)
 *   <루트>/revised/socket.md           본문. 첫 줄 '# 제목', 이미지는 ![IMG-socket-N 설명](placeholder)
 *   <루트>/revised/socket_publish.md   발행 정보 표(시리즈, 제목, URL, 썸네일, 태그) + '## 소개' 문단
 *   <루트>/images/socket/IMG-socket-N.png
 *
 * 결과: content/posts/YYYY/MM/<URL>/index.md + 이미지 (날짜 폴더는 --date 또는 지금의 한국 시간 기준)
 * - 본문 첫 줄 제목(# ...)은 frontmatter title 로 옮기고 본문에서 뺀다.
 * - 썸네일은 글 상단 대표 이미지로 따로 보이므로, 본문의 같은 이미지는 뺀다.
 * - HTML 주석(작성 메모)은 지운다.
 * - 이미지 파일이 없거나, 'placeholder'·'[작성 자리]' 가 남아 있으면 아무것도 쓰지 않고 실패한다.
 * - 같은 slug 의 글이 이미 있으면 실패한다. --force 일 때만 덮어쓴다.
 *
 * Node 22 의 TypeScript 타입 제거 기능으로 바로 실행한다 (타입 외의 TS 전용 문법은 쓰지 않는다).
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const TIME_ZONE = 'Asia/Seoul';
const CONTENT_DIR = join(process.cwd(), 'content');
const POSTS_DIR = join(CONTENT_DIR, 'posts');
const SERIES_DIR = join(CONTENT_DIR, 'series');
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'];
const USAGE = '사용법: pnpm import:local <원고 .md 경로> [--date <ISO 8601>] [--force]';

interface PublishInfo {
  title: string;
  slug: string;
  seriesTitle?: string;
  seriesOrder?: number;
  thumbnailId?: string;
  tags: string[];
  description: string;
}

interface Manuscript {
  stem: string; // 'socket'
  bodyPath: string;
  publishPath: string;
  imagesDir: string;
}

interface ImageRef {
  id: string; // 'IMG-socket-2'
  alt: string;
  line: string;
}

// ───────────────────────── 원고 읽기

function locateManuscript(bodyPath: string): Manuscript {
  const absolute = resolve(bodyPath);
  if (!existsSync(absolute)) throw new Error(`원고 파일이 없습니다: ${absolute}`);
  const stem = basename(absolute, extname(absolute));
  const draftDir = dirname(absolute);
  return {
    stem,
    bodyPath: absolute,
    publishPath: join(draftDir, `${stem}_publish.md`),
    imagesDir: join(dirname(draftDir), 'images', stem),
  };
}

/** '| 항목 | 내용 |' 표를 { 항목: 내용 } 으로 읽는다. 값의 백틱은 뗀다. */
function readPublishTable(markdown: string): Record<string, string> {
  const rows: Record<string, string> = {};
  for (const line of markdown.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    const [, key, value] = cells;
    if (!key || value === undefined || key === '항목' || /^-+$/.test(key)) continue;
    rows[key] = value.replace(/^`|`$/g, '');
  }
  return rows;
}

/** '## 소개' 아래 첫 문단 */
function readDescription(markdown: string): string {
  const section = markdown.split(/^## 소개.*$/m)[1] ?? '';
  const paragraph = section
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block && !block.startsWith('>') && !block.startsWith('#'));
  return (paragraph ?? '').replace(/\s+/g, ' ');
}

function readPublishInfo(publishPath: string): PublishInfo {
  if (!existsSync(publishPath)) throw new Error(`발행 정보 파일이 없습니다: ${publishPath}`);
  const markdown = readFileSync(publishPath, 'utf-8');
  const table = readPublishTable(markdown);

  const title = table.제목;
  const slug = table.URL;
  const description = readDescription(markdown);
  const missing = [!title && '제목', !slug && 'URL', !description && '## 소개'].filter(Boolean);
  if (!title || !slug || missing.length > 0) {
    throw new Error(`발행 정보에 빠진 값이 있습니다 (${missing.join(', ')}): ${publishPath}`);
  }

  const seriesTitle = table.시리즈 && !table.시리즈.startsWith('없음') ? table.시리즈 : undefined;
  const seriesOrder = Number(markdown.match(/^#\s*(\d+)편/m)?.[1]) || undefined;
  const thumbnailId = table.썸네일?.match(/(IMG-[^/.]+)\.\w+$/)?.[1];
  const tags = (table.태그 ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  return { title, slug, seriesTitle, seriesOrder, thumbnailId, tags, description };
}

// ───────────────────────── 시리즈

/** 시리즈 이름으로 content/series/<slug>.md 를 찾는다. */
function findSeriesSlug(seriesTitle: string): string {
  const files = existsSync(SERIES_DIR) ? readdirSync(SERIES_DIR) : [];
  for (const file of files) {
    const frontmatter = readFileSync(join(SERIES_DIR, file), 'utf-8').split('---')[1] ?? '';
    const title = frontmatter.match(/^title:\s*"?(.+?)"?\s*$/m)?.[1];
    if (title === seriesTitle) return basename(file, '.md');
  }
  throw new Error(
    `시리즈를 찾을 수 없습니다: "${seriesTitle}" (content/series/*.md 의 title 과 같아야 합니다)`,
  );
}

// ───────────────────────── 본문

function extractImageRefs(body: string): ImageRef[] {
  return [...body.matchAll(/^!\[(IMG-[\w-]+?-\d+)\s*([^\]]*)\]\([^)]*\)\s*$/gm)].map((match) => ({
    line: match[0],
    id: match[1] ?? '',
    alt: (match[2] ?? '').trim(),
  }));
}

/** 원고 이미지 폴더에서 IMG-xxx-N 의 png/jpg... 파일을 찾는다 (.svg·.mmd 원본보다 래스터 우선). */
function findImageFile(imagesDir: string, id: string): string | undefined {
  for (const extension of IMAGE_EXTENSIONS) {
    const file = join(imagesDir, `${id}.${extension}`);
    if (existsSync(file)) return file;
  }
  return undefined;
}

function removeLeadingTitle(body: string): string {
  return body.replace(/^\s*#\s+.+\n/, '');
}

function removeHtmlComments(body: string): string {
  return body.replace(/^[ \t]*<!--[\s\S]*?-->[ \t]*\n?/gm, '');
}

/** 연속된 빈 줄을 하나로 줄인다 (주석·이미지 줄을 지운 자리) */
function collapseBlankLines(body: string): string {
  return body.replace(/\n{3,}/g, '\n\n').trim();
}

function findLeftoverMarkers(body: string): string[] {
  const markers = ['placeholder', '[작성 자리]'];
  return markers.filter((marker) => body.includes(marker));
}

// ───────────────────────── 날짜

function toKstYearMonth(isoDate: string): { year: string; month: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(isoDate));
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { year: pick('year'), month: pick('month') };
}

// ───────────────────────── 파일 생성

function renderFrontmatter(fields: Record<string, unknown>, comment: string): string {
  const lines = Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
  return ['---', `# ${comment}`, ...lines, '---'].join('\n');
}

/** 같은 slug 의 글 폴더를 날짜 폴더와 상관없이 찾는다 (content/posts/YYYY/MM/<slug>) */
function findPostDirs(slug: string): string[] {
  if (!existsSync(POSTS_DIR)) return [];
  return readdirSync(POSTS_DIR, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name === slug)
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((dir) => relative(POSTS_DIR, dir).split('/').length === 3);
}

// ───────────────────────── 가져오기

function parseArguments(): { bodyPath: string; date: string; force: boolean } {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      date: { type: 'string' },
      force: { type: 'boolean', default: false },
    },
  });
  const [bodyPath] = positionals;
  if (!bodyPath) throw new Error(USAGE);
  const date = values.date ?? new Date().toISOString();
  if (Number.isNaN(new Date(date).getTime()))
    throw new Error(`--date 형식이 잘못됐습니다: ${date}`);
  return { bodyPath, date, force: values.force ?? false };
}

function main(): void {
  const { bodyPath, date, force } = parseArguments();
  const manuscript = locateManuscript(bodyPath);
  const info = readPublishInfo(manuscript.publishPath);
  const seriesSlug = info.seriesTitle ? findSeriesSlug(info.seriesTitle) : undefined;
  if (seriesSlug && !info.seriesOrder) {
    throw new Error('시리즈 글인데 발행 정보 제목에서 순서("# N편")를 찾지 못했습니다');
  }

  const rawBody = removeHtmlComments(
    removeLeadingTitle(readFileSync(manuscript.bodyPath, 'utf-8')),
  );
  const imageRefs = extractImageRefs(rawBody);

  // 쓰기 전에 모든 문제를 한 번에 모아 보여준다
  const problems: string[] = [];
  const thumbnailFile = info.thumbnailId
    ? findImageFile(manuscript.imagesDir, info.thumbnailId)
    : undefined;
  if (info.thumbnailId && !thumbnailFile) problems.push(`썸네일 파일 없음: ${info.thumbnailId}`);
  for (const ref of imageRefs) {
    if (!findImageFile(manuscript.imagesDir, ref.id)) problems.push(`이미지 파일 없음: ${ref.id}`);
  }

  let body = rawBody;
  for (const ref of imageRefs) {
    const file = findImageFile(manuscript.imagesDir, ref.id);
    if (!file) continue;
    // 썸네일은 글 상단 대표 이미지로 보이므로 본문에서는 뺀다
    const replacement = ref.id === info.thumbnailId ? '' : `![${ref.alt}](./${basename(file)})`;
    body = body.replace(ref.line, replacement);
  }
  body = collapseBlankLines(body);
  for (const marker of findLeftoverMarkers(body)) problems.push(`본문에 '${marker}' 가 남아 있음`);

  if (problems.length > 0) {
    throw new Error(
      `가져오지 않았습니다. 고칠 것 (이미지 폴더: ${manuscript.imagesDir}):\n- ${problems.join('\n- ')}`,
    );
  }

  const existingDirs = findPostDirs(info.slug);
  if (existingDirs.length > 0 && !force) {
    throw new Error(
      `같은 slug 의 글이 이미 있습니다: ${relative(process.cwd(), existingDirs[0] ?? '')} (덮어쓰려면 --force)`,
    );
  }

  const { year, month } = toKstYearMonth(date);
  const targetDir = join(POSTS_DIR, year, month, info.slug);
  const tempDir = `${targetDir}.importing`;

  // 임시 폴더에 완성한 뒤 옮긴다. 중간에 실패해도 반쯤 만든 글이 남지 않는다.
  rmSync(tempDir, { recursive: true, force: true });
  mkdirSync(tempDir, { recursive: true });
  try {
    const copiedIds = new Set([
      ...(info.thumbnailId ? [info.thumbnailId] : []),
      ...imageRefs.map((ref) => ref.id),
    ]);
    for (const id of copiedIds) {
      const file = findImageFile(manuscript.imagesDir, id);
      if (file) copyFileSync(file, join(tempDir, basename(file)));
    }

    const frontmatter = renderFrontmatter(
      {
        title: info.title,
        description: info.description,
        date,
        tags: info.tags,
        series: seriesSlug,
        seriesOrder: seriesSlug ? info.seriesOrder : undefined,
        thumbnail: thumbnailFile ? `./${basename(thumbnailFile)}` : undefined,
      },
      `로컬 원고에서 가져옴: ${basename(dirname(manuscript.bodyPath))}/${basename(manuscript.bodyPath)}`,
    );
    writeFileSync(join(tempDir, 'index.md'), `${frontmatter}\n\n${body}\n`);

    for (const dir of existingDirs) rmSync(dir, { recursive: true, force: true });
    renameSync(tempDir, targetDir);
  } catch (error) {
    rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }

  console.log(
    `글 ${existingDirs.length > 0 ? 'overwritten' : 'created'} ${relative(process.cwd(), targetDir)}`,
  );
  console.log(`  제목: ${info.title}`);
  console.log(`  태그: ${info.tags.join(', ') || '(없음)'}`);
  console.log(`  시리즈: ${seriesSlug ? `${seriesSlug} #${info.seriesOrder}` : '(없음)'}`);
  const bodyImages = imageRefs.filter((ref) => ref.id !== info.thumbnailId);
  console.log(`  이미지: 본문 ${bodyImages.length}개, 썸네일 ${thumbnailFile ? 1 : 0}개`);
  const emptyAlts = bodyImages.filter((ref) => !ref.alt);
  if (emptyAlts.length > 0) {
    console.log(`  참고: 설명(alt)이 없는 이미지 ${emptyAlts.map((ref) => ref.id).join(', ')}`);
  }
}

try {
  main();
} catch (error: unknown) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
