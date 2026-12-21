# Business Impact Report: template and working rules

Included with Essentials and Growth: one report, delivered at a review about 30
days after launch. It is a client deliverable, not a portal feature, and it
does not depend on the planned client workspace. Ongoing monthly reporting
belongs to Website Care and uses the existing report tooling under `/intel`.

The report states what was measured and what was not. It never invents a
number, a trend or a cause.

## When each part is captured

| Stage | Capture | Notes |
|---|---|---|
| Before build | Agreed business goal, audience, current conversion path, current inquiry process, what data exists and who granted access | For a new site with no history, write "Baseline unavailable". Never record a zero for something that was not measured. Note the date and method of every baseline check. |
| At delivery | Scoped deliverables, tested routes, verified forms and notifications, analytics event tests, CMS and ownership handoff, deployment status, support window, known limitations | Anything that did not pass gets a remediation item or an agreed exception. The client confirms acceptance against the signed scope. |
| About 30 days after launch | Actual data for a stated period, work done, observed issues, priorities for the next 90 days | If the data is too thin to say anything, the report says so. No trends from tiny samples. |

## Report sections

1. **Project and period.** Client or approved project label, reporting period
   with exact dates and timezone, data freshness (when each source was last
   read), approved scope and business objective.
2. **Summary.** Three to five plain sentences on what changed and what the data
   shows so far. No adjectives standing in for numbers.
3. **What was delivered.** Deliverables from the signed scope, each marked
   delivered, partly delivered (with reason) or out of scope.
4. **Verification.** Each check marked Pass, Fail or Unavailable, with the date
   tested: forms and notifications, acknowledgment email, analytics events,
   Search Console verification, structured data, performance (labelled lab or
   field data), accessibility checks, CMS access, ownership handoff.
5. **Measurement.** Only metrics from the ledger below, each with its source and
   period. Before and after only when both periods use the same source and
   definition.
6. **Inquiries.** Verified form submissions or approved booking callbacks,
   counted separately from click intent (calls, email clicks). Qualified leads
   only from a definition the client approved. Sales only when joined to client
   data with consent; otherwise "Not available".
7. **Automation opportunities.** What the assessment found, each item with the
   time it would save (marked as an estimate unless observed), effort, and
   whether it would be included work or quoted separately.
8. **Next 90 days.** Recommended actions with priority, reason, rough effort and
   whether each is covered by an existing agreement or quoted separately.
9. **Support and ownership.** Support window end date, who to contact, where the
   code, CMS and accounts live and who holds access.

## Metric ledger

| Metric | Valid source | Limitation to state |
|---|---|---|
| Users and sessions | Authorized Google Analytics property, named period and metric definition | Consent choices, blockers and configuration reduce coverage |
| Verified inquiries | Accepted form submissions or an approved booking or provider callback | Not necessarily unique, qualified or closed |
| Call, email or booking intent | Instrumented click events | Intent only, not a completed call or booking |
| Qualified leads | Client CRM status or a definition the client approved | Cannot be inferred from analytics alone |
| Closed customers or revenue | Client CRM or accounting data, with consent and a stated matching method | Never inferred from clicks or search trends |
| Search visibility | Search Console clicks, impressions, queries and pages where permitted | No ranking guarantee; data is partial and windows differ |
| Performance | A named measurement run, labelled lab or field | Lab and real-user results differ; compare like with like |
| Time saved or workflow runs | Before and after task timing, run logs where authorized | An estimate unless directly observed; maintenance cost counts |
| Work completed | Accepted tickets or the delivery log | Actual actions, not inflated hours |

## Rules for numbers

- Show "Unavailable" separately from zero.
- Percent change is "Unavailable" when the earlier value is zero. Never show
  infinity or a percentage built on a zero base.
- Compare only the same period length, metric definition and source.
- Use the stored UTC date or the client's stated timezone, and print the range.
- Any written summary drafted with help from a tool is checked line by line
  against the source data before it goes out, and uncertainties stay labelled.
- No causal claims ("the redesign caused...") without a method that supports
  them. "After launch, X happened" is the most a single period can say.
- No credentials, personal data of the client's customers, customer financials
  or private admin screens in the report.
- Nothing is sent automatically. The owner reviews and sends each report.

## Sample (illustrative structure only)

Every value below is a placeholder. It is not a real client, project or result.

> **Project:** [Client name], Essentials website
> **Period:** [Launch date] to [launch date + 30 days], America/Los_Angeles
> **Data read:** Analytics [date], Search Console [date]
>
> **Summary.** The site launched on [date] with all scoped pages live. Both
> conversion events and the inquiry flow passed testing. Search Console has
> [n] days of data, which is too little to describe a trend.
>
> **Verification.**
> | Check | Result | Tested |
> |---|---|---|
> | Inquiry form and notification | Pass | [date] |
> | Acknowledgment email | Pass | [date] |
> | Analytics conversion events (3) | Pass | [date] |
> | Search Console verification | Pass | [date] |
> | Field performance data | Unavailable (not enough traffic yet) | [date] |
>
> **Inquiries.** Verified submissions: [n]. Phone clicks: [n] (intent only).
> Qualified leads: Not available (no client definition agreed yet).
>
> **Next 90 days.**
> 1. [Action]. Priority high. [Reason]. About [effort]. Quoted separately.
> 2. [Action]. Priority medium. [Reason]. About [effort]. Included in Website Care.
