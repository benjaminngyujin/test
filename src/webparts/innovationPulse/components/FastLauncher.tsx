import * as React from 'react';
import { INewsItem } from '../models/NewsModels';
import { articleUrl } from '../presentation/articleLinks';
import { fastBullets, fastImageUrl, fastProgress, fastResumeIndex, fastStories } from '../presentation/fastStories';
import styles from './FastLauncher.module.scss';

interface IFastViewProps {
  items: INewsItem[];
  loading: boolean;
  error: string;
  onBack: () => void;
  onRead: (item: INewsItem, source?: HTMLElement) => void;
  linkError?: string;
}

const FastSymbol: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox='0 0 32 36' aria-hidden='true' focusable='false'>
    <path d='M25 5v24H7m22-20v24H11' fill='none' stroke='currentColor' strokeWidth='2' strokeLinejoin='round' strokeLinecap='round'/>
    <rect x='2' y='1' width='19' height='24' rx='2' fill='currentColor'/>
  </svg>
);

export const FastLauncher = React.forwardRef<HTMLButtonElement, { onOpen: () => void }>((props, ref) => (
  <button ref={ref} type='button' className={styles.launcher} aria-label='Open FAST bite-sized news' onClick={props.onOpen}>
    <strong>FAST</strong><FastSymbol size={23} />
  </button>
));
FastLauncher.displayName = 'FastLauncher';

const sections = (items: INewsItem[]): string[] => Array.from(new Set(items.map(item => item.Category.trim()).filter(Boolean))).sort();
const dateLabel = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore' });
};

