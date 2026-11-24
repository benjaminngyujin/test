import * as React from 'react';
import { gsap } from 'gsap';
import styles from './SignalsSection.module.scss';

// Artwork extracted from page 61 of the user-selected DBS Sustainability Report 2025.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const lightbulb: string = require('../assets/signals/page61-lightbulb.png');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const solutions: string = require('../assets/signals/solutions.svg');

// A continuous left-to-right route based on the reference's looping red thread.
const thread = 'M -42 701 C 39 612 143 714 237 771 C 350 840 540 854 634 779 C 687 736 679 691 651 671 C 577 617 447 700 415 772 C 415 772 374 837 459 871 C 511 892 675 894 792 771 C 902 657 981 498 1169 498 C 1208 498 1850 498 1970 498';

const mobileThread = 'M -20 275 C 35 225 91 331 174 344 C 242 356 297 305 261 283 C 223 255 157 307 161 349 C 166 394 265 383 308 348 C 344 319 365 312 420 312';
let nextThreadId = 0;

export const INTRO_DURATION_MS = 5200;
// Skip the thread’s quiet opening 200ms without accelerating its movement.
// Begin the handoff a little sooner as the exit easing tail clears the scene.
const INTRO_HANDOFF_MS = 4100;
interface ISignalsSectionProps { loading?: boolean; onComplete?: () => void; exiting?: boolean; titleTarget?: React.RefObject<HTMLParagraphElement>; onExitComplete?: () => void; }

