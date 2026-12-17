const fastParam = 'pulseFast';

export function isFastPage(page: string): boolean {
  return new URL(page).searchParams.get(fastParam) === '1';
}

export function fastPageUrl(page: string, active: boolean): string {
  const url = new URL(page);
  if (active) url.searchParams.set(fastParam, '1');
  else url.searchParams.delete(fastParam);
  return url.href;
}
