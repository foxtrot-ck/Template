// Opens the chat bubble (./guest-bubble.ts) from the site's own buttons, without loading the bubble's code with them:
//
//   <a href={whatsapp} onClick={e => { if (openGuestChat()) e.preventDefault(); }}>
/** the event the bubble listens for; it answers with preventDefault */
export const GUEST_OPEN_EVENT = 'f-ck:guest-chat:open';

/** opens the chat; false when it cannot be opened here now (switched off, not on this page, not loaded yet) */
export const openGuestChat = (): boolean => !window.dispatchEvent(new Event(GUEST_OPEN_EVENT, { cancelable: true }));
