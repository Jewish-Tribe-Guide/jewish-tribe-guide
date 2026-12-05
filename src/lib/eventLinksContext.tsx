'use client'

import { createContext, useContext } from 'react'
import { NO_EVENT_LINKS, type EventLinks } from './eventLinks'

// The page's event links (eventLinks.ts), for a listing to show.
const EventLinksContext = createContext<EventLinks>(NO_EVENT_LINKS)

export function EventLinksProvider({ links, children }: { links: EventLinks; children: React.ReactNode }) {
  return <EventLinksContext.Provider value={links}>{children}</EventLinksContext.Provider>
}

export const useEventLinks = () => useContext(EventLinksContext)
