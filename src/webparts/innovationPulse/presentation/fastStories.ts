import { INewsItem } from '../models/NewsModels';
import { compareArticleDates } from './articleDates';

/** Accept only HTTP(S) or server-relative links explicitly stored on the article record. */
export function fastImageUrl(value: string | undefined, page: string): string | undefined {
  const input = (value || '').trim();
  if (!/^(?:https?:\/\/[^/]|\/(?!\/))/i.test(input) || input.includes('\\') || Array.from(input).some(character => character.charCodeAt(0) < 32)) return undefined;
  try {
    const url = new URL(input, page);
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname || url.username || url.password || url.pathname === '/') return undefined;
    return url.href;
  } catch { return undefined; }
}

export function fastStories(items: INewsItem[], page: string, failed?: ReadonlySet<string>): INewsItem[] {
  const seen = new Set<number>();
  return items.slice().sort((a, b) => compareArticleDates(a, b, 'newest')).filter(item => {
    const url = fastImageUrl(item.ArticleImageUrl, page);
    if (!url || failed?.has(url) || !item.Title.trim() || seen.has(item.Id)) return false;
    seen.add(item.Id);
    return true;
  });
}

interface ISentenceSegmenter {
  segment(text: string): Iterable<{ segment: string }>;
}
const Segmenter = (Intl as unknown as { Segmenter?: new(locale: string, options: { granularity: 'sentence' }) => ISentenceSegmenter }).Segmenter;

/** First three completed source sentences, without rewriting the copy. */
export function fastBullets(body?: string): string[] {
  const text = (body || '').trim().replace(/\s+/g, ' ');
  if (!text) return [];
  const pieces = Segmenter ? Array.from(new Segmenter('en-SG', { granularity: 'sentence' }).segment(text), part => part.segment) :
    (text.match(/[^]*?(?:[.!?]+["'’”)}\]]*(?=\s+|$)|$)/g) || []);
  const bullets: string[] = [];
  let pending = '';
  const title = /\b(?:Mr|Mrs|Ms|Mx|Dr|Prof|St|Sr|Jr|No|vs|e\.g|i\.e)\.$/i;
  const acronym = /\b(?:[A-Z]\.){2,}$/;
  const terminator = /[.!?]["'’”)}\]]*$/;
  for (let index = 0; index < pieces.length; index++) {
    const piece = pieces[index].trim();
    if (!piece) continue;
    pending = pending ? pending + ' ' + piece : piece;
    const next = pieces[index + 1]?.trim() || '';
    if (next && (title.test(pending) || (acronym.test(pending) && /^[a-z0-9]/.test(next)))) continue;
    if (!terminator.test(pending)) continue;
    bullets.push(pending);
    if (bullets.length === 3) break;
    pending = '';
  }
  return bullets;
}

export function fastProgress(items: INewsItem[], viewed: ReadonlySet<number>, page: string): { category: string; total: number; read: number; images: string[] }[] {
  const groups = new Map<string, INewsItem[]>();
  for (const item of items) {
    const name = item.Category.trim();
    const group = groups.get(name) || [];
    group.push(item);
    groups.set(name, group);
  }
  return Array.from(groups).sort(([a], [b]) => a.localeCompare(b)).map(([category, rows]) => ({
    category,
    total: rows.length,
    read: rows.filter(item => viewed.has(item.Id)).length,
    images: Array.from(new Set(rows.map(item => fastImageUrl(item.ArticleImageUrl, page)).filter((url): url is string => !!url))).slice(0, 2)
  }));
}

export function fastResumeIndex(items: INewsItem[], viewed: ReadonlySet<number>): number {
  return Math.max(0, items.findIndex(item => !viewed.has(item.Id)));
}
