// Fixed test set for `npm run eval`. Each feedback case has a student answer with known gaps;
// good feedback should catch them. Add cases here when you see the AI get something wrong.

export interface FeedbackCase {
  id: string;
  title: string;
  description: string;
  answer: string;
  /** Gaps a good reviewer must point out. The judge checks each one. */
  mustCatch: string[];
}

export interface SolutionCase {
  id: string;
  title: string;
  description: string;
  type: 'consulting' | 'product';
  difficulty: 'easy' | 'medium' | 'hard';
}

export const FEEDBACK_CASES: FeedbackCase[] = [
  {
    id: 'coffee-tier2',
    title: 'Coffee chain expansion into Tier-2 cities',
    description:
      'A premium coffee chain with 200 stores in Indian metros is considering opening 100 stores in Tier-2 cities over 3 years. Should they do it?',
    answer:
      'I think they should expand because Tier-2 cities are growing fast and young people like coffee. They should open stores near colleges and malls, do social media marketing, and maybe offer discounts at first. This will increase revenue and brand awareness.',
    mustCatch: [
      'No market sizing or demand estimate for Tier-2 cities',
      'Ignores unit economics / store profitability (rent, ticket size, break-even)',
      'Does not consider lower willingness to pay for a premium product',
    ],
  },
  {
    id: 'spotify-retention',
    title: 'Improve retention for a music streaming app',
    description: 'A music streaming app has seen 30-day retention of new free users fall from 45% to 35%. How would you fix it?',
    answer:
      'First I would segment users into free vs paid and by acquisition channel. Then I would look at where in the first week users drop off using funnel analysis. Possible causes: worse onboarding, fewer personalised recommendations, or a change in ad load. I would A/B test a shorter onboarding and better day-1 playlists. Success metric: D30 retention back to 45%.',
    mustCatch: [
      'Does not check whether the drop is driven by a change in the mix of acquisition channels or user quality',
      'No guardrail metrics (e.g. ad revenue, listening time) for the experiments',
    ],
  },
  {
    id: 'airline-profit',
    title: 'Airline profitability decline',
    description:
      'A mid-sized domestic airline saw profits fall 40% year on year while revenue stayed flat. Diagnose the problem.',
    answer:
      'Profit = Revenue - Costs. Revenue is flat so costs must have gone up. Costs for an airline are fuel, staff, aircraft leases, airport fees and maintenance. Fuel prices probably went up, so I would recommend fuel hedging and buying more fuel-efficient aircraft.',
    mustCatch: [
      'Jumps to a conclusion (fuel) without verifying which cost actually increased',
      'Flat revenue could hide offsetting changes in price and volume (load factor, yield) that are not explored',
    ],
  },
  {
    id: 'ev-charging-pricing',
    title: 'Pricing a new EV charging subscription',
    description:
      'An EV charging network wants to launch a monthly subscription for unlimited fast charging. How should they price it?',
    answer:
      'I would use competitor-based pricing. Competitors charge around ₹1,500 a month, so we should charge ₹1,299 to undercut them. We can promote it through car dealerships. This will help us gain market share quickly.',
    mustCatch: [
      'Ignores the cost side: heavy users on an unlimited plan could make it unprofitable',
      'No value-based or willingness-to-pay analysis across customer segments',
    ],
  },
  {
    id: 'food-delivery-feature',
    title: 'New feature for a food delivery app',
    description: 'You are a PM at a food delivery app. Design a feature to increase order frequency among office workers.',
    answer:
      'Office workers are busy and want lunch quickly. Pain points: deciding what to eat, delivery delays at lunch peak, and splitting bills with colleagues. I would build "Team Lunch": one person starts a group order, colleagues add items via a link, the bill is split automatically, and it is delivered in one drop. Metric: orders per office user per week. Risk: restaurants may struggle with large orders, so cap the group size at 8.',
    mustCatch: ['Does not prioritise between the listed pain points or explain why group ordering is the one to solve first'],
  },
  {
    id: 'bank-branch-closure',
    title: 'Should a bank close rural branches?',
    description:
      'A retail bank is losing money on 300 of its 1,200 branches, mostly rural. The CEO asks whether to close them.',
    answer:
      'Yes, close them. They lose money and customers can use mobile banking instead. The savings can be invested in digital banking. I would close all 300 branches in the next 6 months to save costs quickly.',
    mustCatch: [
      'Ignores regulatory or social obligations for rural banking coverage',
      'Does not consider customers who cannot or will not switch to mobile banking, and the deposits that could be lost',
      'No alternatives considered (e.g. smaller formats, banking agents, shared branches)',
    ],
  },
];

export const SOLUTION_CASES: SolutionCase[] = [
  {
    id: 'gym-market-size',
    title: 'Market size for home gym equipment in India',
    description: 'Estimate the annual market size, in rupees, for home gym equipment in India, and say whether a new entrant should target it.',
    type: 'consulting',
    difficulty: 'medium',
  },
  {
    id: 'grocery-churn',
    title: 'Reduce churn for a quick-commerce grocery app',
    description: 'A 10-minute grocery delivery app is losing 8% of monthly active users every month. As the PM, what would you do?',
    type: 'product',
    difficulty: 'medium',
  },
  {
    id: 'pharma-entry',
    title: 'Pharma company entering generics',
    description:
      'A branded pharmaceutical company is considering entering the generic drugs market in Southeast Asia. Should it, and how?',
    type: 'consulting',
    difficulty: 'hard',
  },
];
