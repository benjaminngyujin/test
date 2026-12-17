/* eslint-disable no-void -- Async UI actions handle their errors internally; void marks intentionally unawaited calls. */
import * as React from 'react';
import { bannerForCategory } from '../presentation/categoryBanners';
import { INewsItem, IViewEvent, InteractionType } from '../models/NewsModels';
import { IInnovationPulseProps } from './IInnovationPulseProps';
import styles from './InnovationPulse.module.scss';
import { ArticleDialog } from './ArticleDialog';
import { SignalsSection } from './SignalsSection';
import { AnimatedArticleTile } from './AnimatedArticleTile';
import { NavigationTabs } from './NavigationTabs';
import type { NavigationTab } from './NavigationTabs';
import { ArticleFilters } from './ArticleFilters';
import { FastLauncher, FastView } from './FastLauncher';
import { fastPageUrl, isFastPage } from '../presentation/fastRoute';
import { articleLinkId, articleUrl } from '../presentation/articleLinks';
import { dataCopy } from '../presentation/dataCopy';
import { PulseDataError } from '../services/PulseDataError';
import { articleDay, compareArticleDates, groupArticlesByDate, inArticleDateRange } from '../presentation/articleDates';

// eslint-disable-next-line @typescript-eslint/no-var-requires -- Webpack resolves the bundled image URL.
const headerWordmark: string = require('../assets/innovation-pulse-daily.svg');

interface IState { articleView: 'categories' | 'dates'; dateFrom: string; dateTo: string; introExiting: boolean; introPending: boolean; introAnimationDone: boolean; items: INewsItem[]; loading: boolean; refreshing: boolean; refreshNotice: string; fastOpen: boolean; categoryLoading: boolean; canViewInsights: boolean; error: string; selected: INewsItem | undefined; linkError: string; shareStatus: 'copied' | 'manual' | ''; activeTab: NavigationTab; viewEvents: IViewEvent[]; insightsLoading: boolean; insightsError: string; monthFilter: string; trackingError: string; searchOpen: boolean; searchQuery: string; appliedSearchQuery: string; categoryFilter: string[]; exportOpen: boolean; exportMonth: string; }
interface ICategoryImagePlaceholderProps { category: string; className: string; }
const CategoryImagePlaceholder: React.FC<ICategoryImagePlaceholderProps> = ({ category, className }) => {
  const text = (category || 'Innovation').trim() || 'Innovation';
  return <div className={className} style={{ backgroundImage: `url("${bannerForCategory(text)}")` }}
    role='img' aria-label={text + ' category placeholder'}>
    <span className={styles.placeholderLabel}>{text}</span>
  </div>;
};

export default class InnovationPulse extends React.Component<IInnovationPulseProps, IState> {
  private disposed = false;
  private storySource: HTMLElement | undefined;
  private newsRequest = 0;
  private insightsRequest = 0;
  private initialScrollFrame: number | undefined;
  private previousScrollRestoration: ScrollRestoration | undefined;
  private initialScrollFinished = false;
  private introFinished = false;
  public state: IState = { articleView: 'categories', dateFrom: '', dateTo: '', introExiting: false, introPending: true, introAnimationDone: false, items: [], loading: true, refreshing: false, refreshNotice: '', fastOpen: false, categoryLoading: false, canViewInsights: false, error: '', selected: undefined, linkError: '', shareStatus: '', activeTab: 'articles', viewEvents: [], insightsLoading: false, insightsError: '', monthFilter: 'all', trackingError: '', searchOpen: false, searchQuery: '', appliedSearchQuery: '', categoryFilter: [], exportOpen: false, exportMonth: 'all' };

