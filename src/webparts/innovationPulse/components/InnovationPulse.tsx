/* eslint-disable no-void -- Async UI actions handle their errors internally; void marks intentionally unawaited calls. */
import * as React from 'react';
import { bannerForCategory, categoryBanners, defaultBanner } from '../presentation/categoryBanners';
import { INewsItem, IViewEvent, InteractionType } from '../models/NewsModels';
import { IInnovationPulseProps } from './IInnovationPulseProps';
import styles from './InnovationPulse.module.scss';
import { ArticleDialog } from './ArticleDialog';
import { SignalsSection } from './SignalsSection';
import { AnimatedArticleTile } from './AnimatedArticleTile';
import { NavigationTabs } from './NavigationTabs';

// eslint-disable-next-line @typescript-eslint/no-var-requires -- Webpack resolves the bundled image URL.
const headerWordmark: string = require('../assets/innovation-pulse-daily.svg');

interface IState { introExiting: boolean; introPending: boolean; introAnimationDone: boolean; items: INewsItem[]; loading: boolean; categoryLoading: boolean; canViewInsights: boolean; error: string; selected: INewsItem | undefined; activeTab: 'articles' | 'signals' | 'insights'; viewEvents: IViewEvent[]; insightsLoading: boolean; insightsError: string; monthFilter: string; trackingError: string; searchOpen: boolean; searchQuery: string; appliedSearchQuery: string; categoryFilter: string; exportOpen: boolean; exportMonth: string; }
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
  private storySource: HTMLButtonElement | undefined;
  private newsRequest = 0;
  private insightsRequest = 0;
  public state: IState = { introExiting: false, introPending: true, introAnimationDone: false, items: [], loading: true, categoryLoading: false, canViewInsights: false, error: '', selected: undefined, activeTab: 'articles', viewEvents: [], insightsLoading: false, insightsError: '', monthFilter: 'all', trackingError: '', searchOpen: false, searchQuery: '', appliedSearchQuery: '', categoryFilter: 'all', exportOpen: false, exportMonth: 'all' };

  public componentDidMount(): void { void this.loadNews(); void this.checkInsightsAccess(); void this.trackInteraction({ Id: 0, Title: 'Innovation Pulse' }, 'Page view'); }
  public componentWillUnmount(): void { this.disposed = true; }

  private errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'An unexpected list request error occurred.'; }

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
    this.setState({ loading: true, error: '' });
    try {
      const items = await this.props.service.getNews();
      if (!this.disposed && request === this.newsRequest) this.setState({ items, loading: false, introExiting: this.state.introPending && this.state.introAnimationDone });
    } catch (error) {
      if (!this.disposed && request === this.newsRequest) this.setState({ items: [], loading: false, error: this.errorMessage(error), introExiting: this.state.introPending && this.state.introAnimationDone });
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

  private openStory = (item: INewsItem, source?: HTMLButtonElement): void => { this.storySource = source; this.setState({ selected: item, trackingError: '' }); void this.trackInteraction(item, 'Tile click'); };
  private closeStory = (): void => this.setState({ selected: undefined });
  private closeSearch = (): void => this.setState({ searchOpen: false, searchQuery: this.state.appliedSearchQuery });
  private clearSearchFilter = (): void => this.setState({ searchQuery: '', appliedSearchQuery: '', searchOpen: false });
  private openSearch = (): void => this.setState({ searchOpen: true, searchQuery: this.state.appliedSearchQuery });
  private submitSearch = (event: React.FormEvent<HTMLFormElement>): void => { event.preventDefault(); this.setState({ appliedSearchQuery: this.state.searchQuery.trim(), searchOpen: false }); };
  private changeCategory = (category: string): void => {
    if (category !== this.state.categoryFilter) this.setState({ categoryFilter: category });
  };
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
  private completeIntroExit = (): void => { if (!this.disposed) this.setState({ introPending: false, introExiting: false }); };
  private finishIntro = (): void => { if (!this.disposed) this.setState({ introAnimationDone: true, introExiting: !this.state.loading }); };
  private switchTab = (tab: 'articles' | 'signals' | 'insights'): void => { if (tab === this.state.activeTab || (tab === 'insights' && !this.state.canViewInsights)) return; this.setState({ activeTab: tab }); if (tab === 'insights') void this.loadInsights(); };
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
    const dateA = a.articledate ? new Date(a.articledate).getTime() : NaN;
    const dateB = b.articledate ? new Date(b.articledate).getTime() : NaN;
    if (!isNaN(dateA) && !isNaN(dateB) && dateA !== dateB) return dateB - dateA;
    if (!isNaN(dateA) && isNaN(dateB)) return -1;
    if (isNaN(dateA) && !isNaN(dateB)) return 1;
    const orderA = Number(String(a.Order || '').replace(/,/g, ''));
    const orderB = Number(String(b.Order || '').replace(/,/g, ''));
    if (!isNaN(orderA) && !isNaN(orderB) && orderA !== orderB) return orderB - orderA;
    return b.Id - a.Id;
  }
  private matchesSearch(item: INewsItem, query: string): boolean {
    if (!query) return true;
    const searchable = [item.Title || '', item.articlebody || '', item.articledate || '', this.categoryFor(item), this.getSourceUrl(item.sourceurl), item.SubCategory, item.Region, item.Country, item.SourcePublisher, item.DBSImplication].join(' ').toLowerCase();
    return searchable.indexOf(query) !== -1;
  }

  private renderCard = (item: INewsItem, index: number, columns: number): React.ReactElement => <AnimatedArticleTile index={index} columns={columns} type='button' className={styles.card} key={this.state.categoryFilter + ':' + item.Id} onClick={event => this.openStory(item, event.currentTarget)} aria-haspopup="dialog"><span className={styles.cardImageFrame} data-article-image>{item.ArticleImageUrl && <img referrerPolicy="no-referrer" src={item.ArticleImageUrl} alt='' loading='lazy' onError={event => { event.currentTarget.style.display = 'none'; const fallback = event.currentTarget.nextElementSibling as HTMLElement; if (fallback) fallback.style.display = 'flex'; }} />}<CategoryImagePlaceholder className={styles.cardImageFallback} category={item.Category} /></span><strong>{item.Title}</strong>{item.articledate && <span className={styles.date}>{this.dateOnly(item.articledate)}</span>}{item.articlebody && <span className={styles.summary}>{item.articlebody.length > 300 ? item.articlebody.slice(0, 300) + '…' : item.articlebody}</span>}</AnimatedArticleTile>;
  private singaporeDay(value: string): string {
    const date = new Date(value);
    return isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });
  }
  private newsHighlights(now: Date = new Date()): { title: string; empty: string; items: INewsItem[] }[] {
    const today = this.singaporeDay(now.toISOString());
    const sorted = this.state.items.slice().sort((a, b) => this.latestFirst(a, b));
    const region = (item: INewsItem): string => (item.Region || '').trim().toLowerCase();
    return [
      { title: 'Today in Asia-Pacific', empty: 'No Asia-Pacific news has been added today.', items: sorted.filter(item => region(item) === 'asia-pacific' && this.singaporeDay(item.articledate) === today).slice(0, 6) },
      { title: 'Latest outside Asia-Pacific', empty: 'No news from outside Asia-Pacific is available yet.', items: sorted.filter(item => region(item) !== '' && region(item) !== 'asia-pacific').slice(0, 6) }
    ];
  }

  public render(): React.ReactElement<IInnovationPulseProps> {
    const { items, loading, categoryLoading, canViewInsights, error, selected, activeTab, viewEvents, insightsLoading, insightsError, monthFilter, trackingError, searchOpen, searchQuery, appliedSearchQuery, categoryFilter, exportOpen, exportMonth } = this.state;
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
    const matchingItems = items.filter(item => this.matchesSearch(item, query) && (categoryFilter === 'all' || this.categoryFor(item) === categoryFilter));
    const visibleCategories = categoryFilter === 'all' ? categories : [categoryFilter];
    const categorySections = visibleCategories.map(category => { const categoryItems = matchingItems.filter(item => this.categoryFor(item) === category).sort((a, b) => this.latestFirst(a, b)); return { category, items: categoryFilter === 'all' ? categoryItems.slice(0, 4) : categoryItems }; }).filter(section => section.items.length > 0);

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
    return <main className={styles.page} aria-busy={showLoadingScreen}>
      {!canViewInsights && insightsError && <p className={styles.message} role='status'>{insightsError}</p>}
      <header className={styles.pageHeader} style={showLoadingScreen ? { visibility: 'hidden' } : undefined} aria-hidden={showLoadingScreen || undefined}>
        <p ref={this.headerTitle} className={styles.headerTitle}>
          <img src={headerWordmark} alt='Innovation Pulse Daily' width={212} height={26} />
        </p>
        {!showLoadingScreen && <NavigationTabs activeTab={activeTab} canViewInsights={canViewInsights} onChange={this.switchTab} />}
      </header>
      {showLoadingScreen && <SignalsSection loading onComplete={this.finishIntro} exiting={this.state.introExiting} titleTarget={this.headerTitle} onExitComplete={this.completeIntroExit} />}
      {!showLoadingScreen && activeTab === 'articles' && <section role='tabpanel' aria-label='Articles'>
        <header className={styles.hero}>
          {[defaultBanner, ...categoryBanners.map(banner => banner.imageUrl)].map(image => <span key={image} aria-hidden='true' className={styles.heroImage} style={{ opacity: image === bannerForCategory(categoryFilter) ? 1 : 0, backgroundImage: `linear-gradient(90deg, rgba(9, 23, 41, .65), rgba(9, 23, 41, .45) 45%, rgba(9, 23, 41, .05)), url("${image}")` }} />)}
          <p className={styles.eyebrow}>Innovation Pulse</p><h1>{categoryFilter === 'all' ? 'Innovation Daily' : categoryFilter}</h1><p className={styles.intro}>Explore the latest developments across financial services and emerging technology.</p></header>
        <div className={styles.toolbar}>
          <div className={styles.toolbarStatus}><span aria-live='polite'>{loading ? 'Loading news…' : error ? 'News unavailable' : ''}</span>{appliedSearchQuery && <span className={styles.filterTag}><span>Filtered by “{appliedSearchQuery}”</span><button type='button' className={styles.clearFilter} onClick={this.clearSearchFilter} aria-label={'Clear search filter: ' + appliedSearchQuery}>×</button></span>}</div>
          <div className={styles.toolbarActions}>
            <select className={styles.categoryFilter} aria-label='Filter articles by category' value={categoryFilter} disabled={loading || categoryLoading} onChange={event => this.changeCategory(event.currentTarget.value)}><option value='all'>All categories</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}</select>
            <button className={styles.searchLaunch} type='button' onClick={this.openSearch} aria-label='Search articles'><span aria-hidden='true'>⌕</span> Search</button>
            <button className={styles.refresh} type='button' disabled={loading || categoryLoading} onClick={() => void this.loadNews()}>{loading ? 'Loading…' : '↻ Refresh'}</button>
          </div>
        </div>
        {trackingError && <p className={styles.notice} role='status'>This interaction wasn&apos;t recorded. {trackingError}</p>}
        {(loading || categoryLoading) && <div className={styles.programLoading} role='status'><span className={styles.programLoadingIcon} aria-hidden='true' /><span>Loading articles...</span></div>}
        {!loading && !categoryLoading && error && <p className={styles.message} role='alert'>News could not be loaded: {error}</p>}
        {!loading && !categoryLoading && !error && items.length === 0 && <p className={styles.message}>No news items are in this list yet.</p>}
        {!loading && !categoryLoading && !error && items.length > 0 && matchingItems.length === 0 && <p className={styles.message}>No articles match these filters.</p>}
        {!loading && !categoryLoading && !error && categoryFilter === 'all' && !query && <div className={styles.newsHighlights}>{this.newsHighlights().map(section => <section className={styles.categorySection} key={section.title} aria-label={section.title}><div className={styles.categoryHeading}><h2>{section.title}</h2><span>Top 6 · Newest first</span></div>{section.items.length ? <div className={styles.highlightGrid}>{section.items.map((item, index) => this.renderCard(item, index, 3))}</div> : <p className={styles.message}>{section.empty}</p>}</section>)}</div>}
        {!loading && !categoryLoading && !error && categorySections.length > 0 && <div className={styles.categorySections}>{categorySections.map(section => <section className={styles.categorySection} key={section.category} aria-label={section.category + ' articles'}><div className={styles.categoryHeading}><h2>{section.category}</h2></div><div className={styles.grid}>{section.items.map((item, index) => this.renderCard(item, index, 4))}</div></section>)}</div>}
      </section>}
      {!showLoadingScreen && activeTab === 'signals' && <SignalsSection />}
      {!showLoadingScreen && activeTab === 'insights' && canViewInsights && <section role='tabpanel' aria-label='Article insights' className={styles.dashboard}><div className={styles.dashboardHeader}><div><h2>Article insights</h2><p>Page visits and article clicks are tracked separately.</p></div><div className={styles.insightControls}><label className={styles.monthControl}>Month<select value={monthFilter} onChange={event => this.setState({ monthFilter: event.currentTarget.value })}><option value='all'>All months</option>{months.map(month => <option key={month} value={month}>{this.monthLabel(month)}</option>)}</select></label><button type='button' className={styles.exportButton} onClick={this.openExport}>Export to CSV</button></div></div><p className={styles.privacyNote}>Readership records are retrieved from the configured SharePoint list. Access follows your list permissions.</p>{insightsLoading && <p className={styles.message} role='status'>Loading interaction records…</p>}{!insightsLoading && insightsError && <p className={styles.message} role='alert'>Insights couldn&apos;t be loaded: {insightsError}</p>}{!insightsLoading && !insightsError && <React.Fragment><div className={styles.metrics}><article className={styles.metric}><span>Page views</span><strong>{pageViewEvents.length}</strong></article><article className={styles.metric}><span>Unique visitors</span><strong>{visitors.size}</strong></article><article className={styles.metric}><span>Tile clicks</span><strong>{tileEvents.length}</strong></article><article className={styles.metric}><span>Source article opens</span><strong>{sourceEvents.length}</strong></article><article className={styles.metric}><span>Distinct clickers</span><strong>{readers.size}</strong></article></div><section className={styles.analyticsSection}><h3>Opens by article</h3>{rankedArticles.length === 0 ? <p className={styles.message}>No article clicks were recorded for this period.</p> : <div className={styles.tableWrap}><table className={styles.eventsTable}><thead><tr><th>Article</th><th>Total clicks</th><th>Tile clicks</th><th>Source opens</th></tr></thead><tbody>{rankedArticles.map(article => <tr key={article.title}><td>{article.title}</td><td>{article.tileClicks + article.sourceOpens}</td><td>{article.tileClicks}</td><td>{article.sourceOpens}</td></tr>)}</tbody></table></div>}</section><section className={styles.analyticsSection}><h3>Visits and clicks over time</h3>{engagementByMonth.length === 0 ? <p className={styles.message}>No dated interactions were recorded for this period.</p> : <div className={styles.chartWrap}><svg className={styles.chartSvg} viewBox='0 0 800 250' role='img' aria-label='Monthly page views, tile clicks and source article opens'><text x='10' y='14' className={styles.chartAxis}>Interactions</text>{engagementTicks.map(value => { const y = chartY(value); return <g key={value}><line x1={chartLeft} y1={y} x2={chartLeft + chartWidth} y2={y} className={styles.chartGridline}/><text x={chartLeft - 10} y={y + 4} textAnchor='end' className={styles.chartAxis}>{value}</text></g>; })}<polyline points={tileLine} className={styles.tileLine}/><polyline points={sourceLine} className={styles.sourceLine}/><polyline points={pageLine} className={styles.sourceLine} style={{ stroke: '#2b8a66' }}/>{engagementByMonth.map((row,index) => <g key={row.month}><circle cx={chartX(index)} cy={chartY(row.tileClicks)} r='4' className={styles.tilePoint}><title>{this.monthLabel(row.month)}: {row.tileClicks} tile clicks</title></circle><circle cx={chartX(index)} cy={chartY(row.sourceOpens)} r='4' className={styles.sourcePoint}><title>{this.monthLabel(row.month)}: {row.sourceOpens} source opens</title></circle><circle cx={chartX(index)} cy={chartY(row.pageViews)} r='4' className={styles.sourcePoint} style={{ fill: '#2b8a66' }}><title>{this.monthLabel(row.month)}: {row.pageViews} page views</title></circle>{(index % monthLabelStep === 0 || index === engagementByMonth.length - 1) && <text x={chartX(index)} y={chartTop + chartHeight + 24} textAnchor='middle' className={styles.chartAxis}>{this.monthLabel(row.month)}</text>}</g>)}</svg><div className={styles.chartLegend}><span><i className={styles.tileLegend}/>Tile clicks</span><span><i className={styles.sourceLegend}/>Source opens</span><span><i className={styles.sourceLegend} style={{ backgroundColor: '#2b8a66' }}/>Page views</span></div></div>}</section><section className={styles.analyticsSection}><h3>Interactions by category</h3>{categoryBreakdown.length === 0 ? <p className={styles.message}>No category interactions were recorded for this period.</p> : <div className={styles.chartWrap}><svg className={styles.chartSvg} viewBox={'0 0 1000 ' + (categoryChartHeight + 20)} role='img' aria-label='Tile clicks and source article opens by category'>{categoryBreakdown.map((row,index) => { const y=index*42+10; const total=row.tileClicks+row.sourceOpens; const tileWidth=row.tileClicks/categoryMax*620; const sourceWidth=row.sourceOpens/categoryMax*620; return <g key={row.category}><text x='290' y={y+16} textAnchor='end' className={styles.chartCategory}>{row.category}</text><rect x='305' y={y} width={tileWidth} height='22' rx='3' className={styles.categoryTileBar}/><rect x={305+tileWidth} y={y} width={sourceWidth} height='22' rx='3' className={styles.categorySourceBar}/><text x={Math.min(965,313+tileWidth+sourceWidth)} y={y+16} className={styles.chartValue}>{total}</text><title>{row.category}: {row.tileClicks} tile clicks, {row.sourceOpens} source opens</title></g>;})}</svg><div className={styles.chartLegend}><span><i className={styles.tileLegend}/>Tile clicks</span><span><i className={styles.sourceLegend}/>Source opens</span></div></div>}</section><section className={styles.analyticsSection}><h3>Visitor and click log</h3>{visibleEvents.length === 0 ? <p className={styles.message}>No tracked interactions for this period yet.</p> : <div className={styles.tableWrap}><table className={styles.eventsTable}><thead><tr><th>Interaction</th><th>Article</th><th>Reader</th><th>Account</th><th>When</th></tr></thead><tbody>{visibleEvents.map(event => <tr key={event.Id}><td>{this.interactionType(event)}</td><td>{event.Title}</td><td>{event.ViewerName || 'Unknown user'}</td><td>{event.ViewerAccount || 'Unknown account'}</td><td>{this.formatDate(event.ViewedAt)}</td></tr>)}</tbody></table></div>}</section></React.Fragment>}</section>}
      {exportOpen && <div className={styles.searchOverlay} onClick={this.closeExport}><section className={styles.exportPanel} role='dialog' aria-modal='true' aria-labelledby='export-title' onClick={event => event.stopPropagation()}><div className={styles.searchHeader}><h2 id='export-title'>Export insights to CSV</h2><button type='button' className={styles.close} onClick={this.closeExport} aria-label='Close export dialog'>×</button></div><label className={styles.monthControl}>Month to export<select value={exportMonth} onChange={event => this.setState({ exportMonth: event.currentTarget.value })}><option value='all'>All months</option>{months.map(month => <option key={month} value={month}>{this.monthLabel(month)}</option>)}</select></label><div className={styles.exportActions}><button type='button' className={styles.exportCancel} onClick={this.closeExport}>Cancel</button><button type='button' className={styles.exportButton} onClick={this.exportCsv}>Export CSV</button></div></section></div>}
      {searchOpen && <div className={styles.searchOverlay} onClick={this.closeSearch}><section className={styles.searchPanel} role='dialog' aria-modal='true' aria-labelledby='search-title' onClick={event => event.stopPropagation()}><div className={styles.searchHeader}><h2 id='search-title'>Search Innovation Daily</h2><button type='button' className={styles.close} onClick={this.closeSearch} aria-label='Close search'>×</button></div><form className={styles.searchForm} onSubmit={this.submitSearch}><input className={styles.searchInput} type='search' autoFocus value={searchQuery} onChange={event => this.setState({ searchQuery: event.currentTarget.value })} onKeyDown={event => { if (event.key === 'Escape') this.closeSearch(); }} placeholder='Search articles, then press Enter' aria-label='Search articles' /></form></section></div>}
      {selected && <ArticleDialog key={selected.Id} title={selected.Title} source={this.storySource} onClose={this.closeStory}><div className={styles.articleTags} aria-label='Article details'>{articleTags.map(tag => <span className={styles.articleTag} key={tag.label}><strong>{tag.label}</strong>{tag.value}</span>)}</div><div className={styles.articleImageFrame} data-article-image>{selected.ArticleImageUrl && <img referrerPolicy="no-referrer" src={selected.ArticleImageUrl} alt='' className={styles.articleImage} onError={event => { event.currentTarget.style.display = 'none'; const fallback = event.currentTarget.nextElementSibling as HTMLElement; if (fallback) fallback.style.display = 'flex'; }} />}<CategoryImagePlaceholder className={styles.articleImageFallback + (selected.ArticleImageUrl ? '' : ' ' + styles.articleImageVisible)} category={selected.Category} /></div>
        <p className={styles.modalBody}>{selected.articlebody}</p><h3>DBS implication</h3><p>{selected.DBSImplication}</p>{this.safeUrl(selected.sourceurl) && <a className={styles.sourceLink} href={this.getSourceUrl(selected.sourceurl)} target='_blank' rel='noopener noreferrer' onClick={() => void this.trackInteraction(selected, 'Source article click')}>Open source article</a>}</ArticleDialog>}
    </main>;
  }
}