export const FastView: React.FC<IFastViewProps> = ({ items, loading, error, onBack, onRead, linkError }) => {
  const [category, setCategory] = React.useState('');
  const [index, setIndex] = React.useState(-1);
  const [direction, setDirection] = React.useState<'next' | 'previous'>('next');
  const [failedImages, setFailedImages] = React.useState<Set<string>>(() => new Set());
  const [loadedImages, setLoadedImages] = React.useState<Set<string>>(() => new Set());
  const [viewed, setViewed] = React.useState<Set<number>>(() => new Set());
  const top = React.useRef<HTMLButtonElement>(null);
  const reader = React.useRef<HTMLElement>(null);
  const card = React.useRef<HTMLDivElement>(null);
  const lastWheel = React.useRef(0);
  const swipe = React.useRef<{id: number; x: number; y: number; top: boolean; bottom: boolean}>();
  const basePage = window.location.href;
  const imageBacked = React.useMemo(() => fastStories(items, basePage, failedImages), [items, basePage, failedImages]);
  const categories = React.useMemo(() => sections(imageBacked), [imageBacked]);
  const activeCategory = category;
  const articles = React.useMemo(() => activeCategory ? imageBacked.filter(item => (item.Category.trim() || '\u0000') === activeCategory) : imageBacked, [imageBacked, activeCategory]);
  const active = Math.min(index, articles.length);
  const article = active >= 0 ? articles[active] : undefined;
  const image = fastImageUrl(article?.ArticleImageUrl, basePage);
  const imageReady = !!image && loadedImages.has(image);
  const bullets = React.useMemo(() => fastBullets(article?.articlebody), [article?.articlebody]);
  const visibleArticleId = imageReady ? article?.Id : undefined;
  const welcome = active < 0;
  const complete = active >= articles.length;
  const position = article ? active + 1 : complete ? articles.length : 0;
  const readCount = articles.filter(item => viewed.has(item.Id)).length;
  const progressValue = complete ? readCount : position;
  const progressGroups = React.useMemo(() => fastProgress(imageBacked, viewed, basePage), [imageBacked, viewed, basePage]);
  const move = (step: number): void => {
    if (!articles.length) return;
    setDirection(step < 0 ? 'previous' : 'next');
    setIndex(previous => Math.max(-1, Math.min(articles.length, Math.min(previous, articles.length) + step)));
  };
  const choose = (next: string): void => { setDirection('next'); setCategory(next); setIndex(-1); };
  const resumeCategory = (name: string): void => {
    const group = imageBacked.filter(item => item.Category.trim() === name);
    setDirection('next');
    setCategory(name || '\u0000');
    setIndex(fastResumeIndex(group, viewed));
  };
  const categoryLabel = activeCategory === '\u0000' ? 'Other stories' : activeCategory;
  React.useEffect(() => {
    const element = reader.current;
    if (!element) return;
    const measure = (): void => {
      const offset = Math.max(0, Math.round(element.getBoundingClientRect().top));
      element.style.setProperty('--fast-offset', offset + 'px');
    };
    measure();
    const scheduled = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => { window.cancelAnimationFrame(scheduled); window.removeEventListener('resize', measure); };
  }, []);
  React.useEffect(() => { top.current?.focus({ preventScroll: true }); }, []);
  React.useEffect(() => {
    const scrollArea = card.current?.querySelector<HTMLElement>('[data-fast-scroll]') || card.current;
    if (scrollArea) scrollArea.scrollTop = 0;
    if (visibleArticleId !== undefined) setViewed(previous => previous.has(visibleArticleId) ? previous : new Set([...Array.from(previous), visibleArticleId]));
  }, [active, visibleArticleId, activeCategory]);
  const discardImage = (url: string): void => setFailedImages(previous => previous.has(url) ? previous : new Set([...Array.from(previous), url]));
  const markFailed = (): void => {
    if (!image) return;
    const remaining = articles.filter(item => fastImageUrl(item.ArticleImageUrl, basePage) !== image);
    discardImage(image);
    // Another article moves into this slot. If it was the last one, show the nearest earlier card.
    if (remaining.length > 0 && active >= remaining.length) setIndex(remaining.length - 1);
  };
  const activate = (event: React.MouseEvent<HTMLAnchorElement>): void => {
    if (!article || !imageReady || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    onRead(article, event.currentTarget);
  };

  return <section ref={reader} className={styles.reader} aria-label='FAST reader' onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.target as HTMLElement).tagName === 'SELECT') return;
    if (event.key === 'ArrowDown' || event.key === 'PageDown') { event.preventDefault(); move(1); }
    else if (event.key === 'ArrowUp' || event.key === 'PageUp') { event.preventDefault(); move(-1); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onBack(); }
  }}>
    <aside className={styles.rail}>
      <button ref={top} className={styles.back} type='button' onClick={onBack}><span aria-hidden='true'>←</span> Back to Articles</button>
      <p className={styles.railBrand}><strong>FAST</strong><span>Bite-sized innovation news</span></p>
      <nav className={styles.categories} aria-label='FAST categories'>
        <button type='button' aria-pressed={!activeCategory} onClick={() => choose('')}>All stories</button>
        {categories.map(name => <button key={name} type='button' aria-pressed={name === activeCategory} onClick={() => choose(name)}>{name}</button>)}
        {articles.length > 0 && <button className={styles.progressJump} type='button' onClick={() => { setDirection('next'); setIndex(articles.length); }}>Your progress</button>}
      </nav>
      <label className={styles.mobileCategory}>Category<select value={activeCategory} onChange={event => choose(event.currentTarget.value)}>
        <option value=''>All stories</option>
        {activeCategory && categories.indexOf(activeCategory) === -1 && <option value={activeCategory}>{categoryLabel}{articles.length ? '' : ' (no images)'}</option>}
        {categories.map(name => <option value={name} key={name}>{name}</option>)}
      </select></label>
    </aside>
    <div className={styles.deck}>
      <div className={styles.progress} aria-live='polite' aria-atomic='true'>
        <span>{complete && articles.length ? 'Your progress' : categoryLabel || 'All stories'}</span><strong>{progressValue} / {articles.length}</strong>
      </div>
      <progress className={styles.meter} value={progressValue} max={Math.max(1,articles.length)} aria-label={complete ? 'FAST stories viewed' : 'FAST story position'} />
      {linkError && <p className={styles.notice} role='status'>{linkError}</p>}
      <div ref={card} className={styles.card} data-stage={articles.length ? welcome ? 'welcome' : complete ? 'progress' : 'story' : 'empty'}
        aria-busy={loading || (!!article && !imageReady)}
        onWheel={event => {
          if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
          const client = event.currentTarget.querySelector<HTMLElement>('[data-fast-scroll]') || event.currentTarget;
          const down = event.deltaY > 0;
          if ((down && Math.ceil(client.scrollTop + client.clientHeight) < client.scrollHeight) || (!down && client.scrollTop > 0)) return;
          const now = Date.now();
          if (Math.abs(event.deltaY) >= 12 && now - lastWheel.current > 600) { lastWheel.current = now; move(down ? 1 : -1); }
        }}
        onTouchStart={event => {
          if (event.touches.length !== 1 || (event.target as Element).closest('a,button')) { swipe.current = undefined; return; }
          const point = event.touches[0];
          const client = event.currentTarget.querySelector<HTMLElement>('[data-fast-scroll]') || event.currentTarget;
          swipe.current = { id: point.identifier, x: point.clientX, y: point.clientY, top: client.scrollTop <= 1,
            bottom: client.scrollTop + client.clientHeight >= client.scrollHeight - 2 };
        }}
        onTouchCancel={() => { swipe.current = undefined; }}
        onTouchEnd={event => {
          const start = swipe.current;
          swipe.current = undefined;
          if (!start) return;
          const point = Array.from(event.changedTouches).find(touch => touch.identifier === start.id);
          if (!point) return;
          const dy = point.clientY - start.y;
          if (Math.abs(dy) < 40 || Math.abs(dy) <= Math.abs(point.clientX - start.x)) return;
          if (dy < 0 && start.bottom) move(1);
          else if (dy > 0 && start.top) move(-1);
        }}>
        {!articles.length ? <div className={styles.empty} role='status'><h1>{loading ? 'Loading stories…' : error ? 'News is unavailable' : 'No articles with images'}</h1>
          <p>{loading ? 'FAST uses the same Innovation Pulse articles.' : error ? 'Go back to Articles and try refreshing the feed.' : 'FAST only shows stories with a working image from the article list. Try another category or go back to Articles.'}</p></div>
          : welcome ? <div className={styles.welcome} data-fast-enter={direction}>
            <FastSymbol size={66} /><p className={styles.kicker}>INNOVATION PULSE / FAST</p><h1>The news.<br />In short.</h1><p>Bite-sized innovation news, one story at a time.</p>
            <button type='button' className={styles.welcomeStart} onClick={() => move(1)}>Start reading <span aria-hidden='true'>↓</span></button>
            <small>Scroll down, swipe up, or use the arrows</small>
          </div> : complete ? <div className={styles.complete} data-fast-enter={direction}>
            <p className={styles.kicker}>YOUR FAST READING</p><h1>Your progress</h1>
            <p><strong>{readCount} of {articles.length}</strong> {articles.length === 1 ? 'story' : 'stories'} viewed in {categoryLabel || 'All stories'}.</p>
            <ul className={styles.progressCards}>
              {progressGroups.map(group => <li key={group.category}><button type='button' onClick={() => resumeCategory(group.category)}>
                <span className={styles.progressCopy}><strong>{group.category || 'Other stories'}</strong><small>{group.read} read · {group.total} {group.total === 1 ? 'story' : 'stories'}</small></span>
                <span className={styles.progressThumbnails} aria-hidden='true'>
                  {group.images.map(url => <img referrerPolicy='no-referrer' key={url} src={url} alt='' loading='lazy' onError={() => discardImage(url)} />)}
                </span>
                <span className={styles.progressChevron} aria-hidden='true'>›</span>
              </button></li>)}
            </ul>
            <button type='button' className={styles.resume} onClick={() => { setDirection('previous'); setIndex(-1); }}>Back to the first card <span aria-hidden='true'>↑</span></button>
          </div> : article && <article className={styles.story} aria-label={imageReady ? undefined : 'Loading article image'}>
            {!imageReady && <p className={styles.imageLoading} role='status'>Loading article image…</p>}
            <div className={styles.storyBody} key={article.Id} data-fast-scroll data-fast-enter={direction} hidden={!imageReady}>
            <div className={styles.hero} aria-hidden='true'>
              {image && <img referrerPolicy='no-referrer' src={image} alt=''
                onLoad={() => setLoadedImages(previous => previous.has(image) ? previous : new Set([...Array.from(previous), image]))}
                onError={markFailed} />}
            </div>
            <div className={styles.copy}>
              <p className={styles.kicker}>{article.Category || 'Innovation Pulse'}</p>
              <h1>{article.Title}</h1>
              {dateLabel(article.articledate) && <time dateTime={article.articledate}>{dateLabel(article.articledate)}</time>}
              {bullets.length ? <ul className={styles.excerptBullets}>{bullets.map((sentence, bullet) => <li key={bullet}>{sentence}</li>)}</ul> : <p className={styles.excerptUnavailable}>No excerpt is available for this story.</p>}
            </div>
            </div>
            <footer className={styles.storyFooter} hidden={!imageReady}><a href={articleUrl(window.location.href, article.Id)} onClick={activate} aria-haspopup='dialog'>Read full story <span aria-hidden='true'>↗</span></a></footer>
          </article>}
      </div>
      <p className={styles.srOnly} role='status'>{article && imageReady ? 'Story ' + position + ': ' + article.Title : complete && articles.length ? 'Your progress' : ''}</p>
    </div>
    <nav className={styles.arrows} aria-label='FAST card navigation'>
      <button type='button' aria-label='Previous story' title='Previous story' disabled={welcome || !articles.length} onClick={() => move(-1)}>↑</button>
      <button type='button' aria-label='Next story' title='Next story' disabled={complete || !articles.length} onClick={() => move(1)}>↓</button>
    </nav>
  </section>;
};