  private finishInitialScroll = (): void => {
    this.initialScrollFrame = window.requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      this.initialScrollFrame = undefined;
      this.initialScrollFinished = true;
      if (this.introFinished) this.restoreScrollPolicy();
    });
  };
  private restoreScrollPolicy = (): void => {
    if (this.previousScrollRestoration && window.history.scrollRestoration === 'manual') window.history.scrollRestoration = this.previousScrollRestoration;
    this.previousScrollRestoration = undefined;
  };
  public componentDidMount(): void {
    window.addEventListener('popstate', this.syncArticleLocation);
    if ('scrollRestoration' in window.history) {
      this.previousScrollRestoration = window.history.scrollRestoration;
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
    if (document.readyState === 'complete') this.finishInitialScroll();
    else window.addEventListener('load', this.finishInitialScroll, { once: true });
    void this.loadNews(); void this.checkInsightsAccess(); void this.trackInteraction({ Id: 0, Title: 'Innovation Pulse' }, 'Page view');
  }
  public componentWillUnmount(): void {
    this.disposed = true;
    window.removeEventListener('popstate', this.syncArticleLocation);
    window.removeEventListener('load', this.finishInitialScroll);
    if (this.initialScrollFrame !== undefined) window.cancelAnimationFrame(this.initialScrollFrame);
    this.restoreScrollPolicy();
  }

  private errorMessage(error: unknown): string { return error instanceof Error ? error.message : dataCopy.unexpectedError; }

  private async checkInsightsAccess(): Promise<void> {
    try {
      const canViewInsights = await this.props.service.canReadInsights();
      if (!this.disposed) this.setState({ canViewInsights });
    } catch (error) {
      if (!this.disposed) this.setState({ canViewInsights: false, insightsError: this.errorMessage(error) });
    }
  }

  private async loadNews(): Promise<void> {
    const request = ++this.newsRequest;
    const hasArticles = this.state.items.length > 0;
    this.setState({ loading: !hasArticles, refreshing: hasArticles, refreshNotice: '', error: '' });
    try {
      const items = await this.props.service.getNews();
      if (!this.disposed && request === this.newsRequest) this.setState({ items, loading: false, refreshing: false, introExiting: this.state.introPending && this.state.introAnimationDone }, this.syncArticleLocation);
    } catch (error) {
      if (this.disposed || request !== this.newsRequest) return;
      const message = this.errorMessage(error);
      // A brief network failure leaves the current view intact. Do not retain refused or misconfigured data.
      const temporary = error instanceof PulseDataError && error.kind === 'temporary';
      if (hasArticles && temporary) {
        this.setState({ loading: false, refreshing: false, refreshNotice: "Couldn't refresh. Showing the last loaded articles." });
      } else {
        this.setState({ items: [], selected: undefined, loading: false, refreshing: false, error: message, introExiting: this.state.introPending && this.state.introAnimationDone });
      }
    }
  }

  private async trackInteraction(item: { Id: number; Title: string; sourceurl?: string }, interactionType: InteractionType): Promise<void> {
    try {
      await this.props.service.track(item, interactionType);
      if (!this.disposed) {
        this.setState({ trackingError: '' });
        if (this.state.activeTab === 'insights' && this.state.canViewInsights) await this.loadInsights();
      }
    } catch (error) {
      if (!this.disposed) this.setState({ trackingError: this.errorMessage(error) });
    }
  }

  private async loadInsights(): Promise<void> {
    if (!this.state.canViewInsights || this.disposed) return;
    const request = ++this.insightsRequest;
    this.setState({ insightsLoading: true, insightsError: '' });
    try {
      const viewEvents = await this.props.service.getViews();
      if (!this.disposed && request === this.insightsRequest) this.setState({ viewEvents, insightsLoading: false });
    } catch (error) {
      if (!this.disposed && request === this.insightsRequest) this.setState({ viewEvents: [], insightsLoading: false, insightsError: this.errorMessage(error) });
    }
  }

  private pushedArticleUrl = '';
  private pushedFastUrl = '';
  private fastOriginScroll = 0;
  private fastLauncher = React.createRef<HTMLButtonElement>();
  private openFast = (): void => {
    this.fastOriginScroll = window.scrollY;
    const page = fastPageUrl(window.location.href, true);
    this.pushedFastUrl = page;
    window.history.pushState(window.history.state, '', page);
    this.syncArticleLocation();
  };
  private closeFast = (): void => {
    const page = window.location.href;
    const next = fastPageUrl(articleUrl(page), false);
    if (page === this.pushedFastUrl) window.history.back();
    else {
      window.history.replaceState(window.history.state, '', next);
      this.syncArticleLocation();
    }
  };
  private syncArticleLocation = (): void => {
    if (this.disposed || this.state.introPending) return;
    const fastOpen = isFastPage(window.location.href);
    if (fastOpen !== this.state.fastOpen) {
      this.setState({ fastOpen, activeTab: 'articles' }, () => {
        window.scrollTo(0, fastOpen ? 0 : this.fastOriginScroll);
        if (!fastOpen) this.fastLauncher.current?.focus({ preventScroll: true });
      });
    }
    if (this.state.loading || this.state.error) return;
    const id = articleLinkId(window.location.href);
    const item = typeof id === 'number' ? this.state.items.find(article => article.Id === id) : undefined;
    if (item && this.state.selected?.Id === item.Id) return;
    this.storySource = undefined;
    this.setState({
      selected: item, shareStatus: '',
      linkError: id === undefined || item ? '' : 'This article is unavailable. The link may be invalid or the article may no longer be in this feed.'
    });
    if (item && this.state.activeTab !== 'articles') this.setState({ activeTab: 'articles' });
  };
  private openStory = (item: INewsItem, source?: HTMLElement): void => {
    const next = articleUrl(window.location.href, item.Id);
    if (next !== window.location.href) {
      if (articleLinkId(window.location.href) === undefined) {
        window.history.pushState(window.history.state, '', next);
        this.pushedArticleUrl = next;
      } else {
        window.history.replaceState(window.history.state, '', next);
      }
    }
    this.storySource = source;
    this.setState({ selected: item, shareStatus: '', linkError: '', trackingError: '' });
    void this.trackInteraction(item, 'Tile click');
  };
  private closeStory = (): void => {
    const page = window.location.href;
    if (page === this.pushedArticleUrl) window.history.back();
    else window.history.replaceState(window.history.state, '', articleUrl(page));
    this.setState({ selected: undefined, shareStatus: '', linkError: '' });
  };
  private copyArticleLink = async (): Promise<void> => {
    const item = this.state.selected;
    if (!item) return;
    const currentUrl = articleUrl(window.location.href, item.Id);
    let shareStatus: 'manual' | 'copied' = 'manual';
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(currentUrl);
        shareStatus = 'copied';
      }
    } catch { /* A read-only field provides a manual fallback. */ }
    if (!this.disposed && this.state.selected?.Id === item.Id) this.setState({ shareStatus });
  };
  private closeSearch = (): void => this.setState({ searchOpen: false, searchQuery: this.state.appliedSearchQuery });
  private clearSearchFilter = (): void => this.setState({ searchQuery: '', appliedSearchQuery: '', searchOpen: false });
  private openSearch = (): void => this.setState({ searchOpen: true, searchQuery: this.state.appliedSearchQuery });
  private submitSearch = (event: React.FormEvent<HTMLFormElement>): void => { event.preventDefault(); this.setState({ appliedSearchQuery: this.state.searchQuery.trim(), searchOpen: false }); };
  private toggleCategory = (category: string): void => this.setState(state => ({
    categoryFilter: state.categoryFilter.indexOf(category) === -1
      ? [...state.categoryFilter, category]
      : state.categoryFilter.filter(selected => selected !== category)
  }));
  private openExport = (): void => this.setState({ exportOpen: true, exportMonth: this.state.monthFilter });
  private closeExport = (): void => this.setState({ exportOpen: false });
  private exportCsv = (): void => {
    const month = this.state.exportMonth;
    const events = this.state.viewEvents.filter(event => month === 'all' || this.monthKey(event.ViewedAt) === month);
    const headers = ['Article', 'Interaction', 'Reader', 'Account', 'Viewed at'];
    const quote = (value: string): string => { const safe = /^[\s]*[=+\-@]/.test(value) ? "'" + value : value; return '"' + safe.replace(/"/g, '""') + '"'; };
    const rows = [headers, ...events.map(event => [event.Title || '', this.interactionType(event), event.ViewerName || 'Unknown user', event.ViewerAccount || 'Unknown account', event.ViewedAt || ''])];
    const csv = '\uFEFF' + rows.map(row => row.map(value => quote(String(value))).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'innovation-pulse-insights-' + (month === 'all' ? 'all-months' : month) + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    this.closeExport();
  };
  private headerTitle = React.createRef<HTMLParagraphElement>();
  private completeIntroExit = (): void => { if (!this.disposed) { this.introFinished = true; if (this.initialScrollFinished) this.restoreScrollPolicy(); this.setState({ introPending: false, introExiting: false }, this.syncArticleLocation); } };
  private finishIntro = (): void => { if (!this.disposed) this.setState({ introAnimationDone: true, introExiting: !this.state.loading }); };
  private switchTab = (tab: NavigationTab): void => { if (tab === this.state.activeTab || (tab === 'insights' && !this.state.canViewInsights)) return; this.setState({ activeTab: tab }); if (tab === 'insights') void this.loadInsights(); };
  private getSourceUrl(value?: string | { Url?: string; Description?: string }): string { return typeof value === 'string' ? value.trim() : value && value.Url ? value.Url.trim() : ''; }
  private safeUrl(value?: string | { Url?: string; Description?: string }): boolean { const url = this.getSourceUrl(value); return url.indexOf('https://') === 0 || url.indexOf('http://') === 0; }
  private monthKey(value?: string): string { if (!value) return ''; const date = new Date(value); if (isNaN(date.getTime())) return ''; return date.getFullYear() + '-' + ('0' + (date.getMonth() + 1)).slice(-2); }
  private monthLabel(key: string): string { const parts = key.split('-'); return new Date(Number(parts[0]), Number(parts[1]) - 1, 1).toLocaleString(undefined, { month: 'long', year: 'numeric' }); }
  private formatDate(value?: string): string { if (!value) return 'Date unavailable'; const date = new Date(value); return isNaN(date.getTime()) ? value : date.toLocaleString(); }
  private dateOnly(value?: string): string {
    if (!value) return '';
    const iso = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return iso ? iso[1] : value;
  }
  private interactionType(event: IViewEvent): InteractionType { return event.InteractionType === 'Page view' ? 'Page view' : event.InteractionType === 'Source article click' ? 'Source article click' : 'Tile click'; }
  private categoryFor(item: INewsItem): string { return (item.Category || '').trim() || 'Uncategorized'; }
  private latestFirst(a: INewsItem, b: INewsItem): number {
    return compareArticleDates(a, b, 'newest');
  }

  private matchesSearch(item: INewsItem, query: string): boolean {
    if (!query) return true;
    const searchable = [item.Title || '', item.articlebody || '', item.articledate || '', this.categoryFor(item), this.getSourceUrl(item.sourceurl), item.SubCategory, item.Region, item.Country, item.SourcePublisher, item.DBSImplication].join(' ').toLowerCase();
    return searchable.indexOf(query) !== -1;
  }

  private renderCard = (item: INewsItem, index: number, columns: number): React.ReactElement => <AnimatedArticleTile index={index} columns={columns} type='button' className={styles.card} key={item.Id} onClick={event => this.openStory(item, event.currentTarget)} aria-haspopup="dialog"><span className={styles.cardImageFrame} data-article-image>{item.ArticleImageUrl && <img referrerPolicy="no-referrer" src={item.ArticleImageUrl} alt='' loading='lazy' onError={event => { event.currentTarget.style.display = 'none'; const fallback = event.currentTarget.nextElementSibling as HTMLElement; if (fallback) fallback.style.display = 'flex'; }} />}<CategoryImagePlaceholder className={styles.cardImageFallback} category={item.Category} /></span><strong>{item.Title}</strong>{item.articledate && <span className={styles.date}>{articleDay(item.articledate) || 'Date unavailable'}</span>}{this.state.articleView === 'dates' && <span className={styles.date}>{this.categoryFor(item)}</span>}{item.articlebody && <span className={styles.summary}>{item.articlebody.length > 300 ? item.articlebody.slice(0, 300) + '…' : item.articlebody}</span>}</AnimatedArticleTile>;
  private openHighlight = (event: React.MouseEvent<HTMLAnchorElement>, item: INewsItem): void => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    this.openStory(item, event.currentTarget);
  };
  private newsHighlights(): { title: string; note: string; empty: string; items: INewsItem[] }[] {
    const sorted = this.state.items.slice().sort((a, b) => this.latestFirst(a, b));
    const region = (item: INewsItem): string => (item.Region || '').trim().toLowerCase();
    const topFive = (match: (item: INewsItem) => boolean): INewsItem[] => {
      const seen = new Set<number>();
      return sorted.filter(item => {
        if (!match(item) || seen.has(item.Id)) return false;
        seen.add(item.Id);
        return true;
      }).slice(0, 5);
    };
    return [
      { title: 'Global Top 5', note: 'Latest outside Asia-Pacific', empty: 'No news from outside Asia-Pacific is available yet.', items: topFive(item => region(item) !== '' && region(item) !== 'asia-pacific') },
      { title: 'Regional Top 5', note: 'Latest in Asia-Pacific', empty: 'No Asia-Pacific news is available yet.', items: topFive(item => region(item) === 'asia-pacific') }
    ];
  }

  public render(): React.ReactElement<IInnovationPulseProps> {
    const { articleView, dateFrom, dateTo, items, loading, categoryLoading, canViewInsights, error, selected, activeTab, viewEvents, insightsLoading, insightsError, monthFilter, trackingError, searchOpen, searchQuery, appliedSearchQuery, categoryFilter, exportOpen, exportMonth } = this.state;
    const query = appliedSearchQuery.trim().toLowerCase();
    const categories = Array.from(new Set(items.map(item => this.categoryFor(item)))).sort((a, b) => a.localeCompare(b));
    const articleTags = selected ? [
      { label: 'Category', value: selected.Category }, { label: 'Subcategory', value: selected.SubCategory },
      { label: 'Region', value: selected.Region }, { label: 'Country', value: selected.Country },
      { label: 'Publisher', value: selected.SourcePublisher },
      { label: 'Source date', value: this.dateOnly(selected.SourcePublishDate) },
      { label: 'Uploaded', value: this.dateOnly(selected.articledate) },
      { label: 'In DIB', value: selected.InDib ? 'Yes' : 'No' }
    ].filter(tag => tag.value) : [];
    const invalidDateRange = !!dateFrom && !!dateTo && dateFrom > dateTo;
    const eligibleItems = items.filter(item => !invalidDateRange && this.matchesSearch(item, query) && inArticleDateRange(item, dateFrom, dateTo));
    const matchingItems = eligibleItems.filter(item => categoryFilter.length === 0 || categoryFilter.indexOf(this.categoryFor(item)) !== -1);
    const categoryCounts = categories.map(category => ({ name: category, count: eligibleItems.filter(item => this.categoryFor(item) === category).length }));
    const isOverview = articleView === 'categories' && categoryFilter.length === 0 && !query && !dateFrom && !dateTo;
    const dateSections = articleView === 'dates' ? groupArticlesByDate(matchingItems, 'newest') : [];
    const visibleCategories = categoryFilter.length === 0 ? categories : categories.filter(category => categoryFilter.indexOf(category) !== -1);
    const categorySections = visibleCategories.map(category => { const categoryItems = matchingItems.filter(item => this.categoryFor(item) === category).sort((a, b) => compareArticleDates(a, b, 'newest')); return { category, total: categoryItems.length, items: isOverview ? categoryItems.slice(0, 4) : categoryItems }; }).filter(section => section.items.length > 0);

    const months = Array.from(new Set(viewEvents.map(event => this.monthKey(event.ViewedAt)).filter(Boolean))).sort().reverse();
    const visibleEvents = viewEvents.filter(event => monthFilter === 'all' || this.monthKey(event.ViewedAt) === monthFilter);
    const pageViewEvents = visibleEvents.filter(event => this.interactionType(event) === 'Page view');
    const clickEvents = visibleEvents.filter(event => this.interactionType(event) !== 'Page view');
    const visitors = new Set(pageViewEvents.map(event => (event.ViewerAccount || event.ViewerName || '').toLowerCase()).filter(Boolean));
    const categoryTotals: { [key: string]: { tileClicks: number; sourceOpens: number } } = {};
    visibleEvents.forEach(event => {
      if (this.interactionType(event) === 'Page view') return;
      const item = items.find(article => String(article.Id) === String(event.ArticleId)) || items.find(article => article.Title === event.Title);
      const category = item ? this.categoryFor(item) : 'Unknown category';
      if (!categoryTotals[category]) categoryTotals[category] = { tileClicks: 0, sourceOpens: 0 };
      if (this.interactionType(event) === 'Source article click') categoryTotals[category].sourceOpens += 1;
      else categoryTotals[category].tileClicks += 1;
    });
    const categoryBreakdown = Object.keys(categoryTotals).map(category => ({ category, ...categoryTotals[category] })).sort((a, b) => (b.tileClicks + b.sourceOpens) - (a.tileClicks + a.sourceOpens) || a.category.localeCompare(b.category));
    const monthlyTotals: { [key: string]: { tileClicks: number; sourceOpens: number; pageViews: number } } = {};
    viewEvents.forEach(event => {
      const month = this.monthKey(event.ViewedAt);
      if (!month) return;
      if (!monthlyTotals[month]) monthlyTotals[month] = { tileClicks: 0, sourceOpens: 0, pageViews: 0 };
      if (this.interactionType(event) === 'Page view') monthlyTotals[month].pageViews += 1;
      else if (this.interactionType(event) === 'Source article click') monthlyTotals[month].sourceOpens += 1;
      else monthlyTotals[month].tileClicks += 1;
    });
    const monthIndex = (month: string): number => { const parts = month.split('-'); return Number(parts[0]) * 12 + Number(parts[1]) - 1; };
    const monthFromIndex = (index: number): string => { const year = Math.floor(index / 12); const month = index % 12 + 1; return year + '-' + ('0' + month).slice(-2); };
    const availableMonths = Object.keys(monthlyTotals).sort();
    let chartStart = availableMonths.length ? monthIndex(availableMonths[0]) : 0;
    let chartEnd = availableMonths.length ? monthIndex(availableMonths[availableMonths.length - 1]) : -1;
    if (monthFilter !== 'all') { chartEnd = monthIndex(monthFilter); chartStart = chartEnd - 1; }
    else if (chartStart === chartEnd && chartEnd >= 0) chartStart -= 1;
    const engagementByMonth: { month: string; tileClicks: number; sourceOpens: number; pageViews: number }[] = [];
    for (let index = chartStart; index <= chartEnd; index += 1) { const month = monthFromIndex(index); engagementByMonth.push({ month, tileClicks: monthlyTotals[month] ? monthlyTotals[month].tileClicks : 0, sourceOpens: monthlyTotals[month] ? monthlyTotals[month].sourceOpens : 0, pageViews: monthlyTotals[month] ? monthlyTotals[month].pageViews : 0 }); }
    const engagementMax = Math.max(1, ...engagementByMonth.map(row => Math.max(row.tileClicks, row.sourceOpens, row.pageViews)));
    const rawTick = engagementMax / 4;
    const tickMagnitude = Math.pow(10, Math.floor(Math.log(rawTick) / Math.LN10));
    const tickFactor = rawTick / tickMagnitude;
    const engagementTickStep = Math.max(1, (tickFactor <= 1 ? 1 : tickFactor <= 2 ? 2 : tickFactor <= 5 ? 5 : 10) * tickMagnitude);
    const engagementAxisMax = Math.max(engagementTickStep, Math.ceil(engagementMax / engagementTickStep) * engagementTickStep);
    const engagementTicks: number[] = [];
    for (let value = 0; value <= engagementAxisMax; value += engagementTickStep) engagementTicks.push(value);
    const chartLeft = 58;
    const chartTop = 18;
    const chartWidth = 700;
    const chartHeight = 190;
    const chartX = (index: number): number => chartLeft + (engagementByMonth.length < 2 ? chartWidth / 2 : index * chartWidth / (engagementByMonth.length - 1));
    const chartY = (value: number): number => chartTop + chartHeight - value * chartHeight / engagementAxisMax;
    const tileLine = engagementByMonth.map((row, index) => chartX(index) + ',' + chartY(row.tileClicks)).join(' ');
    const sourceLine = engagementByMonth.map((row, index) => chartX(index) + ',' + chartY(row.sourceOpens)).join(' ');
    const pageLine = engagementByMonth.map((row, index) => chartX(index) + ',' + chartY(row.pageViews)).join(' ');
    const monthLabelStep = Math.max(1, Math.ceil(engagementByMonth.length / 8));
    const categoryMax = Math.max(1, ...categoryBreakdown.map(row => row.tileClicks + row.sourceOpens));
    const categoryChartHeight = Math.max(56, categoryBreakdown.length * 42);
    const tileEvents = clickEvents.filter(event => this.interactionType(event) === 'Tile click');
    const sourceEvents = clickEvents.filter(event => this.interactionType(event) === 'Source article click');
    const readers = new Set(clickEvents.map(event => (event.ViewerAccount || event.ViewerName || '').toLowerCase()).filter(Boolean));
    const perArticle: { [key: string]: { title: string; tileClicks: number; sourceOpens: number } } = {};
    items.forEach(item => { perArticle[String(item.Id)] = { title: item.Title, tileClicks: 0, sourceOpens: 0 }; });
    visibleEvents.forEach(event => {
      if (this.interactionType(event) === 'Page view') return;
      const key = String(event.ArticleId || event.Title);
      if (!perArticle[key]) perArticle[key] = { title: event.Title, tileClicks: 0, sourceOpens: 0 };
      if (this.interactionType(event) === 'Source article click') perArticle[key].sourceOpens += 1;
      else perArticle[key].tileClicks += 1;
    });
    const rankedArticles = Object.keys(perArticle).map(key => perArticle[key]).filter(article => article.sourceOpens + article.tileClicks > 0).sort((a, b) => (b.sourceOpens + b.tileClicks) - (a.sourceOpens + a.tileClicks) || b.sourceOpens - a.sourceOpens || b.tileClicks - a.tileClicks || a.title.localeCompare(b.title)).slice(0, 5);

    const showLoadingScreen = this.state.introPending;
    return <main className={this.state.fastOpen ? styles.fastMain : styles.page} aria-busy={showLoadingScreen}>
      {!canViewInsights && insightsError && <p className={styles.message} role='status'>{insightsError}</p>}
      {this.state.fastOpen ? <FastView items={matchingItems} loading={loading} error={error} onBack={this.closeFast} onRead={this.openStory} linkError={this.state.linkError} /> : <React.Fragment>
      <header className={styles.pageHeader + (activeTab === 'articles' ? ' ' + styles.articlePageHeader : '')} style={showLoadingScreen ? { visibility: 'hidden' } : undefined} aria-hidden={showLoadingScreen || undefined}>
        <p ref={this.headerTitle} className={styles.headerTitle}>
          <img src={headerWordmark} alt='Innovation Pulse Daily' width={212} height={26} />
        </p>
        {!showLoadingScreen && <NavigationTabs activeTab={activeTab} canViewInsights={canViewInsights} onChange={this.switchTab} />}
      </header>
      {showLoadingScreen && <SignalsSection loading onComplete={this.finishIntro} exiting={this.state.introExiting} titleTarget={this.headerTitle} onExitComplete={this.completeIntroExit} />}
      {!showLoadingScreen && activeTab === 'articles' && <section role='tabpanel' aria-label='Articles'>
        {this.state.linkError && <p className={styles.notice} role='status'>{this.state.linkError} <button type='button' onClick={this.closeStory}>Dismiss</button></p>}
        <div className={styles.articleTop}>
        <ArticleFilters
          view={articleView} selectedCategories={categoryFilter} categories={categoryCounts} totalCategoriesCount={eligibleItems.length}
          from={dateFrom} to={dateTo} query={appliedSearchQuery} loading={loading || categoryLoading || this.state.refreshing}
          resultText={invalidDateRange ? 'Choose an end date on or after the start date.' : loading ? 'Loading news…' : error ? 'News unavailable' : `${matchingItems.length} article${matchingItems.length === 1 ? '' : 's'}`}
          invalidRange={invalidDateRange}
          onView={view => this.setState({ articleView: view })}
          onCategory={this.toggleCategory} onClearCategories={() => this.setState({ categoryFilter: [] })} onFrom={from => this.setState({ dateFrom: from })} onTo={to => this.setState({ dateTo: to })}
          onClearDates={() => this.setState({ dateFrom: '', dateTo: '' })} onClearSearch={this.clearSearchFilter}
          onClearAll={() => this.setState({ categoryFilter: [], dateFrom: '', dateTo: '', appliedSearchQuery: '', searchQuery: '' })}
          onSearch={this.openSearch} onRefresh={() => void this.loadNews()} />
        </div>
        {this.state.refreshNotice && <p className={styles.notice} role='status'>{this.state.refreshNotice}</p>}
        {trackingError && <p className={styles.notice} role='status'>This interaction wasn&apos;t recorded. {trackingError}</p>}
        {(loading || categoryLoading) && <div className={styles.programLoading} role='status'><span className={styles.programLoadingIcon} aria-hidden='true' /><span>Loading articles...</span></div>}
        {!loading && !categoryLoading && error && <p className={styles.message} role='alert'>News could not be loaded: {error}</p>}
        {!loading && !categoryLoading && !error && items.length === 0 && <p className={styles.message}>{dataCopy.noNews}</p>}
        {!loading && !categoryLoading && !error && items.length > 0 && !invalidDateRange && matchingItems.length === 0 && <p className={styles.message}>No articles match these filters.</p>}
        {!loading && !categoryLoading && !error && isOverview && <div className={styles.newsHighlights}>{this.newsHighlights().map(section => <section className={styles.categorySection} key={section.title} aria-label={section.title}><div className={styles.categoryHeading}><h2>{section.title}</h2><span>{section.note}</span></div>{section.items.length ? <ul className={styles.highlightList} role='list'>{section.items.map(item => <li key={item.Id}><a href={articleUrl(window.location.href, item.Id)} aria-haspopup='dialog' onClick={event => this.openHighlight(event, item)}>{item.Title}</a></li>)}</ul> : <p className={styles.message}>{section.empty}</p>}</section>)}</div>}
        {!loading && !categoryLoading && !error && articleView === 'categories' && categorySections.length > 0 && <div className={styles.categorySections}>{categorySections.map(section => <section className={styles.categorySection} key={section.category} aria-label={section.category + ' articles'}><div className={styles.categoryHeading}><h2>{section.category}</h2>{section.total > section.items.length && <button type='button' className={styles.refresh} onClick={() => this.setState({ categoryFilter: [section.category] })} aria-label={'View all ' + section.category + ' articles'}>View all</button>}</div><div className={styles.grid}>{section.items.map((item, index) => this.renderCard(item, index, 4))}</div></section>)}</div>}
        {!loading && !categoryLoading && !error && articleView === 'dates' && <div className={styles.categorySections}>{dateSections.map(section => <section className={styles.categorySection} key={section.day || 'undated'} aria-label={section.day || 'Date unavailable'}><div className={styles.categoryHeading}><h2>{section.day ? new Date(section.day + 'T00:00:00+08:00').toLocaleDateString('en-SG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Singapore' }) : 'Date unavailable'}</h2><span>{section.items.length} article{section.items.length === 1 ? '' : 's'}</span></div><div className={styles.grid}>{section.items.map((item, index) => this.renderCard(item, index, 4))}</div></section>)}</div>}
      </section>}
      {!showLoadingScreen && activeTab === 'articles' && <FastLauncher ref={this.fastLauncher} onOpen={this.openFast} />}
      {!showLoadingScreen && activeTab === 'insights' && canViewInsights && <section role='tabpanel' aria-label='Article insights' className={styles.dashboard}><div className={styles.dashboardHeader}><div><h2>Article insights</h2><p>Page visits and article clicks are tracked separately.</p></div><div className={styles.insightControls}><label className={styles.monthControl}>Month<select value={monthFilter} onChange={event => this.setState({ monthFilter: event.currentTarget.value })}><option value='all'>All months</option>{months.map(month => <option key={month} value={month}>{this.monthLabel(month)}</option>)}</select></label><button type='button' className={styles.exportButton} onClick={this.openExport}>Export to CSV</button></div></div><p className={styles.privacyNote}>{dataCopy.insightsPrivacy}</p>{insightsLoading && <p className={styles.message} role='status'>Loading interaction records…</p>}{!insightsLoading && insightsError && <p className={styles.message} role='alert'>Insights couldn&apos;t be loaded: {insightsError}</p>}{!insightsLoading && !insightsError && <React.Fragment><div className={styles.metrics}><article className={styles.metric}><span>Page views</span><strong>{pageViewEvents.length}</strong></article><article className={styles.metric}><span>Unique visitors</span><strong>{visitors.size}</strong></article><article className={styles.metric}><span>Tile clicks</span><strong>{tileEvents.length}</strong></article><article className={styles.metric}><span>Source article opens</span><strong>{sourceEvents.length}</strong></article><article className={styles.metric}><span>Distinct clickers</span><strong>{readers.size}</strong></article></div><section className={styles.analyticsSection}><h3>Opens by article</h3>{rankedArticles.length === 0 ? <p className={styles.message}>No article clicks were recorded for this period.</p> : <div className={styles.tableWrap}><table className={styles.eventsTable}><thead><tr><th>Article</th><th>Total clicks</th><th>Tile clicks</th><th>Source opens</th></tr></thead><tbody>{rankedArticles.map(article => <tr key={article.title}><td>{article.title}</td><td>{article.tileClicks + article.sourceOpens}</td><td>{article.tileClicks}</td><td>{article.sourceOpens}</td></tr>)}</tbody></table></div>}</section><section className={styles.analyticsSection}><h3>Visits and clicks over time</h3>{engagementByMonth.length === 0 ? <p className={styles.message}>No dated interactions were recorded for this period.</p> : <div className={styles.chartWrap}><svg className={styles.chartSvg} viewBox='0 0 800 250' role='img' aria-label='Monthly page views, tile clicks and source article opens'><text x='10' y='14' className={styles.chartAxis}>Interactions</text>{engagementTicks.map(value => { const y = chartY(value); return <g key={value}><line x1={chartLeft} y1={y} x2={chartLeft + chartWidth} y2={y} className={styles.chartGridline}/><text x={chartLeft - 10} y={y + 4} textAnchor='end' className={styles.chartAxis}>{value}</text></g>; })}<polyline points={tileLine} className={styles.tileLine}/><polyline points={sourceLine} className={styles.sourceLine}/><polyline points={pageLine} className={styles.sourceLine} style={{ stroke: '#2b8a66' }}/>{engagementByMonth.map((row,index) => <g key={row.month}><circle cx={chartX(index)} cy={chartY(row.tileClicks)} r='4' className={styles.tilePoint}><title>{this.monthLabel(row.month)}: {row.tileClicks} tile clicks</title></circle><circle cx={chartX(index)} cy={chartY(row.sourceOpens)} r='4' className={styles.sourcePoint}><title>{this.monthLabel(row.month)}: {row.sourceOpens} source opens</title></circle><circle cx={chartX(index)} cy={chartY(row.pageViews)} r='4' className={styles.sourcePoint} style={{ fill: '#2b8a66' }}><title>{this.monthLabel(row.month)}: {row.pageViews} page views</title></circle>{(index % monthLabelStep === 0 || index === engagementByMonth.length - 1) && <text x={chartX(index)} y={chartTop + chartHeight + 24} textAnchor='middle' className={styles.chartAxis}>{this.monthLabel(row.month)}</text>}</g>)}</svg><div className={styles.chartLegend}><span><i className={styles.tileLegend}/>Tile clicks</span><span><i className={styles.sourceLegend}/>Source opens</span><span><i className={styles.sourceLegend} style={{ backgroundColor: '#2b8a66' }}/>Page views</span></div></div>}</section><section className={styles.analyticsSection}><h3>Interactions by category</h3>{categoryBreakdown.length === 0 ? <p className={styles.message}>No category interactions were recorded for this period.</p> : <div className={styles.chartWrap}><svg className={styles.chartSvg} viewBox={'0 0 1000 ' + (categoryChartHeight + 20)} role='img' aria-label='Tile clicks and source article opens by category'>{categoryBreakdown.map((row,index) => { const y=index*42+10; const total=row.tileClicks+row.sourceOpens; const tileWidth=row.tileClicks/categoryMax*620; const sourceWidth=row.sourceOpens/categoryMax*620; return <g key={row.category}><text x='290' y={y+16} textAnchor='end' className={styles.chartCategory}>{row.category}</text><rect x='305' y={y} width={tileWidth} height='22' rx='3' className={styles.categoryTileBar}/><rect x={305+tileWidth} y={y} width={sourceWidth} height='22' rx='3' className={styles.categorySourceBar}/><text x={Math.min(965,313+tileWidth+sourceWidth)} y={y+16} className={styles.chartValue}>{total}</text><title>{row.category}: {row.tileClicks} tile clicks, {row.sourceOpens} source opens</title></g>;})}</svg><div className={styles.chartLegend}><span><i className={styles.tileLegend}/>Tile clicks</span><span><i className={styles.sourceLegend}/>Source opens</span></div></div>}</section><section className={styles.analyticsSection}><h3>Visitor and click log</h3>{visibleEvents.length === 0 ? <p className={styles.message}>No tracked interactions for this period yet.</p> : <div className={styles.tableWrap}><table className={styles.eventsTable}><thead><tr><th>Interaction</th><th>Article</th><th>Reader</th><th>Account</th><th>When</th></tr></thead><tbody>{visibleEvents.map(event => <tr key={event.Id}><td>{this.interactionType(event)}</td><td>{event.Title}</td><td>{event.ViewerName || 'Unknown user'}</td><td>{event.ViewerAccount || 'Unknown account'}</td><td>{this.formatDate(event.ViewedAt)}</td></tr>)}</tbody></table></div>}</section></React.Fragment>}</section>}
      {exportOpen && <div className={styles.searchOverlay} onClick={this.closeExport}><section className={styles.exportPanel} role='dialog' aria-modal='true' aria-labelledby='export-title' onClick={event => event.stopPropagation()}><div className={styles.searchHeader}><h2 id='export-title'>Export insights to CSV</h2><button type='button' className={styles.close} onClick={this.closeExport} aria-label='Close export dialog'>×</button></div><label className={styles.monthControl}>Month to export<select value={exportMonth} onChange={event => this.setState({ exportMonth: event.currentTarget.value })}><option value='all'>All months</option>{months.map(month => <option key={month} value={month}>{this.monthLabel(month)}</option>)}</select></label><div className={styles.exportActions}><button type='button' className={styles.exportCancel} onClick={this.closeExport}>Cancel</button><button type='button' className={styles.exportButton} onClick={this.exportCsv}>Export CSV</button></div></section></div>}
      {searchOpen && <div className={styles.searchOverlay} onClick={this.closeSearch}><section className={styles.searchPanel} role='dialog' aria-modal='true' aria-labelledby='search-title' onClick={event => event.stopPropagation()}><div className={styles.searchHeader}><h2 id='search-title'>Search Innovation Daily</h2><button type='button' className={styles.close} onClick={this.closeSearch} aria-label='Close search'>×</button></div><form className={styles.searchForm} onSubmit={this.submitSearch}><input className={styles.searchInput} type='search' autoFocus value={searchQuery} onChange={event => this.setState({ searchQuery: event.currentTarget.value })} onKeyDown={event => { if (event.key === 'Escape') this.closeSearch(); }} placeholder='Search articles, then press Enter' aria-label='Search articles' /></form></section></div>}
      </React.Fragment>}
      {selected && <ArticleDialog key={selected.Id} title={selected.Title} source={this.storySource} onClose={this.closeStory}><div className={styles.articleTags} aria-label='Article details'>{articleTags.map(tag => <span className={styles.articleTag} key={tag.label}><strong>{tag.label}</strong>{tag.value}</span>)}</div><div className={styles.articleImageFrame} data-article-image>{selected.ArticleImageUrl && <img referrerPolicy="no-referrer" src={selected.ArticleImageUrl} alt='' className={styles.articleImage} onError={event => { event.currentTarget.style.display = 'none'; const fallback = event.currentTarget.nextElementSibling as HTMLElement; if (fallback) fallback.style.display = 'flex'; }} />}<CategoryImagePlaceholder className={styles.articleImageFallback + (selected.ArticleImageUrl ? '' : ' ' + styles.articleImageVisible)} category={selected.Category} /></div>
        <p className={styles.modalBody}>{selected.articlebody}</p><h3>DBS implication</h3><p>{selected.DBSImplication}</p>
        <div className={styles.articleShare}>
          <button type='button' onClick={() => void this.copyArticleLink()}>Copy article link</button>
          {this.state.shareStatus === 'copied' && <span role='status'>Link copied.</span>}
          {this.state.shareStatus === 'manual' && <label>Copy this URL manually <input type='url' readOnly value={articleUrl(window.location.href, selected.Id)} onFocus={event => event.currentTarget.select()} /></label>}
        </div>
        {this.safeUrl(selected.sourceurl) && <a className={styles.sourceLink} href={this.getSourceUrl(selected.sourceurl)} target='_blank' rel='noopener noreferrer' onClick={() => void this.trackInteraction(selected, 'Source article click')}>Open source article</a>}</ArticleDialog>}
    </main>;
  }
}
