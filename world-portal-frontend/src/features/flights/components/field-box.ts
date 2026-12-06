/**
 * The search card's fields: a label sitting inside a tall rounded box, the
 * value in bold beneath it. A box can hold one field or two joined ones
 * (From | To, Depart | Return), and rings as a whole when any part has focus.
 */
export const fieldBox = [
  "rounded-2xl border border-border/80 bg-field/70 transition-[border-color,box-shadow,background-color]",
  "hover:border-primary/40",
  "focus-within:border-ring/60 focus-within:bg-field-focus focus-within:ring-[3px] focus-within:ring-ring/25",
  "has-[[aria-invalid=true]]:border-destructive/60",
].join(" ");

/** One field's slot inside a box: label on top, value under it. */
export const fieldSlot = "grid min-w-0 content-center gap-0.5 px-4 py-2.5";

export const fieldLabel = "text-[11.5px] font-medium text-muted-foreground";

/** An input that lets its box draw the border, fill and focus ring. */
export const bareInput = [
  "h-7 rounded-none border-0 bg-transparent px-0 text-[15px] font-semibold shadow-none",
  "placeholder:font-normal",
  "focus-visible:bg-transparent focus-visible:ring-0",
  "aria-invalid:ring-0",
].join(" ");
