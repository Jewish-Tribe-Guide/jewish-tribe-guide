/** How long the Undo bar stays: long enough to read four words and reach
 *  Undo. Here, not in UndoToast.tsx, so a server route can wait it out
 *  (take back's email): a 'use client' module's export isn't its value on
 *  the server. */
export const UNDO_TOAST_MS = 5000
