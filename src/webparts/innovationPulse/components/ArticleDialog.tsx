import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { gsap } from 'gsap';
import styles from './InnovationPulse.module.scss';

interface IArticleDialogProps {
  title: string;
  source?: HTMLElement;
  onClose: () => void;
  children: React.ReactNode;
}

/** Animate the white shell and artwork separately; keep reader text at its final width. */
export function ArticleDialog({ title, source, onClose, children }: IArticleDialogProps): React.ReactElement {
  const panel = React.useRef<HTMLDivElement>();
  const overlay = React.useRef<HTMLDivElement>(null);
  const body = React.useRef<HTMLDivElement>(null);
  const artwork = React.useRef<HTMLElement>();
  const hiddenImage = React.useRef<{ element: HTMLElement; visibility: string }>();
  const timeline = React.useRef<gsap.core.Timeline>();
  const closing = React.useRef(false);
  const [mountedPanel, setMountedPanel] = React.useState<HTMLDivElement>();
  const attachPanel = React.useCallback((node: HTMLDivElement | null): void => {
    panel.current = node || undefined;
    if (node) setMountedPanel(node);
  }, []);
  const sourceOpacity = React.useRef(source?.style.opacity || '');
  const reduceMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const restoreSource = React.useCallback((): void => {
    if (source) source.style.opacity = sourceOpacity.current;
  }, [source]);
  const removeArtwork = React.useCallback((): void => {
    artwork.current?.remove();
    artwork.current = undefined;
    if (hiddenImage.current) {
      hiddenImage.current.element.style.visibility = hiddenImage.current.visibility;
      hiddenImage.current = undefined;
    }
  }, []);

  // Clone only the image frame, including its category-art fallback. Never clone the card text.
  const makeArtwork = React.useCallback((frame: HTMLElement, readerFrame: HTMLElement): HTMLElement | undefined => {
    if (!overlay.current) return undefined;
    const rect = frame.getBoundingClientRect();
    const copy = frame.cloneNode(true) as HTMLElement;
    copy.removeAttribute('id');
    copy.removeAttribute('data-article-image');
    copy.setAttribute('data-article-transition-image', '');
    copy.setAttribute('aria-hidden', 'true');
    copy.setAttribute('inert', '');
    copy.querySelectorAll('[id]').forEach(child => child.removeAttribute('id'));
    copy.querySelectorAll('a, button, input, select, textarea, [tabindex]').forEach(child => child.setAttribute('tabindex', '-1'));
    copy.querySelectorAll('img').forEach(img => {
      img.loading = 'eager';
      // The frame changes aspect ratio; object-fit crops the image rather than stretching it.
      Object.assign(img.style, { width: '100%', height: '100%', margin: '0', borderRadius: '0', objectFit: 'cover' });
    });
    const style = getComputedStyle(frame);
    Object.assign(copy.style, {
      position: 'fixed', left: rect.left + 'px', top: rect.top + 'px',
      width: rect.width + 'px', height: rect.height + 'px', boxSizing: 'border-box',
      margin: '0', transform: 'none', transition: 'none', pointerEvents: 'none',
      overflow: 'hidden', zIndex: '2', visibility: 'visible',
      fontFamily: style.fontFamily, fontSize: style.fontSize, borderRadius: style.borderRadius,
      willChange: 'left,top,width,height'
    });
    hiddenImage.current = { element: readerFrame, visibility: readerFrame.style.visibility };
    readerFrame.style.visibility = 'hidden';
    overlay.current.appendChild(copy);
    artwork.current = copy;
    return copy;
  }, []);

  const visible = (rect: DOMRect, container?: DOMRect): boolean => rect.width > 0 && rect.height > 0 &&
    rect.top >= Math.max(0, container?.top || 0) && rect.bottom <= Math.min(window.innerHeight, container?.bottom || window.innerHeight) &&
    rect.left >= 0 && rect.right <= window.innerWidth;

  React.useLayoutEffect(() => {
    if (!mountedPanel || !body.current || !overlay.current) return;
    const destination = mountedPanel.getBoundingClientRect();
    const origin = source?.isConnected && source.tagName === 'BUTTON' && !source.hasAttribute('data-pulse-no-transition') ? source.getBoundingClientRect() : undefined;
    const sourceImage = source?.querySelector<HTMLElement>('[data-article-image]');
    const readerImage = mountedPanel.querySelector<HTMLElement>('[data-article-image]');
    const imageDestination = readerImage?.getBoundingClientRect();
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finish = (): void => { timeline.current?.progress(1); };
    if (!media.matches) {
      const hasOrigin = origin && origin.width > 0 && origin.height > 0 && origin.bottom > 0 && origin.top < window.innerHeight;
      const copy = hasOrigin && sourceImage && readerImage && imageDestination &&
        visible(sourceImage.getBoundingClientRect()) && visible(imageDestination, destination)
        ? makeArtwork(sourceImage, readerImage) : undefined;
      const radius = getComputedStyle(mountedPanel).borderRadius;
      const shadow = getComputedStyle(mountedPanel).boxShadow;
      gsap.set(body.current, { width: mountedPanel.clientWidth });
      gsap.set(mountedPanel, { position: 'fixed', margin: 0, maxHeight: 'none', overflow: 'hidden', willChange: 'left,top,width,height' });
      if (source && hasOrigin) source.style.opacity = '0';
      timeline.current = gsap.timeline({ onComplete: () => {
        // Restore the normal layout and its real image together, without a duplicate-image flash.
        gsap.set(mountedPanel, { clearProps: 'position,margin,left,top,width,height,maxHeight,overflow,opacity,borderRadius,boxShadow,willChange' });
        if (body.current) gsap.set(body.current, { clearProps: 'width,transform,opacity' });
        removeArtwork();
      } });
      timeline.current
        .fromTo(overlay.current, { backgroundColor: 'rgba(10,22,40,0)' }, { backgroundColor: 'rgba(10,22,40,0.58)', duration: 0.4, ease: 'sine.out' }, 0)
        .fromTo(mountedPanel, hasOrigin ? {
          left: origin.left, top: origin.top, width: origin.width, height: origin.height,
          borderRadius: getComputedStyle(source as HTMLButtonElement).borderRadius,
          boxShadow: getComputedStyle(source as HTMLButtonElement).boxShadow
        } : { left: destination.left, top: destination.top + 12, width: destination.width, height: destination.height, opacity: 0 }, {
          left: destination.left, top: destination.top, width: destination.width, height: destination.height,
          opacity: 1, borderRadius: radius, boxShadow: shadow, duration: 0.56, ease: 'power3.inOut'
        }, 0)
        .fromTo(body.current, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: 'sine.out' }, 0.34);
      if (copy && imageDestination && readerImage) {
        timeline.current.to(copy, {
          left: imageDestination.left, top: imageDestination.top, width: imageDestination.width, height: imageDestination.height,
          borderRadius: getComputedStyle(readerImage).borderRadius, duration: 0.56, ease: 'power3.inOut'
        }, 0);
      }
    }
    window.addEventListener('resize', finish);
    media.addEventListener('change', finish);
    return () => {
      window.removeEventListener('resize', finish);
      media.removeEventListener('change', finish);
      timeline.current?.kill();
      removeArtwork();
      restoreSource();
    };
  }, [mountedPanel, source, restoreSource, makeArtwork, removeArtwork]);

  const close = (): void => {
    if (closing.current) return;
    closing.current = true;
    timeline.current?.kill();
    if (reduceMotion() || !panel.current || !body.current || !overlay.current) {
      removeArtwork();
      restoreSource();
      onClose();
      return;
    }
    const element = panel.current;
    const current = element.getBoundingClientRect();
    const origin = source?.isConnected && source.tagName === 'BUTTON' && !source.hasAttribute('data-pulse-no-transition') ? source.getBoundingClientRect() : undefined;
    const canReturn = origin && origin.width > 0 && origin.height > 0 && origin.bottom > 0 && origin.top < window.innerHeight;
    const sourceImage = source?.querySelector<HTMLElement>('[data-article-image]');
    const readerImage = element.querySelector<HTMLElement>('[data-article-image]');
    const imageDestination = sourceImage?.getBoundingClientRect();
    // On an interrupted opening, reuse the moving image at its current bounds; never restart at the reader.
    let copy = artwork.current;
    if (!copy && canReturn && sourceImage && readerImage && imageDestination &&
      visible(imageDestination) && visible(readerImage.getBoundingClientRect(), current)) {
      copy = makeArtwork(readerImage, readerImage);
    }
    if (!body.current.style.width) gsap.set(body.current, { width: element.clientWidth });
    gsap.set(element, {
      position: 'fixed', margin: 0, left: current.left, top: current.top,
      width: current.width, height: current.height, maxHeight: 'none',
      overflow: 'hidden', willChange: 'left,top,width,height'
    });
    timeline.current = gsap.timeline({ onComplete: () => { removeArtwork(); restoreSource(); onClose(); } });
    timeline.current
      .to(body.current, { opacity: 0, duration: 0.12, ease: 'sine.out' }, 0)
      .to(element, canReturn ? {
        left: origin.left, top: origin.top, width: origin.width, height: origin.height,
        borderRadius: getComputedStyle(source as HTMLButtonElement).borderRadius,
        boxShadow: getComputedStyle(source as HTMLButtonElement).boxShadow,
        duration: 0.46, ease: 'power3.inOut'
      } : { opacity: 0, top: current.top + 8, duration: 0.2, ease: 'sine.inOut' }, 0)
      .to(overlay.current, { backgroundColor: 'rgba(10,22,40,0)', duration: canReturn ? 0.46 : 0.2, ease: 'sine.inOut' }, 0);
    if (copy) {
      timeline.current.to(copy, canReturn && sourceImage && imageDestination && visible(imageDestination) ? {
        left: imageDestination.left, top: imageDestination.top, width: imageDestination.width, height: imageDestination.height,
        borderRadius: getComputedStyle(sourceImage).borderRadius, duration: 0.46, ease: 'power3.inOut'
      } : { opacity: 0, duration: 0.2 }, 0);
    }
  };

  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className={styles.articleOverlay} ref={overlay}>
        <Dialog.Content className={styles.articlePanel} ref={attachPanel}
          aria-describedby={undefined}
          onCloseAutoFocus={event => { event.preventDefault(); if (source?.isConnected) source.focus({ preventScroll: true }); }}>
          <div ref={body}>
            <header className={styles.articleHeader}>
              <div><p className={styles.articleEyebrow}>Innovation Daily / Article</p><Dialog.Title className={styles.articleTitle}>{title}</Dialog.Title></div>
              <Dialog.Close className={styles.articleClose} aria-label='Close story'>×</Dialog.Close>
            </header>
            <div className={styles.articleContent}>{children}</div>
          </div>
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Portal>
  </Dialog.Root>;
}
