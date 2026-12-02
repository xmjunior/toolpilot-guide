# ToolPilot Guide — Exclusive Decision Kit 2026 (Delivery Asset & SOP)

**Authorized sender:** `toolpilotguide.global@gmail.com`  
**Delivery policy:** Send ONLY after verifying an authentic inbound confirmation email matching a pre-existing `consent = true` request in `public.toolpilot_leads` (subject format: `CONFIRM TOOLPILOT GIFT [TPGIFT-XXXXXX]`, aligned sender matching the normalized request email, not unsubscribed, not in `public.toolpilot_email_suppressions`). Set `confirmed_at = now()` on the matched row before sending, and preserve SENT evidence.

---

## Track A — Newsletter Creator Fee, Break-Even & Migration Decision Kit

### 1. Reproducible Fee & Cash-Flow Matrix (Checked December 2, 2026)
Baseline scenario: **100 paying subscribers × US$5/month = US$500/month revenue** (at the 1,000 total active subscriber tier).

| Platform & Billing | Monthly Platform Fee | Upfront / Annual Cash Outlay | Break-Even vs 10% Cut | Payment Processing & Extra Notes |
| --- | --- | --- | --- | --- |
| **Substack (non-affiliate)** | US$50/mo (10%) | US$0 upfront · US$600/yr | Baseline | + Stripe (~2.9% + $0.30/txn) + 0.7% Stripe Billing recurring fee + $50 one-time custom domain |
| **beehiiv Lite — Annual** | US$49/mo equiv. | **US$588 upfront** | US$490/mo (98 paying subs at $5) | 0% platform fee; Stripe processing applies separately; up to **3 webhook endpoints** |
| **beehiiv Lite — Monthly** | US$59/mo | US$59/mo · US$708/yr | US$590/mo (118 paying subs at $5) | Costs US$9/mo more than Substack at $500/mo; keeps monthly flexibility |
| **beehiiv Pro — Annual / Monthly** | US$95 / US$109 | US$1,140/yr upfront / $1,308/yr | US$950 / US$1,090/mo | Removes branding, **unlimited webhook endpoints**, 10 team seats |
| **Ghost(Pro) Publisher (non-affiliate)** | US$29/mo annual ($35 mo) | US$348/yr upfront | US$290/mo (58 paying subs at $5) | 0% platform fee; Stripe applies; owned publication site without ad network |
| **Kit Creator (non-affiliate)** | US$33/mo annual ($39 mo) | US$390/yr upfront | US$330/mo | Free up to 10,000 subscribers (broadcasts); best for selling courses & digital products |

### 2. Decision Gate: Should You Stay or Switch?
- **Stay on Substack (or Free tier)** if paid revenue is under US$490/month (annual) or US$590/month (monthly), OR if your total list exceeds 2,500 readers with few paying subscribers (moving beehiiv Lite into higher subscriber tiers).
- **Evaluate Ghost(Pro) or Kit** if you want fixed-fee predictability below US$49/month without needing beehiiv's ad network.
- **Evaluate beehiiv Lite/Pro** only when paid revenue clears your actual total-subscriber tier break-even AND payback on switching effort is under 6 months.

### 3. 12-Point Zero-Churn Migration Checklist
1. Export full subscriber list (active, paid, free, unsubscribed, bounced/suppressed).
2. Never import unsubscribed or bounced addresses into active lists.
3. Audit total active subscribers (free + paid) to verify the real tier quote before paying.
4. Connect the exact existing Stripe account when supported so recurring renewals continue seamlessly.
5. Map custom-domain DNS records (SPF, DKIM, DMARC) at least 72 hours before cutover.
6. Set 301 redirects for top-performing archive URLs and RSS feed links.
7. Recreate core welcome automation and verify webhook limits (Lite: max 3 endpoints; Pro: unlimited).
8. Run a 2-week deliverability warmup starting with your highest-engagement segment.
9. Test checkout, cancellation, pause and receipt emails with a real test card.
10. Notify paying readers 7 days prior so billing descriptors never trigger chargebacks.
11. Monitor open rate, bounce rate and failed-payment rate for 30 days post-switch.
12. Keep old-platform read-only backup exports for 90 days before closing the account.

---

## Track B — Business SaaS Renewal & Overlap Playbook

### 1. 15-Minute Quarterly Audit Order
1. Export every recurring SaaS charge from accounting/cards (exclude passwords and customer PII).
2. Tag each tool: `Category`, `Monthly Cost`, `Paid Seats`, `Estimated Utilization %`, `Essential (Y/N)`, `Renewal Date`, `Notice Window`.
3. Flag **Priority 1**: Non-essential tools with utilization < 50% or upcoming auto-renewal within 45 days.
4. Flag **Priority 2**: Categories with 2+ overlapping subscriptions (CRM, scheduling, analytics, project tracking, email).
5. Score migration effort (hours × hourly rate + data export risk) before canceling any workflow-critical tool.

### 2. Vendor Renewal Check Script (Non-Sensitive)
> Subject: Upcoming renewal review — [Company Name]  
> Hi [Account/Support Team],  
> Our subscription renews on [Date]. Before auto-renewal, could you confirm: (1) our current active seat count vs paid seats, (2) our exact renewal rate and notice deadline, and (3) downgrade options to [Lower Tier / Reduced Seat Count] if we adjust before [Date]?  
> Thanks, [Name]

---

**Unsubscribe footer required on every delivery email:**  
`To unsubscribe from ToolPilot Guide updates at any time, reply or email toolpilotguide.global@gmail.com with subject UNSUBSCRIBE TOOLPILOT WATCHLIST.`
