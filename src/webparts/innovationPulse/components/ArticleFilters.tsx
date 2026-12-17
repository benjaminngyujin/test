import * as React from 'react';
import styles from './ArticleFilters.module.scss';

const useLayoutEffect = typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect;

interface IArticleFiltersProps {
  view: 'categories' | 'dates'; selectedCategories: string[]; categories: { name: string; count: number }[]; totalCategoriesCount: number;
  from: string; to: string; query: string; loading: boolean; resultText: string; invalidRange: boolean;
  onView: (view: 'categories' | 'dates') => void;
  onCategory: (category: string) => void; onClearCategories: () => void; onFrom: (date: string) => void; onTo: (date: string) => void;
  onClearDates: () => void; onClearSearch: () => void; onClearAll: () => void;
  onSearch: () => void; onRefresh: () => void;
}

const Icon: React.FC<{ kind: 'grid' | 'tag' | 'calendar' | 'search' | 'refresh' }> = ({ kind }) => <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.7' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' focusable='false'>
  {kind === 'grid' && <path d='M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' />}
  {kind === 'tag' && <><path d='M20 13 13 20a2 2 0 0 1-2.8 0L3 12.8V4h8.8L20 12.2a.6.6 0 0 1 0 .8Z' /><circle cx='7.5' cy='8.5' r='1' /></>}
  {kind === 'calendar' && <><rect x='3' y='5' width='18' height='16' rx='2' /><path d='M16 3v4M8 3v4M3 11h18M8 15h2M14 15h2' /></>}
  {kind === 'search' && <><circle cx='10.5' cy='10.5' r='6.5' /><path d='m16 16 5 5' /></>}
  {kind === 'refresh' && <><path d='M20 4v6h-6' /><path d='M20 10a8 8 0 1 0-1.6 7' /></>}
</svg>;

const Chevron: React.FC = () => <svg className={styles.chevron} width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' focusable='false'><path d='M7 9.5l5 5 5-5' /></svg>;

function dateLabel(value: string): string {
  return new Date(value + 'T00:00:00').toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' });
}

function showDatePicker(input: HTMLInputElement, onUnavailable: () => void): void {
  input.focus({ preventScroll: true });
  if (typeof input.showPicker !== 'function') { onUnavailable(); return; }
  try { input.showPicker(); }
  catch (error) {
    if (!(error instanceof DOMException) || ['NotAllowedError', 'NotSupportedError', 'InvalidStateError', 'SecurityError'].indexOf(error.name) === -1) throw error;
    onUnavailable();
  }
}

