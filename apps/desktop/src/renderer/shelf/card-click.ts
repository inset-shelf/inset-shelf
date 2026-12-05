import type { MouseEvent } from "react";

/** What a press can land on that takes focus or acts, as opposed to empty space. */
export const CONTROLS =
  'button, input, textarea, select, a[href], [contenteditable="true"], [role="button"], [role="checkbox"], [tabindex]:not([tabindex="-1"])';

/** A plain click on an entry's card, on the shelf or in the Archive, as far as opening the card cares. */
export interface CardClick {
  /** The card shows closed: its words are the button that opens it. */
  readonly closed: boolean;
  /** It landed on something with a click of its own: the checkbox, the picture, ⋯, a link, a tile. */
  readonly onControl: boolean;
  /** It ended a drag that selected words on the card, which stay selected to copy. */
  readonly selecting: boolean;
}

/** Whether the click opens the card: anywhere on a closed card does, as on its words, except where a control keeps the click. An open card's empty space does nothing. */
export const opensCard = (click: CardClick): boolean =>
  click.closed && !click.onControl && !click.selecting;

/**
 * A click event on a card, read as a click on the card itself. One on
 * something the card only holds in React's tree, such as a tooltip drawn
 * elsewhere on the page, counts as on a control: it is not on the card.
 */
export const cardClick = (event: MouseEvent, closed: boolean): CardClick => {
  const { currentTarget: card, target } = event;
  const selection = window.getSelection();

  return {
    closed,
    onControl:
      !(target instanceof Element) ||
      !card.contains(target) ||
      target.closest(CONTROLS) !== null,
    selecting:
      selection !== null &&
      !selection.isCollapsed &&
      selection.containsNode(card, true),
  };
};

/** Whether a double-click opens the card's details: anywhere on an open card, its words included, except where a control keeps it. A closed card's first click opens it, and the second is caught where it lands (item-row.tsx openOnSecondClick). */
export const opensDetails = (click: CardClick): boolean =>
  !click.closed && !click.onControl;
