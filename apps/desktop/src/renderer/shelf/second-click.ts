/** The page's next click after one on a closed row's picture. */
export interface NextClick {
  /** How many clicks the system counts it as (the event's `detail`): by time and place alone, whatever the keyboard did in between. */
  readonly count: number;
  /** The row the first click opened is still the open one. */
  readonly rowOpen: boolean;
  /** The selection moved off that row since the first click, by keyboard or otherwise, wherever it is now. */
  readonly selectionMoved: boolean;
}

/** Whether that click is the second of a double-click on the row's picture, which opens it. Both clicks belong to one selection of one row: once the selection has moved, even back to that row, the click is a first click on whatever it lands on. */
export const secondClickOpens = (click: NextClick): boolean =>
  click.count >= 2 && click.rowOpen && !click.selectionMoved;
