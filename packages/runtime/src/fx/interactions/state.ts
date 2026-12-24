import type { InteractionHost, Drag, Pinch } from './types.ts';
import type { FxSettings } from '../settings.ts';
import { HoverFinder, type HoverEntry } from '../hover.ts';
import type { ComponentPointerEvent, SubplotInfo } from '../../contracts.ts';
import type { hoverInteraction } from './hover.ts';
import type { TouchAction } from '../touch-action.ts';
import type { DragZone } from '../geometry.ts';
import type { LinearRange } from '../ranges.ts';
import { onFrame } from './lifecycle.ts';
import { onDown, onMove, onUp, onCancel, onLeave, onOutside } from './pointer.ts';
import { onWheel } from './wheel-pinch.ts';

/** State and stable listeners of one pointer controller; internal to the runtime. */
export class InteractionState {
  readonly host: InteractionHost;
  settings: FxSettings;

  readonly finder = new HoverFinder();

  readonly clickFinder = new HoverFinder();

  /** Points near the pointer for `spikesnap: 'data'` when nothing is hovered (E3.10). */
  readonly spikeFinder = new HoverFinder();

  /** Some axis has `showspikes` (read on refresh; no spike work at all otherwise). */
  spikesOn = false;

  readonly cev: ComponentPointerEvent = {
    type: 'move',
    x: 0,
    y: 0,
    button: 0,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    native: undefined,
    cursor: undefined,
  };

  // Latest pointer position (container px) and the event behind it: on screen (`#sx`), and on
  // the plot plane of a 2.5D view (`#px`, the screen position otherwise).
  sx = 0;

  sy = 0;

  px = 0;

  py = 0;

  pointerInside = false;

  /** `pointerType` of the latest press or move: a finger hovers by tapping only (E6.6). */
  pointerType = '';

  declare lastEvent: Event | undefined;

  frame = 0;

  hoverPending = false;

  hoverForce = false;

  /** A component's hover label is showing. */
  componentLabel = false;

  dragPending = false;

  /** Keyboard hover (`true`), an API target to restore after layout, or no programmatic hover. */
  programmatic: true | Parameters<typeof hoverInteraction>[1] | undefined = undefined;

  drag: Drag | null = null;

  pinch: Pinch | null = null;

  readonly touches = new Map<number, { x: number; y: number }>();

  /** Several fingers landed: one-finger handling is off until every finger lifts. */
  multiTouch = false;

  /** The canvas `touch-action` (set on refresh). */
  touchAction: TouchAction = 'none';

  /** A tap hovered: presses elsewhere on the page are watched (see `#onOutside`). */
  outside = false;

  lastClick = { time: -Infinity, x: 0, y: 0 };

  wheel: Map<string, LinearRange> | null = null;

  declare wheelTimer: ReturnType<typeof setTimeout> | undefined;

  cursor = '';

  destroyed = false;

  // Result of #zoneAt (fields, not an object: it runs on every pointer move).
  declare hitSubplot: SubplotInfo | undefined;

  declare hitZone: DragZone | undefined;

  readonly entriesFor = (sp: SubplotInfo): readonly HoverEntry[] => this.host.entries(sp);

  readonly onFrame = (): void => onFrame(this);

  // ---- pointer handlers ----------------------------------------------------------------------------

  readonly onDown = (e: PointerEvent): void => onDown(this, e);

  readonly onMove = (e: PointerEvent): void => onMove(this, e);

  readonly onUp = (e: PointerEvent): void => onUp(this, e);

  readonly onCancel = (e: PointerEvent): void => onCancel(this, e);

  readonly onLeave = (e: PointerEvent): void => onLeave(this, e);

  /** A press off the chart after a tap: hide the tap's hover, like the pointer leaving. */
  readonly onOutside = (e: PointerEvent): void => onOutside(this, e);

  // ---- wheel & pinch -------------------------------------------------------------------------------

  readonly onWheel = (e: WheelEvent): void => onWheel(this, e);
  constructor(host: InteractionHost) {
    this.host = host;
    this.settings = host.settings();
  }
}
