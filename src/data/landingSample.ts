// Fixed example for the landing page: a sample answer written for it, the real AI feedback the app's
// feedback code returned for it (generated once, 2026-12-06), and the opening of the case's ideal answer.
// Not a real user's answer.
export const LANDING_SAMPLE = {
  "caseTitle": "Zomato Low Orders",
  "caseDescription": "You're a PM at Zomato. Food delivery orders in Bengaluru dropped 12% week-on-week last week. Walk me through how you'd find out why.",
  "caseType": "product",
  "caseDifficulty": "medium",
  "answer": "First I'd check if the drop is real and not a tracking or data issue, for example a broken analytics event after an app release.\n\nIf it's real, I'd split the problem into internal and external causes.\n\nInternal: did we ship an app update, change delivery fees or cut discounts last week? Were there payment failures or app crashes? Did many restaurants go offline?\n\nExternal: was there heavy rain, a holiday or a big cricket match? Did Swiggy run a big discount campaign in Bengaluru?\n\nThen I'd look at the funnel: app opens → restaurant views → add to cart → checkout → order placed, and find which step dropped the most.\n\nMy guess is that a competitor offer or a fee change is the most likely reason, and I'd confirm it with the data before deciding what to do.",
  "feedback": {
    "strengths": [
      "Quickly validates data integrity first to rule out technical tracking bugs.",
      "Categorizes potential causes logically into internal and external factors."
    ],
    "improvements": [
      "Structure the investigation upfront by laying out a clear hypothesis-driven framework before diving into details.",
      "Quantify the funnel metrics analysis to identify precisely where the drop occurs."
    ],
    "missing": [
      "Segmentation by user cohorts or device types, such as iOS versus Android users, to pinpoint localized issues.",
      "Evaluation of supply-side metrics like delivery partner availability and surge pricing impacts."
    ],
    "frameworks": [
      "Issue Tree / MECE Framework: Break down the 12 percent drop mutually exclusively and collectively exhaustively into internal, external, supply, and demand buckets.",
      "AARRR Funnel: Map the customer journey from app open through checkout to isolate the specific leaky step."
    ]
  },
  "idealExcerpt": "## 1. Clarifying questions & assumptions\n- Is this drop isolated to Bengaluru, or are other Tier 1 cities seeing similar week-on-week declines? **Assumption:** It is isolated to Bengaluru; other markets are stable within a +/- 1% band.\n- Are both order volume and GMV down by the same 12%, or is Average Order Value shifting? **Assumption:** Order volume is down 12%, while Average Order Value is flat at 450 rupees.\n\n## 2. Goal & north-star metric\n- **Business Goal:** Diagnose the root cause of the 12% drop in Bengaluru food delivery orders, halt the decline, and restore order volume to baseline within 14 days.\n- **North-Star Metric:** **Completed Daily Food Delivery Orders** in Bengaluru.\n\n## 3. Target users\n- **Focus Segment:** **Occasional Users** (1-3 orders a month). Power Users have ingrained habits, and New Users fluctuate with marketing spend, so a sudden market-wide drop is most likely driven by Occasional Users holding back due to friction or cost."
} as const;