export const ArticleFilters: React.FC<IArticleFiltersProps> = props => {
  const [datesOpen, setDatesOpen] = React.useState(false);
  const [categoriesOpen, setCategoriesOpen] = React.useState(false);
  const [fallbackPicker, setFallbackPicker] = React.useState<'from' | 'to'>();
  const [pointerRestoredFocus, setPointerRestoredFocus] = React.useState<'from' | 'to'>();
  const pointerPicker = React.useRef(false);
  const fromToggle = React.useRef<HTMLButtonElement>(null);
  const toToggle = React.useRef<HTMLButtonElement>(null);
  const fromInput = React.useRef<HTMLInputElement>(null);
  const toInput = React.useRef<HTMLInputElement>(null);
  const hasDates = !!(props.from || props.to);
  const filtered = hasDates || props.selectedCategories.length > 0 || !!props.query;
  const rangeLabel = props.from && props.to ? `${dateLabel(props.from)} – ${dateLabel(props.to)}` : props.from ? `From ${dateLabel(props.from)}` : props.to ? `Until ${dateLabel(props.to)}` : '';
  useLayoutEffect(() => {
    if (fallbackPicker) (fallbackPicker === 'from' ? fromInput : toInput).current?.focus({ preventScroll: true });
  }, [fallbackPicker]);
  const openDatePicker = (picker: 'from' | 'to', pointer: boolean): void => {
    const input = (picker === 'from' ? fromInput : toInput).current;
    if (!input) return;
    pointerPicker.current = pointer;
    setFallbackPicker(undefined);
    showDatePicker(input, () => setFallbackPicker(picker));
  };
  const closeDatePicker = (picker: 'from' | 'to'): void => {
    setFallbackPicker(undefined);
    setPointerRestoredFocus(pointerPicker.current ? picker : undefined);
    (picker === 'from' ? fromToggle : toToggle).current?.focus({ preventScroll: true });
  };
  return <div className={styles.filters}>
    <div className={styles.bar}>
      <div className={styles.views} role='group' aria-label='Article view' data-view={props.view}>
        <button type='button' aria-pressed={props.view === 'categories'} onClick={() => props.onView('categories')}><Icon kind='grid' />Category view</button>
        <button type='button' aria-pressed={props.view === 'dates'} onClick={() => props.onView('dates')}><Icon kind='calendar' />Date view</button>
      </div>
      <div className={styles.actions}>
        <button type='button' className={styles.categoryToggle} aria-expanded={categoriesOpen} data-active={categoriesOpen || props.selectedCategories.length > 0} disabled={props.loading} onClick={() => setCategoriesOpen(!categoriesOpen)}><Icon kind='tag' />Categories{props.selectedCategories.length > 0 && ` (${props.selectedCategories.length})`}<Chevron /></button>
        <button type='button' className={styles.dateToggle} aria-expanded={datesOpen} data-active={hasDates || datesOpen} onClick={() => { setDatesOpen(!datesOpen); setFallbackPicker(undefined); }}><Icon kind='calendar' />{hasDates ? 'Date selected' : 'Date'}<Chevron /></button>
        <button type='button' className={styles.search} onClick={props.onSearch} aria-label='Search articles'><Icon kind='search' />Search</button>
        <button type='button' className={styles.refresh} disabled={props.loading} onClick={props.onRefresh} aria-label='Refresh articles' title='Refresh articles'><Icon kind='refresh' /></button>
      </div>
    </div>
    <div className={styles.categoryPanel} data-open={categoriesOpen} aria-hidden={!categoriesOpen}>
      <div className={styles.categoryPanelInner}>
        <div className={styles.categoryOptions} role='group' aria-label='Filter articles by category'>
          <button type='button' aria-pressed={props.selectedCategories.length === 0} tabIndex={categoriesOpen ? undefined : -1} disabled={props.loading} onClick={props.onClearCategories}>All categories ({props.totalCategoriesCount})</button>
          {props.categories.map(category => <button type='button' key={category.name} aria-pressed={props.selectedCategories.indexOf(category.name) !== -1} tabIndex={categoriesOpen ? undefined : -1} disabled={props.loading} onClick={() => props.onCategory(category.name)}>{category.name} ({category.count})</button>)}
        </div>
      </div>
    </div>
    <div className={styles.categoryPanel} data-open={datesOpen} aria-hidden={!datesOpen}>
      <div className={styles.categoryPanelInner}>
        <div className={styles.categoryOptions} role='group' aria-label='Date filters'>
          <button type='button' aria-pressed={!hasDates} tabIndex={datesOpen ? undefined : -1} onClick={() => { props.onClearDates(); setFallbackPicker(undefined); }}>All Dates</button>
          <div className={styles.dateChoice} data-fallback={fallbackPicker === 'from'} data-pointer-focus={pointerRestoredFocus === 'from'}>
            <button ref={fromToggle} type='button' aria-pressed={!!props.from} tabIndex={datesOpen ? undefined : -1} onClick={event => openDatePicker('from', event.detail > 0)} onBlur={() => setPointerRestoredFocus(undefined)} onKeyDown={() => setPointerRestoredFocus(undefined)}>From{props.from ? ': ' + dateLabel(props.from) : ''}</button>
            <input ref={fromInput} type='date' aria-label='From date' tabIndex={datesOpen && fallbackPicker === 'from' ? 0 : -1} value={props.from} max={props.to || undefined} aria-invalid={props.invalidRange} onChange={event => { props.onFrom(event.currentTarget.value); closeDatePicker('from'); }} onPointerDown={() => { pointerPicker.current = true; }} onKeyDown={event => { pointerPicker.current = false; if (event.key === 'Escape') closeDatePicker('from'); }} />
          </div>
          <div className={styles.dateChoice} data-fallback={fallbackPicker === 'to'} data-pointer-focus={pointerRestoredFocus === 'to'}>
            <button ref={toToggle} type='button' aria-pressed={!!props.to} tabIndex={datesOpen ? undefined : -1} onClick={event => openDatePicker('to', event.detail > 0)} onBlur={() => setPointerRestoredFocus(undefined)} onKeyDown={() => setPointerRestoredFocus(undefined)}>To{props.to ? ': ' + dateLabel(props.to) : ''}</button>
            <input ref={toInput} type='date' aria-label='To date' tabIndex={datesOpen && fallbackPicker === 'to' ? 0 : -1} value={props.to} min={props.from || undefined} aria-invalid={props.invalidRange} onChange={event => { props.onTo(event.currentTarget.value); closeDatePicker('to'); }} onPointerDown={() => { pointerPicker.current = true; }} onKeyDown={event => { pointerPicker.current = false; if (event.key === 'Escape') closeDatePicker('to'); }} />
          </div>
        </div>
      </div>
    </div>
    <div className={styles.summary}>
      <span className={props.invalidRange ? styles.error : styles.count} role='status'>{props.resultText}</span>
      {filtered && <div className={styles.chips} aria-label='Active filters'>
        {props.selectedCategories.map(category => <button type='button' key={category} onClick={() => props.onCategory(category)} aria-label={'Clear category filter: ' + category}>{category}<span aria-hidden='true'>×</span></button>)}
        {hasDates && <button type='button' onClick={props.onClearDates} aria-label='Clear date filter'>{rangeLabel}<span aria-hidden='true'>×</span></button>}
        {props.query && <button type='button' onClick={props.onClearSearch} aria-label={'Clear search filter: ' + props.query}>“{props.query}”<span aria-hidden='true'>×</span></button>}
        <button type='button' className={styles.clearAll} onClick={props.onClearAll}>Clear all</button>
      </div>}
    </div>
  </div>;
};
