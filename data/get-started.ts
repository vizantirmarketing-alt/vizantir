import { PAYMENT_TERMS } from './pricing'

export const getStartedTitle = 'Start a Web Design Project in Las Vegas'
export const getStartedDescription =
  "Fixed scope, fixed price, direct access to the builder. From first call to launch, here's how every project runs."

export const getStartedSteps = [
  {
    number: '01',
    title: 'Discovery Call',
    description:
      "A free call to align on goals, timeline, and what you're trying to ship. No pitch deck. No commitment.",
  },
  {
    number: '02',
    title: 'Custom Proposal',
    description:
      'You get a written scope: what\'s in, what\'s out, a fixed price, and a clear timeline. The tier prices are starting points, and the written scope sets the price you actually pay.',
  },
  {
    number: '03',
    title: 'Deposit',
    description:
      `${PAYMENT_TERMS.depositPercent}% down secures your spot and kicks off work. You talk to the person building the site, not layers of account staff.`,
  },
  {
    number: '04',
    title: 'Build',
    description:
      "Design and development with check-ins at milestones. Straight updates so you're never left wondering where things stand.",
  },
  {
    number: '05',
    title: 'Launch',
    description:
      'Final review, remaining balance, then we go live. You get a finished product, not a half-built site and a wish list for "phase two."',
  },
  {
    number: '06',
    title: 'Review',
    description:
      'About 30 days after launch you get a Business Impact Report and a review of what the early data shows, with recommendations for the next 90 days. Included with Essentials and Growth.',
  },
] as const
