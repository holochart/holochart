import type { RenderRoot } from '@mk7s/holochart-render';

const SELECTOR =
  'img[data-holochart-poster], picture[data-holochart-poster], svg[data-holochart-poster]';
const PENDING = 'data-holochart-poster-pending';

/** Opt in using server-rendered markup, not a fetch started by the chart runtime. */
export function findPoster(host: HTMLElement): Element | undefined {
  for (let el = host.firstElementChild; el; el = el.nextElementSibling)
    if (el.matches(SELECTOR)) return el;
  return undefined;
}

/** Own the handoff, but leave the author's poster intact if the live chart never draws. */
export class Poster {
  readonly #host: HTMLElement;
  readonly #image: Element;
  readonly #root: RenderRoot;
  readonly #enableLiveDescription: () => void;
  readonly #release: () => void;
  #off?: () => void;
  #animation?: Animation;
  #restoreAria?: () => void;
  #live = false;

  constructor(
    host: HTMLElement,
    image: Element,
    root: RenderRoot,
    enableLiveDescription: () => void,
    release: () => void,
  ) {
    this.#host = host;
    this.#image = image;
    this.#root = root;
    this.#enableLiveDescription = enableLiveDescription;
    this.#release = release;
    host.setAttribute(PENDING, '');
  }

  ready(): void {
    if (this.#live || this.#off) return;
    // The pipeline can settle while the render root is paused off-screen or with a lost context.
    if (this.#root.loop.paused || this.#root.loop.frameCount === 0) {
      this.#off = this.#root.on('afterrender', () => this.#reveal());
    } else {
      this.#reveal();
    }
  }

  #reveal(): void {
    this.#live = true;
    this.#off?.();
    this.#off = undefined;
    this.#enableLiveDescription();
    const image = this.#image;
    this.#host.removeAttribute(PENDING);
    const window = this.#host.ownerDocument.defaultView;
    if (
      image.parentElement === this.#host &&
      typeof image.animate === 'function' &&
      window?.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
    ) {
      // The live name has taken over. Don't expose two images while the visual fade finishes.
      const original = image.getAttribute('aria-hidden');
      image.setAttribute('aria-hidden', 'true');
      this.#restoreAria = () => {
        if (original === null) image.removeAttribute('aria-hidden');
        else image.setAttribute('aria-hidden', original);
      };
      const animation = image.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 120,
        fill: 'forwards',
      });
      this.#animation = animation;
      const finish = () => {
        if (this.#animation === animation) this.#finish();
      };
      void animation.finished.then(finish, finish);
    } else {
      this.#finish();
    }
  }

  #finish(): void {
    if (this.#image.parentElement === this.#host) this.#image.remove();
    this.destroy();
    this.#release();
  }

  destroy(): void {
    this.#off?.();
    this.#off = undefined;
    const animation = this.#animation;
    this.#animation = undefined;
    animation?.cancel();
    this.#restoreAria?.();
    this.#restoreAria = undefined;
    this.#host.removeAttribute(PENDING);
  }
}
