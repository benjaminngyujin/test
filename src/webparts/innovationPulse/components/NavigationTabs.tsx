import * as React from 'react';
import styles from './InnovationPulse.module.scss';

// Measure before paint in the browser; keep static rendering free of layout effects.
const useLayoutEffect = typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect;

type Tab = 'articles' | 'signals' | 'insights';
interface INavigationTabsProps { activeTab: Tab; canViewInsights: boolean; onChange: (tab: Tab) => void; }

export const NavigationTabs: React.FC<INavigationTabsProps> = ({ activeTab, canViewInsights, onChange }) => {
  const nav = React.useRef<HTMLElement>(null);
  const [indicator, setIndicator] = React.useState<{ left: number; width: number }>();
  useLayoutEffect(() => {
    const element = nav.current;
    if (!element) return;
    const measure = (): void => {
      const selected = element.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      if (!selected) return;
      const next = { left: selected.offsetLeft, width: selected.offsetWidth };
      setIndicator(current => current?.left === next.left && current?.width === next.width ? current : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.querySelectorAll('button').forEach(button => observer.observe(button));
    return () => observer.disconnect();
  }, [activeTab, canViewInsights]);
  const tabs: { id: Tab; label: string }[] = [{ id: 'articles', label: 'Articles' }, { id: 'signals', label: 'Signals' }];
  if (canViewInsights) tabs.push({ id: 'insights', label: 'Insights' });
  const navigate = (event: React.KeyboardEvent<HTMLElement>): void => {
    const index = tabs.findIndex(tab => tab.id === activeTab);
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    onChange(tabs[next].id);
    nav.current?.querySelectorAll<HTMLButtonElement>('button')[next].focus();
  };
  return <nav ref={nav} className={styles.tabs} role='tablist' aria-label='Innovation Pulse views' onKeyDown={navigate}>
    {tabs.map(tab => <button key={tab.id} type='button' role='tab' aria-selected={activeTab === tab.id} tabIndex={activeTab === tab.id ? 0 : -1} className={activeTab === tab.id ? styles.activeTab : styles.tab} onClick={() => onChange(tab.id)}><span className={styles.tabLabel}>{tab.label}</span></button>)}
    {indicator && <span aria-hidden='true' className={styles.tabIndicator} style={{ width: indicator.width, transform: 'translateX(' + indicator.left + 'px)' }} />}
  </nav>;
};
