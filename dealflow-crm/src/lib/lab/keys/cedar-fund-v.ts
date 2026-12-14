import type { CaseKey } from "../types";
import { fmt } from "../format";
import { cedarFundV } from "../cases/cedar-fund-v";
import { mandateGrader, metricChallenge, negotiator, textChallenge } from "./helpers";

export const CEDAR_V_EVENT: CaseKey["event"] = {
  id: "fast-calls-drought",
  date: "2027-03-15",
  title: "Cedar deploys fast, and exits stall",
  body:
    "Cedar Fund V annual meeting: 'Valuations reset and we leaned in.' Cedar called 44% of investable capital in year one and expects to keep front-loading: each year's investing about 1.6 times the next. In the same meeting Cedar says exit markets are shut. It will hold companies about two years longer than planned and expects no distributions until then.\n\nA Fund IV realization review also confirms what the data room showed: across all deals, Cedar's gross multiple is about 1.8x.",
  changes: { callAccel: 1.6, droughtYears: 2, grossMultiple: 1.8 },
  changeNotes: ["Calls front-loaded: each year's investing 1.6 times the next.", "No exits for two extra years; companies sit at their marked value until then.", "Gross multiple 1.8x on the full record."],
  question: "Does your commitment still fit the $18M budget?",
  paths: [
    { id: "size", label: "Size to the worst year", consequence: "The worst year now calls about 40.5% of the commitment. Up to about $44M fits $18M; $75M overshoots by $12.4M." },
    { id: "keep", label: "Total calls are unchanged", consequence: "Total calls are, but the budget is annual: year one calls $30.4M on $75M." },
    { id: "sell", label: "Sell other assets", consequence: "That is exactly what the budget exists to prevent." },
  ],
};

