import { redirect } from 'next/navigation'
import { knownParams } from '@/lib/knownCommunity'
import { routes } from '@/lib/routes'

// Feedback was a page with a form of its own until Dec 24. Tell us takes a
// note about the site as it takes one about a place, so the page went (the
// user: "I think it's all for tell us"). A saved link to it lands on the
// home, where Tell us is.
// Waits for the server, as every community screen but About does.
export const instant = false

export default async function FeedbackPage(props: PageProps<'/[community]/feedback'>) {
  const { community } = await knownParams(props.params)
  redirect(routes.home(community))
}
