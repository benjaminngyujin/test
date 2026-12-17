const articleParam = 'pulseArticle';

// Keep the page path, unrelated SharePoint query parameters and fragment intact.
export function articleUrl(page: string, id?: number): string {
  const url = new URL(page);
  if (id === undefined) url.searchParams.delete(articleParam);
  else url.searchParams.set(articleParam, String(id));
  return url.href;
}

export function articleLinkId(page: string): number | 'invalid' | undefined {
  const values = new URL(page).searchParams.getAll(articleParam);
  if (!values.length) return undefined;
  const value = Number(values[0]);
  return values.length === 1 && /^[1-9]\d*$/.test(values[0]) && Number.isSafeInteger(value) ? value : 'invalid';
}