export const cedarFundVKey: CaseKey = {
  caseId: "cedar-fund-v",
  checkpoints: {
    trackPick: { kind: "choice", correct: ["all"], feedback: { pitch: "The 2.6x leaves out two losers: Tallis (written off) and Pemberton (25 cents on the dollar). Selection isn't proof.", realized: "Closer, but the four Fund IV deals are a quarter of the record. Leaving them out drops Cedar's most recent work.", best: "One deal is an anecdote, not a base rate." }, worked: "Use every deal: $828M of value on $460M invested is 1.8x gross. The six realized deals alone are 1.78x; the pitch book's 2.6x is the four realized winners only.", hints: ["Which deals does the 2.6x include?", "Add up the whole table.", "828 ÷ 460."] },
    evidence: { kind: "evidence", required: ["track:total"], alternatives: [["track:fn0"], ["track:tallis", "track:pemberton"]], accepted: ["track:total", "track:fn0", "track:tallis", "track:pemberton", "pitch:gross"], worked: "The track table totals 1.8x, and its footnote says the 2.6x covers only the four profitable realized deals. Tallis and Pemberton are flagged as missing from the pitch book.", hints: ["Compare the pitch book's basis with the deal table.", "Which deals are 'not in the pitch book'?", "Pin the total row or the footnote."] },
    gross: { kind: "numeric", answer: 1.8, tolerance: { abs: 0.005 }, mistakes: [{ value: 2.6, code: "stale", message: "That's the pitch book's four winners. Use all ten deals." }, { value: 1.783333, code: "wrong", message: "That's the six realized deals only. The question asks for all ten." }], worked: "$828M ÷ $460M = 1.8x gross.", hints: ["Total value ÷ total invested.", "Include the write-offs and the unrealized marks.", "828 ÷ 460."] },
    call1: { kind: "numeric", answer: 17.8125, tolerance: { abs: 0.05 }, mistakes: [{ value: 18.75, code: "wrong", message: "Fees are paid out of the commitment, so they reduce what's left to invest. Investable capital is 75 × (1 − 4 × 2% − 5 × 1%) = $65.25M." }, { value: 16.3125, code: "wrong", message: "That's the investment only. Add the $1.5M management fee." }], worked: "Fees over the fund's life: 2% × 4 years + 1% × 5 years = 13% of $75M. Investable capital is $65.25M, or $16.31M a year, plus $1.5M of fees = $17.81M a year. That just fits $18M.", hints: ["Fees come out of the commitment too.", "Investable = commitment × (1 − total fee %).", "65.25 ÷ 4 + 1.5."] },
    net: { kind: "numeric", answer: 1.4268, tolerance: { abs: 0.005 }, mistakes: [{ value: 1.8, code: "wrong", message: "That's gross. Fees and carry come out before the LP is paid." }, { value: 1.9836, code: "stale", message: "That's at the pitch book's 2.6x. Use 1.8x." }], worked: "Each dollar invested returns 1.8, less 20% carry on the 0.8 gain = 1.64. Only 87% of commitments are invested, so distributions are 1.64 × 87% = 1.4268 per dollar called.", hints: ["Use the model's net TVPI at 1.8x.", "Carry on gains, then fees reduce what's invested.", "About 1.43x."] },
    predict: { kind: "prediction", answer: 30.374676, tolerance: { abs: 5 }, worked: "With 1.6x front-loading, year one takes 1.6³ ÷ (1.6³ + 1.6² + 1.6 + 1) = 44.3% of investable capital: $28.9M plus the $1.5M fee and nothing coming back yet. Net outflow is about $30.4M, against $17.8M on even pacing.", hints: ["Front-loading changes the timing, not the total.", "Weights 4.096, 2.56, 1.6, 1 over four years.", "About $30M."] },
    terms: { kind: "terms", worked: "Commit about $44M at the 2% fee. Under fast calls and a drought, the worst year calls 40.5% of the commitment, so $44M is the largest that fits $18M. The $50M fee break saves about $0.5M over the fund's life but its worst year is $20.5M.", grade: mandateGrader(cedarFundV.tests, { passDecisions: ["decline"], bonus: (ctx) => ((ctx.inputs.commitment ?? 75) < 30 && ctx.decision === "commit" ? { points: -0.1, note: "So small a commitment barely moves the endowment and risks losing access to Fund VI." } : null) }), hints: ["Stress pacing, not just the total.", "Use the solver for the largest commitment that passes.", "About $44M."] },
    eventGap: { kind: "numeric", answer: 12.374676, tolerance: { abs: 0.05 }, mistakes: [{ value: 0, code: "stale", message: "That's on even pacing. Use the 'After event' scenario." }, { value: 30.374676, code: "wrong", message: "That's the year's outflow. The question asks how far it exceeds $18M." }], worked: "Year-one net outflow on $75M is $30.37M, $12.37M over the $18M budget.", hints: ["Open the 'After event' scenario on $75M.", "Largest net outflow − 18.", "About $12.4M."] },
    revised: { kind: "choice", correct: ["size"], feedback: { keep: "The budget is annual. Total calls don't change, but year one's do.", sell: "Selling other assets to meet calls is what the budget exists to prevent, and it usually means selling at a bad time.", default: "Missing a call forfeits the interest under the LPA." }, worked: "Size to the worst year: 18 ÷ 0.405 ≈ $44M. On $75M the foundation would need $12.4M from asset sales in year one.", hints: ["The constraint is the worst single year.", "What fraction of the commitment does year one call now?", "18 ÷ 40.5%."] },
    defend: { kind: "text", sample: "We commit $44M to Cedar Fund V, not the $75M asked. The pitch book's 2.6x excludes two losers; on every deal, Cedar is 1.8x gross, which nets to about 1.43x after fees and carry, above our 1.35x target. The ask assumes even calls, which fit $18M only just. If Cedar front-loads at 1.6x and exits stall for two years, the worst year calls 40.5% of the commitment: $30.4M on $75M. $44M keeps that inside $18M. The fee break at $50M isn't worth breaking the budget.", worked: "Self-assessed against the rubric.", hints: ["Lead with the size.", "Gross on the full record, then net.", "The worst year, not the total."] },
  },
  diligence: {
    writeoffs: { id: "writeoffs", kind: "risk", response: "The agent says Tallis and Pemberton were 'Fund II and III strategies the firm no longer pursues'. Pemberton was led by a partner still at Cedar.", why: "Excluding losses because the strategy changed is still selection." },
    team: { id: "team", kind: "data", response: "Two of the three partners behind Northgate and Brightline left Cedar in 2022.", why: "The best realized deals were made by people who are gone." },
    pace: { id: "pace", kind: "data", response: "Fund IV called 38% of commitments in its first year.", why: "Cedar has front-loaded before; even pacing is a hope, not a plan." },
    pipeline: { id: "pipeline", kind: "data", response: "Cedar has signed letters of intent on three companies worth $310M of equity, to close in the first 12 months.", why: "A heavy first year is already in view." },
    marks: { id: "marks", kind: "risk", response: "Fund IV marks are set by Cedar each quarter using public comparables, reviewed but not set by a third party.", why: "Unrealized value is the GP's estimate." },
    loss: { id: "loss", kind: "unavailable", response: "Cedar does not publish a loss ratio; it says the data room is complete.", why: "Compute it yourself: 2 of 6 realized deals lost money." },
    references: { id: "references", kind: "data", response: "One Fund IV LP that did not re-up says it 'couldn't keep up with the calls in 2018'.", why: "Pacing risk is real for LPs with tight budgets." },
  },
  topDiligence: ["writeoffs", "pace", "pipeline"],
  discrepancy: { title: "The 2.6x leaves out the write-offs, and the $75M ask assumes even calls", resolution: "On every deal, Cedar is 1.8x gross and about 1.43x net, still above Barrow Ridge's 1.35x. But Fund IV front-loaded calls, and Fund V's pipeline points the same way. With 1.6x front-loading and a two-year drought, the worst year calls 40.5% of the commitment. Commit about $44M, not $75M.", exhibit: "track" },
  adjustments: { pitch: "Not supported: the 2.6x is the four profitable realized deals. All ten deals are 1.8x." },
  negotiate: negotiator([
    { when: (t) => (t.commitment ?? 75) < 25, outcome: "reject", message: "Cedar's minimum commitment is $25M.", why: "Minimum commitment $25M." },
    { when: (t) => (t.mgmtFee ?? 0.02) < 0.0175 - 1e-9, outcome: "counter", message: "Our best fee is 1.75%, for commitments of $50M or more.", counter: (t) => ({ ...t, mgmtFee: (t.commitment ?? 75) >= 50 ? 0.0175 : 0.02 }), why: "Fee floor 1.75%." },
    { when: (t) => (t.commitment ?? 75) < 50 && (t.mgmtFee ?? 0.02) < 0.02 - 1e-9, outcome: "counter", message: "The fee break needs $50M. Below that it's 2%.", counter: (t) => ({ ...t, mgmtFee: 0.02 }), why: "Fee break only at $50M+." },
  ], "Understood. We'll put Barrow Ridge down for that amount.", "Within Cedar's terms: commitment ≥ $25M; 1.75% fee only at $50M or more."),
  event: CEDAR_V_EVENT,
  challenges: [
    metricChallenge({ id: "gap", persona: "risk", when: (c) => c.decision !== "decline", metric: "liquidityGap", which: "stress", unit: "usd_m", tol: { abs: 0.05 }, prompt: () => "After the event, how far does your worst year exceed the $18M budget?", guide: (c) => `$${fmt(c.metric("liquidityGap", "stress"), "usd_m")}M over budget.` }),
    metricChallenge({ id: "tvpi", persona: "cio", when: () => true, metric: "netTvpi", which: "stress", unit: "x", tol: { abs: 0.01 }, prompt: () => "What net TVPI do you project after the event?", guide: (c) => `${fmt(c.metric("netTvpi", "stress"), "x")}.` }),
    textChallenge({ id: "pitch", persona: "lp", when: (c) => (c.adjustments.pitch ?? "accept") === "accept", prompt: "You underwrote 2.6x gross. Why leave out Tallis and Pemberton?", guide: "You shouldn't: on all ten deals Cedar is 1.8x gross." }),
    textChallenge({ id: "irr", persona: "cio", when: () => true, prompt: "Net TVPI clears 1.35x, but what does the drought do to the IRR, and does that matter?", guide: "Net IRR falls from about 7.7% to 5.4% because the same dollars come back two years later. A 1.43x over ten-plus years is a weak buyout return; the TVPI test alone can hide that." }),
  ],
  fallbackChallenges: [
    { id: "trough", persona: "risk", prompt: "On a $44M commitment after the event, what is the J-curve trough (lowest cumulative net cash flow)?", answer: { value: -43.12, unit: "usd_m", tolerance: { abs: 0.1 } }, guide: "About −$43.1M: almost the whole commitment is out before the first exit." },
    { id: "fees", persona: "lp", prompt: "Why do fees reduce the multiple on money called, not just the return?", guide: "Fees are called from your commitment but never invested, so 13% of called capital earns nothing." },
  ],
  interview: [
    { q: "What is the difference between gross and net returns in a fund?", a: "Gross is the deal-level return on invested capital. Net is what LPs earn after management fees, expenses and carried interest." },
    { q: "What is the J-curve?", a: "Early in a fund's life, LP cash flows are negative (calls and fees) and marks are flat; distributions arrive later, so cumulative returns dip before rising." },
    { q: "What are DPI, RVPI and TVPI?", a: "Distributions ÷ paid-in, NAV ÷ paid-in, and their sum. DPI is realized; RVPI is the GP's marks." },
    { q: "Why does call pacing matter to an LP?", a: "Calls must be met on short notice. If calls come faster than distributions, the LP has to find cash, sometimes by selling other assets at bad times." },
    { q: "How do you test a GP's track record?", a: "Use every deal, realized and unrealized, check who made them, look at loss ratios and dispersion, and compare gross with net to LPs." },
  ],
  defensible: [
    { decision: "Commit about $44M at 2%", when: "The worst-year call fits $18M under fast calls and a drought, and net TVPI is about 1.43x on the full record." },
    { decision: "Decline", when: "If you judge the departed partners and the low net IRR outweigh a 1.43x TVPI. Say what would change your mind." },
  ],
  drills: {},
  fixtures: [
    { label: "Gross multiple, all ten deals", value: 1.8, unit: "x", check: { scenario: "base", metric: "grossTrack", tol: 1e-9 } },
    { label: "Annual call on even pacing, $75M", value: 17.8125, unit: "usd_m", check: { scenario: "base", metric: "maxCall", tol: 1e-9 } },
    { label: "Net TVPI at 1.8x gross", value: 1.4268, unit: "x", check: { scenario: "base", metric: "netTvpi", set: { grossMultiple: 1.8 }, tol: 1e-9 } },
    { label: "Net TVPI at the pitch book's 2.6x", value: 1.9836, unit: "x", check: { scenario: "base", metric: "netTvpi", set: { grossMultiple: 2.6 }, tol: 1e-9 } },
    { label: "Net IRR at 1.8x, even pacing", value: 0.076723, unit: "pct", check: { scenario: "base", metric: "netIrr", set: { grossMultiple: 1.8 }, tol: 1e-5 } },
    { label: "Largest call with 1.6x front-loading", value: 30.374676, unit: "usd_m", check: { scenario: "downside", metric: "maxCall", tol: 1e-5 } },
    { label: "Liquidity gap after the event, $75M", value: 12.374676, unit: "usd_m", check: { scenario: "event", metric: "liquidityGap", tol: 1e-5 } },
    { label: "Net IRR after the event", value: 0.054199, unit: "pct", check: { scenario: "event", metric: "netIrr", tol: 1e-5 } },
    { label: "Liquidity gap after the event, $44M", value: 0, unit: "usd_m", check: { scenario: "event", metric: "liquidityGap", set: { commitment: 44 }, tol: 1e-9 } },
    { label: "Liquidity gap after the event, $50M at 1.75%", value: 2.484334, unit: "usd_m", check: { scenario: "event", metric: "liquidityGap", set: { commitment: 50, mgmtFee: 0.0175 }, tol: 1e-5 } },
    { label: "Fund IV DPI", value: 0.826087, unit: "x", check: { scenario: "base", metric: "dpi", tol: 1e-5 } },
    { label: "Fund IV TVPI", value: 1.695652, unit: "x", check: { scenario: "base", metric: "tvpi", tol: 1e-5 } },
  ],
};
