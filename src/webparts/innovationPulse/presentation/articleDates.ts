import { INewsItem } from '../models/NewsModels';

export type ArticleDateOrder = 'newest' | 'oldest';

/** Match the Singapore calendar days used by the article archive filters. */
export function articleDay(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (isNaN(date.getTime())) return '';
  const singapore = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  return singapore.toISOString().slice(0, 10);
}

export function inArticleDateRange(item: INewsItem, from: string, to: string): boolean {
  if (!from && !to) return true;
  const day = articleDay(item.articledate);
  return !!day && (!from || day >= from) && (!to || day <= to);
}

export function compareArticleDates(a: INewsItem, b: INewsItem, order: ArticleDateOrder): number {
  const dateA = a.articledate ? new Date(a.articledate).getTime() : NaN;
  const dateB = b.articledate ? new Date(b.articledate).getTime() : NaN;
  // Undated articles stay at the end in either direction.
  if (isNaN(dateA) !== isNaN(dateB)) return isNaN(dateA) ? 1 : -1;
  if (!isNaN(dateA) && dateA !== dateB) return order === 'oldest' ? dateA - dateB : dateB - dateA;
  const orderA = Number(String(a.Order || '').replace(/,/g, ''));
  const orderB = Number(String(b.Order || '').replace(/,/g, ''));
  if (!isNaN(orderA) && !isNaN(orderB) && orderA !== orderB) return orderB - orderA;
  return b.Id - a.Id;
}

export function groupArticlesByDate(items: INewsItem[], order: ArticleDateOrder): { day: string; items: INewsItem[] }[] {
  const groups: { day: string; items: INewsItem[] }[] = [];
  items.slice().sort((a, b) => compareArticleDates(a, b, order)).forEach(item => {
    const day = articleDay(item.articledate);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  });
  return groups;
}
