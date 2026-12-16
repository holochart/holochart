/**
 * `decisiontree` attributes (ADR-030): tree input as the hierarchical traces take it (`ids`,
 * `labels`, `parents`) and the content of each node's card, one value per node in every data array.
 * Attributes that only Holochart has are camelCase (CONTRIBUTING).
 */
import { attr } from '@mk7s/holochart-core';

/** The statuses that have their own look; any other string is drawn neutral. */
export const DECISION_STATUSES = [
  'waiting',
  'in progress',
  'finished',
  'not taken',
  'queued',
  'failed',
] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

const statusColor = (status: string, dflt: string) =>
  attr.color({
    dflt,
    editType: 'style',
    description: `Outline, badge and link color of a node whose \`status\` is \`'${status}'\`.`,
  });

export const decisiontreeAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      labels: attr.dataArray({
        editType: 'calc',
        role: 'data',
        description:
          "The short id shown in bold at the top left of each card (`A`, `Bc`; `''` for none), and the id children name in `parents` when `ids` is not given. Without `labels`, cards show their `ids`.",
      }),
      parents: attr.dataArray({
        editType: 'calc',
        role: 'data',
        description:
          "The parent of every node, as its id (`ids`, else `labels`); `''` for a root. A parent that is no node becomes a node of its own, after the others. A row that names itself, or a chain of parents that comes back to its start, is cut where it closes.",
      }),
      kind: attr.dataArray({
        editType: 'plot',
        description:
          "A small tag after the id of each card, such as `'start'` or `'confirm'`, after a square bullet.",
      }),
      status: attr.dataArray({
        editType: 'plot',
        description:
          "The status of every node: `'waiting'`, `'in progress'`, `'finished'`, `'not taken'`, `'queued'` or `'failed'` (see `statusColors`), or any other text, drawn neutral. Shown as a badge at the top right of the card and as the color of its outline and of the link into it. `'not taken'` and `'failed'` cards are dashed and faded, `'waiting'` cards dashed and dimmed. A link is drawn solid when the branch was taken (its child is neither `'not taken'` nor `'waiting'`), else dashed.",
      }),
      text: attr.dataArray({
        editType: 'plot',
        description:
          'The body of each card, such as the question the node asks: wrapped to the card width. Rich text (`<b>`, `<i>`, `<br>`, `<a href>`, …) as in other text attributes.',
      }),
      detail: attr.dataArray({
        editType: 'plot',
        description:
          "A muted line under the body of each card, such as `'LC1-psample-local-baseline · ~10 min'`. Rich text.",
      }),
      note: attr.dataArray({
        editType: 'plot',
        description:
          'A quoted line at the bottom of each card, behind a bar in the status color, such as the decision a finished node came to. Clamped to two lines; the whole note is its tooltip. Rich text.',
      }),
      href: attr.dataArray({
        editType: 'plot',
        description:
          'A link for each card (`http`, `https`, `mailto` or a relative URL), shown as `hrefText` at the bottom of the card. Other schemes are dropped.',
      }),
      hrefText: attr.dataArray({
        editType: 'plot',
        description: "The text of each card's link. Default: `'open'`.",
      }),
      progress: attr.dataArray({
        editType: 'plot',
        description:
          'A fraction from 0 to 1 per card, drawn as a progress bar at the bottom of the card in the status color. Cards without a number have no bar.',
      }),
      progressText: attr.dataArray({
        editType: 'plot',
        description: "Text in front of each card's link, such as `'sample 13 of 20'`.",
      }),
      edgeLabel: attr.dataArray({
        editType: 'plot',
        description:
          "The label of the link into each node, such as the condition that leads to it (`'xs >= 1.05x rsync'`), drawn small just above the card. Struck through when the branch was not taken.",
      }),
      statusColors: attr.object(
        {
          waiting: statusColor('waiting', '#3a4236'),
          inProgress: statusColor('in progress', '#ff8000'),
          finished: statusColor('finished', '#77b780'),
          notTaken: statusColor('not taken', '#ca8177'),
          queued: statusColor('queued', '#0055ff'),
          failed: statusColor('failed', '#d0504a'),
          other: attr.color({
            editType: 'style',
            description:
              'Outline and badge color of a node with any other status, or none. Default: a gray that reads on the paper color.',
          }),
        },
        {
          editType: 'style',
          description:
            "The color of each status. On a light paper, `'waiting'` defaults to a light gray instead.",
        },
      ),
      card: attr.object(
        {
          width: attr.number({
            min: 80,
            dflt: 248,
            editType: 'plot',
            description: 'Width of every card in CSS px.',
          }),
          padding: attr.number({
            min: 0,
            dflt: 15,
            editType: 'plot',
            description: 'Padding inside every card in CSS px.',
          }),
          bgcolor: attr.color({
            editType: 'style',
            description:
              'Background of the cards. Default: the paper color, a little lighter on a dark paper and darker on a light one.',
          }),
          font: attr.object(
            {
              family: attr.string({
                noBlank: true,
                strict: true,
                editType: 'plot',
                description: 'CSS font-family list. Default: `layout.font.family`.',
              }),
              size: attr.number({
                min: 6,
                dflt: 13,
                editType: 'plot',
                description:
                  'Font size of the card body in CSS px; the id, tags, details and edge labels are sized from it.',
              }),
              color: attr.color({
                editType: 'style',
                description: 'Text color. Default: `layout.font.color`.',
              }),
            },
            { editType: 'plot', description: 'Font of the cards.' },
          ),
        },
        { editType: 'plot', description: 'The look of the cards.' },
      ),
      levelGap: attr.number({
        min: 0,
        dflt: 56,
        editType: 'plot',
        description:
          'Room between two levels of the tree, in CSS px, for the links and their labels.',
      }),
      nodeGap: attr.number({
        min: 0,
        dflt: 20,
        editType: 'plot',
        description: 'Room between two cards on a level, in CSS px.',
      }),
    },
    {
      description:
        'Decision tree: a top-down tree of cards, one per node, with an id, a kind, a status badge, a body, details, a note, a link and a progress bar, joined by links labeled with the condition that leads to each node. Cards are HTML at their natural size; a tree larger than its domain scrolls.',
    },
  ))();
