export type BillingCommand =
  | { type: 'CLEAR_CART' }
  | { type: 'ADD_ITEM_BY_NAME'; name: string; qty: number }
  | { type: 'REMOVE_ITEM_BY_NAME'; name: string };

type Listener = (cmd: BillingCommand) => void;

const listeners: Listener[] = [];

export function subscribeBillingCommands(listener: Listener): () => void {
  listeners.push(listener);
  return () => {
    const idx = listeners.indexOf(listener);
    if (idx >= 0) listeners.splice(idx, 1);
  };
}

export function emitBillingCommand(cmd: BillingCommand) {
  for (const l of listeners) {
    try {
      l(cmd);
    } catch {
      // ignore individual listener errors
    }
  }
}