export const SignalsSection: React.FC<ISignalsSectionProps> = ({ loading = false, onComplete, exiting = false, titleTarget, onExitComplete }) => {
  const [threadId] = React.useState(() => 'signals-thread-' + (++nextThreadId));
  const [paused, setPaused] = React.useState(false);
  const [visible, setVisible] = React.useState(true);
  const scene = React.useRef<HTMLDivElement>(null);
  const title = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (!exiting || !onExitComplete) return;
    const element = title.current;
    const target = titleTarget?.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!element || !target || media.matches) { onExitComplete(); return; }
    const from = element.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const timeline = gsap.timeline({ onComplete: onExitComplete });
    gsap.set(element, { position: 'fixed', left: from.left, top: from.top, width: 'max-content', whiteSpace: 'nowrap', margin: 0, zIndex: 30 });
    timeline.to(scene.current!.querySelectorAll('svg[role], h1'), { opacity: 0, y: -12, duration: 0.75, ease: 'power2.inOut' }, 0);
    timeline.to(element, { left: to.left, top: to.top, duration: 0.95, ease: 'power3.inOut' }, 0);
    // A changed viewport invalidates the destination; settle into the responsive header.
    const finish = (): void => { onExitComplete(); };
    window.addEventListener('resize', finish);
    window.addEventListener('scroll', finish, true);
    media.addEventListener('change', finish);
    return () => {
      timeline.kill();
      window.removeEventListener('resize', finish);
      window.removeEventListener('scroll', finish, true);
      media.removeEventListener('change', finish);
    };
  }, [exiting, titleTarget, onExitComplete]);
  React.useEffect(() => {
    let inView = true;
    const update = (): void => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(entries => { inView = entries[0].isIntersecting; update(); });
    if (scene.current) observer.observe(scene.current);
    document.addEventListener('visibilitychange', update);
    update();
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, []);
  React.useEffect(() => {
    if (!loading || !onComplete) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = window.setTimeout(onComplete, media.matches ? 0 : INTRO_HANDOFF_MS);
    const reduce = (): void => { if (media.matches) { window.clearTimeout(timer); onComplete(); } };
    media.addEventListener('change', reduce);
    return () => { window.clearTimeout(timer); media.removeEventListener('change', reduce); };
  }, [loading, onComplete]);
  return (
  <section role={loading ? 'status' : 'tabpanel'} aria-label={loading ? 'Loading Innovation Pulse Daily' : 'Signals'} className={styles.signals} data-loading-screen={loading || undefined} data-static={!loading || undefined} data-exiting={exiting || undefined}>
    <div className={styles.scene} ref={scene} data-motion-paused={paused || !visible}>
      <svg className={styles.artwork} viewBox='0 0 1011 1080' role='img' aria-label='Wireframe lightbulb with a red DBS spark'>
        <defs>
          <clipPath id={threadId + '-bulb'}><rect width='1011' height='952' /></clipPath>
          <clipPath id={threadId + '-base'}><rect y='952' width='1011' height='128' /></clipPath>
        </defs>
        <image href={lightbulb} x='-1' y='-1' width='1011' height='1080' clipPath={'url(#' + threadId + '-bulb)'} />
        <g clipPath={'url(#' + threadId + '-base)'}>
          <g className={styles.baseMesh}>
            <image href={lightbulb} x='-1' y='-1' width='1011' height='1080' />
          </g>
        </g>
        <g className={styles.baseRipples} clipPath={'url(#' + threadId + '-base)'} aria-hidden='true'>
          {Array.from({ length: 9 }, (_, index) => <ellipse key={index} cx='515' cy='1002' rx={190 + index * 13} ry={22 + index * 4} style={{ animationDelay: (-index * 0.24) + 's' }} />)}
        </g>
        <path className={styles.spark} d='M 447.165 683.216 L 447.381 683.394 L 500.574 638.766 C 500.574 638.766 507.752 631.739 515.918 631.739 C 524.035 631.739 531.237 638.766 531.237 638.766 L 584.445 683.439 L 584.645 683.232 L 539.987 630.012 C 539.987 630.012 532.940 622.810 532.940 614.711 C 532.940 606.555 539.987 599.329 539.987 599.329 L 584.645 546.134 L 584.420 545.958 L 531.237 590.631 C 531.237 590.631 524.035 597.644 515.918 597.644 C 507.752 597.644 500.574 590.631 500.574 590.631 L 447.348 545.958 L 447.165 546.145 L 491.842 599.329 C 491.842 599.329 498.848 606.555 498.848 614.681 C 498.848 622.810 491.842 630.012 491.842 630.012 L 447.165 683.216 Z' />
      </svg>
      <svg className={styles.threadDesktop} viewBox='0 0 1928 1078' preserveAspectRatio='none' aria-hidden='true' focusable='false'>
        <defs>
          {/* Keep the front loop visible; omit the rear arc (29.545%–39.282% of the route). */}
          <mask id={threadId + '-desktop'} maskUnits='userSpaceOnUse' x='-50' y='0' width='2050' height='1100'>
            <path d={thread} pathLength='1000' fill='none' stroke='white' strokeWidth='16' strokeDasharray='295.449 97.374 607.177 1000' />
          </mask>
        </defs>
        <g mask={'url(#' + threadId + '-desktop)'}>
          <path data-thread className={styles.thread} style={{ animationDuration: INTRO_DURATION_MS + 'ms', animationDelay: '-200ms' }} pathLength='1000' d={thread} />
        </g>
      </svg>
      <svg className={styles.threadMobile} viewBox='0 0 400 430' preserveAspectRatio='none' aria-hidden='true' focusable='false'>
        <defs>
          <mask id={threadId + '-mobile'} maskUnits='userSpaceOnUse' x='-30' y='0' width='460' height='450'>
            <path d={mobileThread} pathLength='1000' fill='none' stroke='white' strokeWidth='12' strokeDasharray='455.139 179.909 364.952 1000' />
          </mask>
        </defs>
        <g mask={'url(#' + threadId + '-mobile)'}>
          <path data-thread className={styles.thread} style={{ animationDuration: INTRO_DURATION_MS + 'ms', animationDelay: '-200ms' }} pathLength='1000' d={mobileThread} />
        </g>
      </svg>
      <div className={styles.heading}>
        <h1 aria-label='A disruptive innovator for real-world solutions'><span className={styles.title} aria-hidden='true'>A<br />disruptive innovator<br />for real-world</span><span className={styles.script} aria-hidden='true'><img src={solutions} alt='' /></span></h1>
      </div>
      <div className={styles.description}>
        <h2 ref={title}>Innovation Pulse Daily</h2>
        {!loading && <button type='button' className={styles.motionControl} aria-pressed={paused} onClick={() => setPaused(value => !value)}>{paused ? 'Resume bulb animation' : 'Pause bulb animation'}</button>}
      </div>
    </div>
  </section>
  );
};
