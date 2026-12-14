# Independent Summit check in plain Python (no app code). Run: python3 scripts/lab-independent-check.py
# Independent check of the Summit answer table (not using app code).
def irr(flows, lo=-0.99, hi=1.0):
    f=lambda r: sum(c/(1+r)**t for t,c in enumerate(flows))
    for _ in range(200):
        m=(lo+hi)/2
        if f(lo)*f(m)<=0: hi=m
        else: lo=m
    return (lo+hi)/2

def schedule(face, oid, cash_rate, pik_rate, ebitda1, growth, capex, nwc, tax, amort_pct=0.02, sweep=0.5, years=5, recovery=1.0, support=False):
    P=face; flows=[-face*(1-oid)]; rows=[]
    for y in range(1,years+1):
        e=ebitda1*(1+growth)**(y-1)
        ci=cash_rate*P; pik=pik_rate*P
        fcf=e-ci-capex-nwc-tax
        amort=min(amort_pct*face, P+pik)
        avail=fcf-amort
        sw=sweep*avail if avail>0 else 0
        end=P+pik-amort-sw
        receipt=ci+amort+sw
        if y==years:
            balloon=end*recovery; receipt+=balloon; end_after=0
        rows.append(dict(y=y,e=e,ci=ci,pik=pik,fcf=fcf,amort=amort,sweep=sw,end=end,gap=avail if avail<0 else 0))
        flows.append(receipt); P=end
    return rows, flows

rows,flows=schedule(100,0.02,0.09,0.01,25,0.06,3,1.5,2.5)
print("seller Y1", rows[0]); print("seller IRR", irr(flows))
print("normalized lev",100/23, "mult",250/23)
print("stress closing lev",100/18,"cov",18/9.5, "cushions",5-100/18, 18/9.5-1.75)
rows,flows=schedule(100,0.02,0.095,0.01,18,0.02,3.5,3,1)
print("stress Y1", rows[0])
for r in rows: print(r)
print("stress IRR (receipts as scheduled, interim funded, 85% balloon)", irr(schedule(100,0.02,0.095,0.01,18,0.02,3.5,3,1,recovery=0.85)[1]))
print("max debt lev",18*5,"cov",18/(1.75*0.095),"cash BE",10.5/(0.095+0.02))
print("at 85: lev",85/18,"Y1 cushion", 18-0.095*85-3.5-3-1-0.02*85)
print("funding 85", 85*0.98, 250+5-85*0.98, "at 100", 98, 255-98)

# ---- Summit sponsor seat (independent) ----
def sponsor(price, e1, g, exit_mult, face=100, oid=0.02, fees=5, cash_rate=0.09, pik=0.01, capex=3, nwc=1.5, tax=2.5, amort=0.02, sweep=0.5, years=5):
    P = face; C = 0.0; flows = [-(price + fees - face*(1-oid))]
    for y in range(1, years+1):
        e = e1*(1+g)**(y-1); ci = cash_rate*P; pk = pik*P
        fcf = e - ci - tax - capex - nwc; am = min(amort*face, P+pk)
        pre = C + fcf - am; sup = 0; sw = 0
        if pre < 0: sup = -pre; pre = 0
        else: sw = min(sweep*max(0, min(fcf-am, pre)), P+pk-am)
        C = pre - sw; P = P + pk - am - sw
        flows.append(-sup)
    eq = max(0, exit_mult*e - (P - C)); flows[-1] += eq
    return flows, eq
f, eq = sponsor(250, 23, 0.06, 10)
print("sponsor e1=23 exit equity", eq, "IRR", irr(f))
# highest price for 15%: equity0 = eq/1.15^5 ; price = equity0 + 98 - 5
e0 = eq/1.15**5; print("max bid @15%", e0 + 98 - 5)
print("equity at 85 face", 250+5-85*0.98, "extra", (250+5-85*0.98)-(250+5-98))
fs, eqs = sponsor(250, 18, 0.02, 10, cash_rate=0.095, capex=3.5, nwc=3, tax=1)
print("stress sponsor flows", fs)

# ---------- Patchbay (seed VC) ----------
# Closed-form pool shuffle with a discounted SAFE: preFD = (base - poolNow) / (1 - t*Post/Pre - 1/(Pre*(1-d)))... solved directly.
pre, new, t, base, pool_now, safe_amt, d = 12.0, 3.0, 0.10, 8.5, 0.5, 1.0, 0.20
post_ratio = (pre + new) / pre
# preFD = base + (t*post_ratio*preFD - pool_now) + safe_amt*preFD/(pre*(1-d))
preFD = (base - pool_now) / (1 - t * post_ratio - safe_amt / (pre * (1 - d)))
price = pre / preFD
post_sh = preFD * post_ratio
print("patchbay price", price, "founders", 8 / post_sh, "ours", (2 / price) / post_sh)
p2 = 40 / post_sh
ours = 2 / price + 1 / p2
tot = post_sh + 8 / p2
print("patchbay diluted", ours / tot, "proceeds@300", 300 * ours / tot)

def runway(cash, mrr, newm, ng, churn, gm, opex, og):
    for m in range(1, 121):
        mrr = mrr * (1 - churn) + newm
        cash -= opex - mrr * gm
        if cash < 0:
            return m
        newm *= 1 + ng
        opex *= 1 + og
    return 120

print("patchbay runway proposed (MRR 100k)", runway(0.9 + 3, 0.10, 0.012, 0.03, 0.02, 0.8, 0.45, 0.02))
print("patchbay runway after event, $4M round, flat 0.40 opex", runway(0.9 + 4, 0.088, 0.012, 0.0, 0.03, 0.8, 0.40, 0.0))

# ---------- Linden Court (multifamily value-add) ----------
# Each group of 30 units: rent $/unit/yr. A renovated group rolls in its year: 2 months dark, 0.5 month free,
# then market x (1+g)^(t-1) x 1.15. Unrenovated groups escalate 3%/yr. NOI before reno/reserve.
def linden(price, opex1, ltv=0.65, rate=0.06, exit_cap=0.055, years=5, g=0.03, esc=0.03, prem=0.15, reno=12000,
           down=2.0, free=0.5, vac=0.05, bad=0.01, other=0.15, og=0.03, reserve=0.036, sale=0.02, close=0.02, fee=0.01):
    groups = [(18000, 19200, 1, True), (18000, 19200, 2, True), (18600, 19200, 3, True), (21000, 21000, None, False)]
    loan = ltv * price
    pmt = loan * rate / (1 - (1 + rate) ** -30)
    bal = loan
    noi, ds, cap = [], [], []
    for t in range(1, years + 2):
        gpr = dark = conc = 0.0
        reno_cost = 0.0
        for rent, mkt, roll, renov in groups:
            in_place = 30 * rent * (1 + esc) ** (t - 1) / 1e6
            new = 30 * mkt * (1 + g) ** (t - 1) * (1 + prem) / 1e6
            if roll is None or t < roll:
                gpr += in_place
            else:
                gpr += new
                if t == roll:
                    dark += new * down / 12
                    conc += new * free / 12
                    reno_cost += 30 * reno / 1e6
        occ = gpr - dark
        gv = vac * occ
        bd = bad * (occ - gv - conc)
        egi = occ - gv - conc - bd + other * (1 + g) ** (t - 1)
        noi.append(egi - opex1 * (1 + og) ** (t - 1))
        if t <= years:
            interest = rate * bal
            d = interest if t <= 2 else pmt
            bal -= d - interest
            ds.append(d)
            cap.append(reno_cost + reserve)
    equity0 = price * (1 + close) + loan * fee - loan
    flows = [-equity0] + [noi[k] - cap[k] - ds[k] for k in range(years)]
    flows[-1] += noi[years] / exit_cap * (1 - sale) - bal
    return {"y1dscr": noi[0] / ds[0], "goingIn": noi[0] / price, "irr": irr(flows), "flows": [round(x, 5) for x in flows]}

print("linden T-12 cap", 1.281 / 27, "T-12 IO DSCR", 1.281 / (0.06 * 0.65 * 27), "broker cap", 1.401 / 27)
print("linden base (T-12 opex)", linden(27, 0.95))
print("linden seller opex", linden(27, 0.83))
print("linden event (opex 1.07)", linden(27, 1.07))
print("linden event at $24.0M", linden(24, 1.07))

# ---------- Cedar Fund IV (LP interest secondary) ----------
# Price = bid% x reference NAV + calls since - distributions since. Buyer then funds $4M over 2 years, returned at
# 1.2x in year 4 (+delay). Each asset pays share x adjusted NAV x multiple, less 20% carry on the gain; fees 1.5%
# of NAV still held at the start of each year.
def cedar(bid, delay=0, haircut=1.0, defer=0.0):
    ref, calls_since, dists_since = 40.0, 1.0, 6.0
    adj = ref + calls_since - dists_since
    price = bid * ref + calls_since - dists_since
    assets = [(0.4, 1, 1.25), (0.3, 2, 1.15), (0.2, 3, 1.4), (0.1, 4, 0.5)]
    horizon = max(y + delay for _, y, _ in assets) + 1
    cf = [0.0] * (horizon + 1)
    cf[0] -= price * (1 - defer)
    cf[1] -= price * defer
    held = adj
    for t in range(1, horizon + 1):
        if t <= 2:
            cf[t] -= 2.0
        cf[t] -= 0.015 * held
        for share, y, mult in assets:
            if y + delay == t:
                basis = share * adj
                gross = basis * mult * haircut
                cf[t] += gross - 0.2 * max(0.0, gross - basis)
                held -= basis
        if t == 2 + 2 + delay:
            cf[t] += 4.0 * 1.2 - 0.2 * 0.8
    paid = -sum(x for x in cf if x < 0)
    got = sum(x for x in cf if x > 0)
    return {"price": price, "adjNav": adj, "disc": 1 - price / adj, "irr": irr(cf), "moic": got / paid, "flows": [round(x, 5) for x in cf]}

print("cedar base 85%", cedar(0.85))
print("cedar event (delay 1) 85%", cedar(0.85, delay=1))
print("cedar event 76%", cedar(0.76, delay=1))
print("cedar event 80% + 25% deferred", cedar(0.80, delay=1, defer=0.25))
print("cedar fund TVPI/DPI", (38 + 40) / 46, 38 / 46)

# ---------- Northstar Retail (long/short equity) ----------
eps_implied = 30 / 13
margin_implied = (eps_implied * 130 / (1 - 0.25) + 40) / 8000
bull_px = ((8000 * 0.07 - 40) * 0.75 / 130) * 14
print("northstar implied margin", margin_implied, "bull price", bull_px)
def ns_pnl(w, px, months, nav=500.0, entry=30.0, div=0.02, hedge_w=0.0, hedge_ret=0.0, borrow=0.005):
    notional = w * nav
    pnl = notional * (px / entry - 1) + div * notional * months / 12
    if hedge_w:
        pnl += -hedge_w * nav * hedge_ret - borrow * hedge_w * nav * months / 12
    return pnl
sc = [(42, 12, 0.3, 0.10), (34.5, 12, 0.45, 0.05), (20, 6, 0.25, -0.15)]
for label, w, hw in [("long 5%", 0.05, 0), ("long 3%", 0.03, 0), ("pair 5/5", 0.05, 0.05)]:
    p = [ns_pnl(w, px, m, hedge_w=hw, hedge_ret=h) for px, m, _, h in sc]
    exp = sum(q * x for (_, _, q, _), x in zip(sc, p))
    print("northstar", label, "expected bps", exp / 500 * 1e4, "stress bps", -min(p) / 500 * 1e4)
bear_ret = ns_pnl(1.0, 20, 6) / 500  # stress return per unit of notional
print("northstar max long weight", 0.01 / -bear_ret, "realized at $24 (5%)", 25 * (24 / 30 - 1))
down = [ns_pnl(0.05, 42, 12), ns_pnl(0.05, 34.5, 12), ns_pnl(0.05, 17, 6)]
print("northstar downside expected bps", (0.2 * down[0] + 0.4 * down[1] + 0.4 * down[2]) / 500 * 1e4, "max weight at $17", 0.01 / -(17 / 30 - 1 + 0.01))

# ---------- Prediction checks (downside scenarios) ----------
p2d = 24 / post_sh
ours_d = 2 / price + 1 / p2d
tot_d = post_sh + 8 / p2d
print("patchbay downside: diluted", ours_d / tot_d, "proceeds @60", 60 * ours_d / tot_d, "moic", 60 * ours_d / tot_d / 3)
print("linden downside (T-12 opex)", linden(27, 0.95, g=0.01, prem=0.08, down=3.0, exit_cap=0.0625)["irr"])
cd = cedar(0.85, delay=2, haircut=0.8)
print("cedar downside moic", cd["moic"])

# ---------- ForgeLine (cyclical credit) ----------
# Annual: cash interest 10% on opening principal, 1% amortization of original face, 50% sweep of cash above the
# $2M minimum (after repaying any revolver), revolver draws to restore minimum cash; a shortfall beyond the cash
# cushion is a missed payment -> recovery 55% of the claim (revolver first) one year later. Funding 98% of face.
def forgeline(face, e1, growth, nwc, revolver=0.0, years=5, rate=0.10, capex=2.5, taxes=1.0):
    P, R, C = face, 0.0, 2.0
    flows = [-face * 0.98]
    for k in range(years):
        e = e1 * (1 + growth) ** k
        interest = rate * P
        fcf = e - interest - rate * R - taxes - capex - nwc
        amort = min(0.01 * face, P)
        pre = C + fcf - amort
        sweep = 0.0
        short = 0.0
        if pre >= 2.0:
            repay = min(R, pre - 2.0); R -= repay; pre -= repay
            elig = max(0.0, min(fcf - amort - repay, pre - 2.0))
            sweep = min(0.5 * elig, P - amort)
            C = pre - sweep
        else:
            gap = 2.0 - pre
            draw = min(gap, max(0.0, revolver - R)); R += draw
            short = gap - draw
            C = 2.0
            if short > 1e-9:
                used = min(short, 2.0); C = 2.0 - used; short -= used
        P_close = P - amort - sweep
        flows.append(max(0.0, interest + amort + sweep - short))
        if short > 1e-9:
            claim = P_close + short
            value = 0.55 * (claim + R)
            rec = min(claim, value - min(value, R))
            flows.append(rec)
            return {"irr": irr(flows), "loss": claim - rec, "default_year": k + 1}
        P = P_close
        if k == 0:
            first_cushion = fcf - amort
    flows[-1] += P
    return {"irr": irr(flows), "loss": 0.0, "cushion1": first_cushion}

print("forgeline lev", 55 / 11, "cov", 11 / (0.10 * 55), "kessler receivables", 0.3 * 100 * 45 / 365)
print("forgeline base", forgeline(55, 11, 0.03, 0.5))
print("forgeline downside cushion1 (55, 8.0, nwc 1.5)", 8 - 5.5 - 1 - 2.5 - 1.5 - 0.55)
print("forgeline event cushion1 at 55", 9.5 - 5.5 - 1 - 2.5 - 2 - 0.55)
print("forgeline event 55 no revolver", forgeline(55, 9.5, 0.02, 2.0))
print("forgeline event 45 no revolver", forgeline(45, 9.5, 0.02, 2.0))
print("forgeline event 45 + $4M revolver", forgeline(45, 9.5, 0.02, 2.0, revolver=4))

# ---------- HarborPoint (PIK amendment) ----------
# Cash rate 10.5%; a toggle share t of it accrues as PIK plus a PIK premium; 1% amortization of face;
# 50% (or 100%) sweep of cash above $3M; balloon after 4 years vs 6.0x final-year EBITDA.
def harbor(face, e1, g, t, pik_prem, fee, sweep=0.5, years=4):
    P, C = face, 3.0
    flows = [-face * (1 - fee)]
    for k in range(years):
        e = e1 * (1 + g) ** k
        cash_int = 0.105 * (1 - t) * P
        pik = (0.105 * t + pik_prem) * P
        fcf = e - cash_int - 0.5 - 3.0
        amort = 0.01 * face
        pre = C + fcf - amort
        sw = min(sweep * max(0.0, min(fcf - amort, pre - 3.0)), P + pik - amort) if pre >= 3 else 0.0
        C = pre - sw if pre >= 3 else 3.0
        P = P + pik - amort - sw
        flows.append(cash_int + amort + sw)
        if k == 0:
            cushion = fcf - amort
            pik1 = pik
    flows[-1] += P
    ey = e1 * (1 + g) ** (years - 1)
    return {"pik1": pik1, "cushion1": cushion, "balloon": P, "refi_x": P / ey, "gap_at_6x": P - 6 * ey, "irr": irr(flows)}

print("harbor lev", 80 / 14)
print("harbor requested (14)", harbor(80, 14, 0.02, 0.5, 0.01, 0.01))
print("harbor downside requested", harbor(80, 12, -0.04, 0.5, 0.01, 0.01))
print("harbor event requested", harbor(80, 12.5, -0.02, 0.5, 0.01, 0.01))
print("harbor event $70M, 25% toggle, 100% sweep", harbor(70, 12.5, -0.02, 0.25, 0.01, 0.01, sweep=1.0))

# ---------- Meadow Dental (roll-up LBO) ----------
# $120M term loan at 9% cash (SOFR 4% + 5%), 98% proceeds, 1% amortization of original face, 50% sweep above $3M
# minimum cash; taxes 25% of (EBITDA - $3M D&A - interest); capex $3M; working capital $0.5M; add-on bought at the
# start of its year, 60% debt and 40% equity from all holders pro rata; exit 1% costs; 5% management options.
def meadow(price, e1, g, exit_mult, addon_year=1, addon_e=8.0, addon_mult=7.0, face=120.0, roll=20.0):
    proceeds = face * 0.98
    eq0 = price + 6 + 3 - proceeds
    own = (eq0 - roll) / eq0
    flows = [-(eq0 - roll)]
    P, orig, C = face, face, 3.0
    for k in range(5):
        t = k + 1
        if t == addon_year:
            px = addon_e * addon_mult
            P += 0.6 * px; orig += 0.6 * px
            flows[k] -= 0.4 * px * own
        e = e1 * (1 + g) ** k + (addon_e * (1 + g) ** (t - addon_year) if addon_year and t >= addon_year else 0.0)
        interest = 0.09 * P
        tax = 0.25 * max(0.0, e - 3 - interest)
        fcf = e - interest - tax - 3 - 0.5
        amort = 0.01 * orig
        pre = C + fcf - amort
        sw = min(0.5 * max(0.0, min(fcf - amort, pre - 3)), P - amort)
        C = pre - sw
        P = P - amort - sw
        flows.append(0.0)
    eq_exit = exit_mult * e * 0.99 - (P - C)
    flows[-1] += eq_exit * 0.95 * own
    return irr(flows)

print("meadow entry multiple on documented", 276 / 22.5, "acquired share of 2025 growth", 3.4)
print("meadow base (22.5)", meadow(276, 22.5, 0.04, 11.5), "seller (24)", meadow(276, 24, 0.04, 11.5))
print("meadow downside", meadow(276, 22.5, 0.025, 10, addon_year=0))
print("meadow event (add-on Y3 at 8x)", meadow(276, 22.5, 0.04, 11.5, addon_year=3, addon_mult=8), "at $225M", meadow(225, 22.5, 0.04, 11.5, addon_year=3, addon_mult=8))

# ---------- Atlas Packaging (carve-out LBO) ----------
# $200M term loan at 9.25% cash (SOFR 4% + 5.25%), 98% proceeds, 1% amortization, 50% sweep above $5M minimum
# cash; stand-alone costs deducted from segment EBITDA every year; taxes 25% of (EBITDA - $11M D&A - interest);
# working capital $1M; exit 1% costs; 5% management options; no rollover.
def atlas(price, standalone, capex, g=0.05, exit_mult=8.5, face=200.0):
    eq0 = price + 6 + 5 - face * 0.98
    flows = [-eq0]
    P, C = face, 5.0
    for k in range(5):
        e = 40 * (1 + g) ** k - standalone
        interest = 0.0925 * P
        tax = 0.25 * max(0.0, e - 11 - interest)
        fcf = e - interest - tax - capex - 1
        amort = 0.01 * face
        pre = C + fcf - amort
        sw = min(0.5 * max(0.0, min(fcf - amort, pre - 5)), P - amort)
        C = pre - sw
        P = P - amort - sw
        flows.append(0.0)
    flows[-1] += (exit_mult * e * 0.99 - (P - C)) * 0.95
    return irr(flows)

print("atlas stand-alone extra cost", 6 - 2, "EBITDA - capex", 40 - 4 - 10, "value of cost", 4 * 8.5)
print("atlas base (sa 4, capex 10)", atlas(320, 4, 10), "seller (sa 0, capex 5)", atlas(320, 0, 5))
print("atlas downside", atlas(320, 4, 10, g=0.0, exit_mult=7.5))
print("atlas event (sa 5.5)", atlas(320, 5.5, 10), "at $280M", atlas(280, 5.5, 10))

# ---------- Cobalt Health (Series A, cohort churn) ----------
# Closed-form pool shuffle: post shares = post$/p, pool top-up = target*post - existing pool, pre FD = pre$/p.
def cobalt_round(pre, new, target=0.12, base=14.0, pool=1.2):
    p = (pre - target * (pre + new)) / (base - pool)   # pre$/p = base + target*(pre+new)/p - pool
    return p, (pre + new) / p

def cobalt_ops(churn, opex0=1.1, og=0.02, new0=0.03, ng=0.01, mrr0=0.5, gm=0.7, cash=15.0):
    mrr, new, ox, burn12, runway = mrr0, new0, opex0, 0.0, None
    for m in range(1, 121):
        mrr = mrr * (1 - churn) + new
        b = ox - mrr * gm
        cash -= b
        if m <= 12: burn12 += b
        if m == 12: arr_add = (mrr - mrr0) * 12
        if runway is None and cash < 0: runway = m
        new *= 1 + ng; ox *= 1 + og
    return burn12 / arr_add, runway

p, post_sh = cobalt_round(48, 12)
print("cobalt price", p, "ownership", (8 / p) / post_sh, "retention12", 0.965 ** 12, "lifetime", 1 / 0.035)
print("cobalt burn multiple / runway at 3.5%", cobalt_ops(0.035), "at 1.5%", cobalt_ops(0.015), "event 4.5%", cobalt_ops(0.045))
print("cobalt plan (40 pre, 15 round, 0.95 flat)", cobalt_ops(0.035, opex0=0.95, og=0.0, cash=18.0), "ownership", 9 / 55)
# Downside: Series B $30M at $60M pre (price = 60 / post-A shares); we follow on $3M; non-participating prefs all convert at $150M.
post_a = post_sh
pb = 60 / post_a
ours = 8 / p + 3 / pb
total = post_a + 30 / pb
print("cobalt downside moic", ours / total * 150 / 11)
# Base Series B is $30M at $150M pre. At a $150M exit it is worth 30/180 x 150 = $25M as converted, so it keeps its
# $30M preference (including our $3M follow-on); everyone else shares the remaining $120M. At $900M it converts.
ours_a = 8 / p
pb_base = 150 / post_a
b_sh = 30 / pb_base
at150 = 3 + 120 * ours_a / post_a
assert b_sh / (post_a + b_sh) * 150 < 30
at900 = 900 * (ours_a + 3 / pb_base) / (post_a + b_sh)
print("cobalt expected", 0.4 * 0 + 0.4 * at150 + 0.2 * at900, "proceeds at 150", at150)

# ---------- LoomWorks (Series D, preference stack) ----------
# Brute-force waterfall: try every set of converting non-participating classes and keep the one where no class
# wants to switch (a stable election), independent of the engine's iterative solver.
from itertools import combinations

def waterfall(classes, value):
    """classes: dict id -> (shares, pref, participating, rank) ; common has pref None."""
    prefs = [k for k, c in classes.items() if c[1] is not None and not c[2]]
    def pay(conv):
        out, left = {k: 0.0 for k in classes}, value
        holders = [k for k, c in classes.items() if c[1] is not None and k not in conv]
        for r in sorted({classes[k][3] for k in holders}, reverse=True):
            g = [k for k in holders if classes[k][3] == r]
            due = sum(classes[k][1] for k in g)
            paid = min(left, due)
            for k in g: out[k] += paid * classes[k][1] / due
            left -= paid
        sharers = [k for k, c in classes.items() if c[1] is None or k in conv or c[2]]
        tot = sum(classes[k][0] for k in sharers)
        for k in sharers: out[k] += left * classes[k][0] / tot
        return out
    for n_ in range(len(prefs) + 1):
        for conv in combinations(prefs, n_):
            conv = set(conv); base = pay(conv)
            if all((pay(conv ^ {k})[k] <= base[k] + 1e-9) for k in prefs):
                return base
    raise RuntimeError("no stable election")

def loom(pre, inv, mult, part, senior, value):
    price = pre / 64.0
    cl = {"common": (36.0, None, False, 0), "a": (8.0, 8.0, False, 0), "b": (10.0, 30.0, False, 0), "c": (10.0, 100.0, False, 0),
          "d": (inv / price, mult * inv, part, 10 if senior else 0)}
    out = waterfall(cl, value)
    return out["d"], out, price

print("loom proposal @400", loom(576, 60, 1, False, False, 400)[0] / 60, "common/share", loom(576, 60, 1, False, False, 400)[1]["common"] / 36)
print("loom downside pari", loom(576, 60, 1, False, False, 150)[0] / 60, "senior", loom(576, 60, 1, False, True, 150)[0] / 60)
print("loom plan 70/400/1x part senior @400", loom(400, 70, 1, True, True, 400)[0] / 70, "@300", loom(400, 70, 1, True, True, 300)[0] / 70,
      "common/share @400", loom(400, 70, 1, True, True, 400)[1]["common"] / 36)
print("loom 1.5x np 70/480 @300", loom(480, 70, 1.5, False, True, 300)[0] / 70, "@820", loom(480, 70, 1.5, False, True, 820)[0], "@830", loom(480, 70, 1.5, False, True, 830)[0])

# ---------- Pier 8 Logistics (industrial, Year 2 rollover) ----------
# Annual. Building A (200k SF @ $7.00, market $9.50) rolls at the start of Year 2: downtime months vacant, then
# free months, TI $/SF and 4% LC on first-year rent paid in Year 2. B and C stay in place with 3% bumps.
# 2% general vacancy on occupied rent; $0.30M unrecovered opex +3%; $0.09M reserve; exit on Year 6 NOI.
def pier8(price, ltv, down, free=2.0, ti=4.0, g=0.03, exit_cap=0.0575, rate=0.0575):
    loan = ltv * price
    pay = loan * rate / (1 - (1 + rate) ** -30)
    noi, cap, bal, ds_list = [], [], loan, []
    for t in range(1, 7):
        inplace_bc = (0.15 * 8.0 + 0.1 * 8.5) * 1.03 ** (t - 1)
        mk = 0.2 * 9.5 * (1 + g) ** (t - 1)
        if t == 1:
            a, lost, conc = 0.2 * 7.0, 0.0, 0.0
        else:
            a = mk
            lost = mk * min(12, down) / 12 if t == 2 else 0.0
            conc = mk * min(12 - min(12, down), free) / 12 if t == 2 else 0.0
        gpr = inplace_bc + a
        vac = 0.02 * (gpr - lost)
        n_ = gpr - lost - vac - conc - 0.3 * 1.03 ** (t - 1)
        noi.append(n_)
        if t <= 5:
            c = 0.09 + ((ti * 0.2 + 0.04 * mk) if t == 2 else 0.0)
            cap.append(c)
            interest = rate * bal
            ds = interest if t <= 3 else pay
            bal -= ds - interest
            ds_list.append(ds)
    sale = noi[5] / exit_cap * (1 - 0.015) - bal
    eq0 = price * 1.015 + loan * 0.01 - loan
    flows = [-eq0] + [noi[k] - cap[k] - ds_list[k] for k in range(5)]
    flows[-1] += sale
    return irr(flows), min(noi[k] / ds_list[k] for k in range(5))

print("pier8 base (6 mo)", pier8(58, 0.6, 6), "seller (0)", pier8(58, 0.6, 0))
print("pier8 downside", pier8(58, 0.6, 9, g=0.01, exit_cap=0.0675))
print("pier8 event", pier8(58, 0.6, 12, ti=6), "at $54M / 45%", pier8(54, 0.45, 12, ti=6))
print("pier8 lost Y2", 0.2 * 9.785 * 8 / 12, "mtm", 0.2 * 2.5)

# ---------- Union Square Offices (office lease-up, refinancing, LP/GP waterfall) ----------
# Floors 8-11 (20k SF each, market $45 growing g) lease at the start of Years 1-4 with `free` months free that year,
# $80/SF TI and 6% LC on first-year rent. Floors 2-7: 120k SF at $42 with 2.5% bumps. 3% vacancy on occupied rent,
# 0.5% bad debt on (occupied - vacancy - free), $0.2M other income (+g), $2.4M opex (+3%), $0.1M reserve.
# Bridge: LTV x price at 7% interest-only. Refi test at end of Year 3: takeout = min(refi_ltv x NOI4/cap, NOI4/10%).
def union_sq(ltv=0.65, free=10.0, g=0.025, cap=0.075, refi_ltv=0.55, promote=0.2, pref=0.08, price=68.0):
    noi, capx = [], []
    for t in range(1, 7):
        inplace = 0.12 * 42 * 1.025 ** (t - 1)
        mk = 0.02 * 45 * (1 + g) ** (t - 1)
        leased = [f for f in range(1, 5) if f <= t]
        gpr = inplace + mk * len(leased)
        conc = mk * min(12, free) / 12 if t <= 4 else 0.0
        vac = 0.03 * gpr
        bad = 0.005 * (gpr - vac - conc)
        n_ = gpr - vac - conc - bad + 0.2 * (1 + g) ** (t - 1) - 2.4 * 1.03 ** (t - 1)
        noi.append(n_)
        capx.append(0.1 + ((80 * 0.02 + 0.06 * mk) if t <= 4 else 0.0))
    loan = ltv * price
    gap = max(0.0, loan - min(refi_ltv * noi[3] / cap, noi[3] / 0.10))
    sale = noi[5] / cap * 0.98 - loan
    flows = [-(price * 1.015 + loan * 0.01 - loan)] + [noi[k] - capx[k] - 0.07 * loan for k in range(5)]
    flows[-1] += sale
    # Waterfall: pro rata (90/10) until capital + compounded pref is returned, then promote off the top.
    owed, lp = -flows[0], [flows[0] * 0.9]
    for t in range(1, 6):
        owed *= 1 + pref
        d = max(0.0, flows[t]); call = min(0.0, flows[t])
        owed -= call
        tier1 = min(d, max(0.0, owed)); owed -= tier1
        rest = d - tier1
        lp.append(0.9 * (call + tier1 + rest * (1 - promote)))
    return irr(lp), gap, noi[3]

print("union sq base (10 mo)", union_sq(), "halden (4 mo)", union_sq(free=4))
print("union sq downside", union_sq(g=0.0, cap=0.08))
print("union sq event 65/60/55", union_sq(refi_ltv=0.5)[1], union_sq(refi_ltv=0.5, ltv=0.6)[1], union_sq(refi_ltv=0.5, ltv=0.55))
print("union sq event 55% promote 15", union_sq(refi_ltv=0.5, ltv=0.55, promote=0.15)[0], "LP share of $10M", 0.8 * 0.9 * 10)

# ---------- Meridian Portfolio (stale marks, unfunded) ----------
# Buyer pays bid x ref NAV + calls since - dists since at t0. NAV acquired = (ref + calls - dists) x (1 + mark).
# Each fund exits in its year (+delay) at share x NAV x multiple x haircut, less 20% carry on gains over basis.
# Fees 1.5% of remaining NAV (before that year's exits). Unfunded $25M called evenly over 3 years, returned at
# 1.2x (less carry on the gain) at year 3 + 2 + delay.
def meridian(bid, mark=-0.08, delay=0, haircut=1.0):
    funds = [(0.35, 1, 1.15), (0.15, 2, 1.10), (0.25, 3, 1.50), (0.15, 4, 1.60), (0.10, 5, 1.40)]
    nav0 = (120 + 2 - 8) * (1 + mark)
    horizon = max(y + delay for _, y, _ in funds) + 1
    horizon = max(horizon, 3 + 1 + 1)
    flows = [0.0] * (horizon + 1)
    flows[0] = -(bid * 120 + 2 - 8)
    remaining = nav0
    for t in range(1, horizon + 1):
        if t <= 3: flows[t] -= 25 / 3
        fee = 0.015 * remaining
        d = 0.0
        for s, y, m in funds:
            if y + delay == t:
                basis = nav0 * s; gross = basis * m * haircut
                d += gross - 0.2 * max(0.0, gross - basis); remaining -= basis
        if t == min(horizon, 3 + 2 + delay):
            d += 25 * 1.2 - 0.2 * 25 * 0.2
        flows[t] += d - fee
    pos = sum(f for f in flows if f > 0); neg = -sum(f for f in flows if f < 0)
    return irr(flows), pos / neg

print("meridian 82% -8%", meridian(0.82), "June marks", meridian(0.82, mark=0.0))
print("meridian downside MOIC", meridian(0.82, delay=2, haircut=0.85)[1])
print("meridian event 82%", meridian(0.82, mark=-0.12), "76%", meridian(0.76, mark=-0.12))
print("meridian real discount", 1 - 92.4 / (114 * 0.92), "nimbus", 0.25 * 0.3 + 0.15 * 0.4)

# ---------- Summit Continuation Fund (sell vs roll) ----------
# Sell: 8% x price% x $270M today. Roll: 8% of (fees of 1% x NAV each year until exit; exit at year 4 + delay of
# NAV x 1.75 x haircut less carry on the gain over NAV), discounted at 12%.
def summit_cv(price=0.9, haircut=0.8, delay=0, carry=0.15, fee=0.01, disc=0.12):
    T = 4 + delay
    gross = 270 * 1.75 * haircut
    pv = 0.0
    for t in range(1, T + 2):
        f = -fee * 270 if t <= T else 0.0
        if t == T: f += gross - carry * max(0.0, gross - 270)
        pv += 0.08 * f / (1 + disc) ** t
    return pv - 0.08 * price * 270, pv

print("summit cv 90% 1.40x", summit_cv(), "GP 1.75x", summit_cv(haircut=1.0)[0], "better terms", summit_cv(carry=0.1, fee=0.0075)[0])
print("summit cv downside roll PV", summit_cv(haircut=0.7, delay=2)[1], "event 80%", summit_cv(price=0.8)[0])
print("summit cv flip price", summit_cv()[1] / 21.6, "GP carry", 0.2 * (243 - 150), "implied", 1.75 ** 0.25 - 1)

# ---------- Signal Fleet (short, borrow on notional for each scenario's months) ----------
def sf(w=0.05, b=0.08, px=(33, 54, 78), p=(0.4, 0.35, 0.25), months=(9, 12, 6), entry=60.0, nav=500.0):
    N = w * nav
    pnl = [-N * (x / entry - 1) - b * N * m / 12 for x, m in zip(px, months)]
    exp = sum(pi * v for pi, v in zip(p, pnl))
    worst = min(pnl)
    return exp / nav, -min(0, worst) / nav, 0.01 / (-worst / N)

print("signal fleet 5% 8%", sf(), "5% 0.5%", sf(b=0.005))
print("signal fleet 3%", sf(w=0.03), "2.75%", sf(w=0.0275), "downside", sf(px=(33, 54, 84), p=(0.25, 0.35, 0.4)))
print("signal fleet DSO", 205 / 180 * 91, "carry", 25 * 0.08, "event pnl", -25 * (72 / 60 - 1), "min weight", 0.002 / 0.078)

# ---------- Redwood Merger (cash merger arb, long target, net carry = dividends − financing per scenario months) ----------
def rw(w=0.05, brk=33.5, p=(0.85, 0.07, 0.08), entry=46.5, months=(4, 12, 6), nav=500.0):
    N = w * nav
    pnl = [N * (x / entry - 1) + (0.02 - 0.05) * N * m / 12 for x, m in zip((50, 50, brk), months)]
    exp = sum(pi * v for pi, v in zip(p, pnl))
    return exp / nav, -min(0, min(pnl)) / nav, 0.01 / (-min(pnl) / N), (entry - brk) / (50 - brk)

print("redwood 5% $33.50", rw(), "$38", rw(brk=38))
print("redwood downside", rw(p=(0.7, 0.15, 0.15))[0], "3%", rw(w=0.03)[:2], "min weight", 0.001 / (rw()[0] / 0.05 * 500 / 500 / 1) * 0.05 / 0.05 if False else 0.001 / (rw()[0] / 0.05))
print("redwood annualized", 3.5 / 46.5 * 3, "event pnl", 25 * (44 / 46.5 - 1), "implied at 44", (44 - 33.5) / 16.5)

# ---------- Beacon Analytics (growth: ARR bridge, costs on plan, primary vs secondary) ----------
def irr_np(flows):
    lo, hi = -0.99, 5.0
    f = lambda r: sum(c / (1 + r) ** t for t, c in enumerate(flows))
    for _ in range(300):
        mid = (lo + hi) / 2
        if f(mid) > 0: lo = mid
        else: hi = mid
    return mid

def beacon(pre=400, prim=20, sec=40, exp=0.12, churn=0.08, contr=0.04, shrink=0, mult=7, years=5):
    arr = plan = 40.0; new = 10.0; cash = 12 + prim; low = cash; fcf1 = None
    for t in range(1, years + 1):
        end = arr * (1 - churn - contr + exp) - (shrink if t == 1 else 0) + new
        pend = plan * (1 - churn - contr + exp) + new
        m = -0.25 + 0.10 * (t - 1)
        fcf = (arr + end) / 2 - (plan + pend) / 2 * (1 - m)
        if t == 1: fcf1, net1 = fcf, end - arr
        cash += fcf; low = min(low, cash); arr, plan = end, pend; new *= 1.1
    px = pre / 100; ps = prim / px; ss = sec / (px * 0.85); post = 100 + ps
    eq = arr * mult + cash
    proceeds = max(prim, ps / post * eq) + ss / post * eq
    flows = [-(prim + sec)] + [0] * (years - 1) + [proceeds]
    return dict(low=low, own=(ps + ss) / post, moic=proceeds / (prim + sec), irr=irr_np(flows), burn=-fcf1 / net1)

print("beacon base", beacon(), "\nbeacon mgmt irr", beacon(exp=0.22)["irr"], "downside moic", beacon(churn=0.12, mult=5)["moic"])
print("beacon event", beacon(shrink=4), "\nbeacon 300 30/30 event", beacon(pre=300, prim=30, sec=30, shrink=4))

# ---------- Sunfield Solar (sculpted project debt; signed loan scales the sculpted service) ----------
def sunfield(loan=164.0, cf=0.225, delay=0, merchant=32.0, tenor=18, target=1.3, rate=0.065):
    ppa = 18 - delay / 12
    cfads = []
    for t in range(1, 31):
        gen = 200 * 8.76 * cf * (1 - 0.005) ** (t - 1)
        share = max(0, min(1, ppa - (t - 1)))
        price = share * 65 + (1 - share) * merchant
        cfads.append(gen * price / 1000 - 5 * 1.025 ** (t - 1))
    pv = sum(cfads[t - 1] / target / (1 + rate) ** t for t in range(1, tenor + 1))
    cost = 205 * (1 + 0.002 * delay)
    capacity = min(pv, 0.8 * cost)
    debt = min(loan, 0.8 * cost) if loan else capacity
    scale = debt / pv
    min_dscr = min(cfads[t - 1] / (cfads[t - 1] / target * scale) for t in range(1, tenor + 1))
    return dict(capacity=capacity, debt=debt, min_dscr=min_dscr, ppa=ppa)

print("sunfield p90", sunfield(), "\nsunfield p50", sunfield(cf=0.245), "\nsunfield downside", sunfield(cf=0.205, merchant=25)["min_dscr"])
print("sunfield event 164", sunfield(delay=24), "\nsunfield event 150.875", sunfield(loan=150.875, delay=24)["min_dscr"], "max loan after delay", 1.3 * sunfield(delay=24)["capacity"] / 1.2)

# ---------- Baybridge Distribution (borrowing base: aging, cross-aging, affiliate, concentration on named customers) ----------
bb_ar = [("Coastal", 12, 3.5, 1, 0.5, False), ("Metro", 5, 1.5, 0.5, 0, False), ("Pinecrest", 3, 1, 0.5, 0.3, False), ("Harbor", 1, 0.5, 0.5, 2.5, False), ("Logistics", 2, 0.5, 0, 0, True), ("Other", 6, 2, 1, 0.7, "pool")]
def bb(cap=0.25, adv=0.85, inva=0.5, invcap=8, res=1.5, commit=40, drawn=26, excl=0, hair=0.2, inv=24):
    el = []
    for n, c, a, b, d, aff in bb_ar:
        tot = c + a + b + d
        x = 0 if aff is True or d / tot > 0.5 else tot - d
        el.append([n, x, aff == "pool"])
    if excl:
        top = max([q for q in el if not q[2]], key=lambda e: e[1]); top[1] -= min(excl, top[1])
    g = sum(e[1] for e in el)
    conc = sum(max(0, e[1] - cap * g) for e in el if not e[2])
    e = g - conc
    invav = min(inva * inv * (1 - hair), invcap if invcap > 0 else 1e9)
    base = adv * e + invav - res
    av = min(base, commit)
    return dict(gross=g, conc=conc, elig=e, invav=invav, base=base, avail=av, rem=av - drawn)
P = dict(cap=0.25, adv=0.9, inva=0.6, invcap=0, res=0.5, drawn=37)
print("baybridge standard", bb(), "\nbaybridge borrower", bb(**P)["rem"], "no cap", bb(**{**P, "cap": 1})["rem"], "downside", bb(**P, hair=0.4)["rem"])
print("baybridge event borrower", bb(**P, excl=9)["rem"], "standard $26M", bb(excl=9)["rem"])

# ---------- Ironwood Freight (absolute priority waterfall, priming new money) ----------
def iw(ev=330.0, liq=210.0, admin=20.0, nm=0.0, nm_val=0.5, target="tl1", price=0.72, years=1):
    classes = ([("dip", nm)] if nm else []) + [("abl", 40.0), ("tl1", 300.0), ("notes2", 150.0), ("unsec", 200.0)]
    def run(v):
        left, out = max(0.0, v - admin), {}
        for k, c in classes:
            p = min(left, c); out[k] = p / c; left -= p
        return out
    r, l = run(ev + nm * nm_val), run(liq)
    return dict(rec=r[target], liq=l[target], moic=r[target] / price, irr=(r[target] / price) ** (1 / years) - 1, liq_moic=l[target] / price)

print("ironwood tl1 $330M", iw(), "\nironwood notes2 $480M", iw(ev=480, target="notes2", price=0.18))
print("ironwood downside tl1 moic", iw(ev=270)["moic"], "\nironwood after priming", iw(nm=40, nm_val=0.5), "\nnotes2 after priming", iw(nm=40, target="notes2", price=0.18)["rec"], "max price for 15%", iw(nm=40)["rec"] / 1.15)

# ---------- Lakeside Auto (sequential ABS: excess spread covers losses, OC trigger after principal collections, bottom-up writedown) ----------
def abs_deal(cdr=0.08, sev=0.55, s_pct=0.78, m_pct=0.14, trig=1.12, mc=0.085, pool=400.0, years=5, wac=0.14, serv=0.02, cpr=0.12, sc=0.055, lag=1):
    B, S, M = pool, s_pct * pool, m_pct * pool
    dflt, cum, m_short = [], 0.0, 0.0
    for t in range(1, years + 1):
        d = cdr * B; dflt.append(d)
        pre = cpr * (B - d); sch = (B - d - pre) / (years - t + 1)
        rec = (1 - sev) * dflt[t - 1 - lag] if t - 1 - lag >= 0 else 0.0
        loss = sev * d; cum += loss
        avail = max(0.0, wac * (B - d) - serv * B)
        s_pay = min(avail, sc * S); avail -= s_pay
        endB = B - d - pre - sch
        s_after = S - min(S, pre + sch + rec)
        tripped = s_after > 1e-9 and endB / s_after < trig - 1e-12
        m_pay = 0.0 if tripped else min(avail, mc * M); avail -= m_pay; m_short += mc * M - m_pay
        prin = pre + sch + rec; cover = min(avail, loss); prin += cover; avail -= cover
        if tripped: prin += avail; avail = 0.0
        x = min(S, prin); S -= x; prin -= x
        x = min(M, prin); M -= x; prin -= x
        B = endB
    pending = sum((1 - sev) * d for d in dflt[max(0, years - lag):])
    short = max(0.0, S + M - (B + pending))
    m_loss = min(M, short)
    return dict(cnl=cum / pool, mezz_loss=m_loss, mezz_short=m_short, senior_loss=short - m_loss)

print("lakeside base", abs_deal(), "\nlakeside banker cnl", abs_deal(cdr=0.04)["cnl"], "downside cnl", abs_deal(cdr=0.12, sev=0.6)["cnl"])
print("lakeside spike", abs_deal(cdr=0.14, sev=0.6), "\nlakeside spike 12%", abs_deal(cdr=0.14, sev=0.6, m_pct=0.12)["mezz_loss"], "12.5%", abs_deal(cdr=0.14, sev=0.6, m_pct=0.125)["mezz_loss"])

# ---------- Cedar Fund V (LP commitment: fees from commitment, front-loaded calls, vintage exits at gross, carry on gains) ----------
def cedar_v(c=75.0, g=1.8, fee=0.02, accel=1.0, drought=0, iy=4, life=9, hold=5, carry=0.2, liq=18.0):
    investable = c - fee * c * iy - fee / 2 * c * (life - iy)
    w = [accel ** (iy - 1 - k) for k in range(iy)]
    inv = [investable * x / sum(w) for x in w]
    years = life + drought
    calls = [(inv[t] if t < iy else 0) + (fee * c if t < iy else fee / 2 * c if t < life else 0) for t in range(years)]
    dists = [0.0] * years
    for k, x in enumerate(inv):
        y = k + hold + drought  # vintage k (year k+1) exits in year k+1+hold+drought
        if y < years: dists[y] += x * g - carry * x * (g - 1)
    net = [d - cl for d, cl in zip(dists, calls)]
    cum, trough = 0.0, 0.0
    for x in net: cum += x; trough = min(trough, cum)
    return dict(tvpi=sum(dists) / sum(calls), irr=irr(net), max_call=max(calls), gap=max(0.0, max(-x for x in net) - liq), trough=trough)

print("cedar V base", cedar_v(), "\ncedar V pitch tvpi", cedar_v(g=2.6)["tvpi"], "downside max call", cedar_v(accel=1.6, drought=2)["max_call"])
print("cedar V event $75M", cedar_v(accel=1.6, drought=2), "\n$44M gap", cedar_v(c=44, accel=1.6, drought=2)["gap"], "$50M@1.75%", cedar_v(c=50, fee=0.0175, accel=1.6, drought=2)["gap"], "gross all deals", 828 / 460)

# ---------- Patchbay runway extension (venture term loan: IO then straight-line amortization; default at covenant breach before the round) ----------
def pb_debt(loan=2.0, bridge=0.0, io=6, raise_m=8, g=-0.01, cash0=1.6, burn=0.24, rate=0.12, amort=24, cov=0.5, rec=0.6, months=24):
    cash, debt, pay, breach, flows = cash0 + bridge + loan, loan, 0.0, None, [-loan]
    before = None
    for m in range(1, months + 1):
        if m == io + 1: pay = debt / amort
        intr = rate / 12 * debt; prin = min(debt, pay) if m > io else 0.0
        cash += -burn * (1 + g) ** (m - 1) - intr - prin + (10.0 if m == raise_m else 0.0)
        debt -= prin
        if m == raise_m - 1: before = cash
        if breach is None and cash < cov: breach = m; breach_debt = debt
        flows.append(intr + prin)
    if breach is not None and breach < raise_m:
        flows = flows[:breach] + [rec * breach_debt]
    else:
        flows[-1] += debt
    return dict(cash_before=before, breach=breach, moic=sum(flows[1:]) / loan, use1=burn + rate / 12 * loan, dil=(0.1 * loan / 1.15625) / (12.973 + 0.1 * loan / 1.15625), irr_m=irr(flows))

print("patchbay debt proposal", pb_debt(), "\nslip", pb_debt(raise_m=14), "\nbridge 1.0 / 1.5 / IO 12, slip", pb_debt(loan=1.5, bridge=1, io=12, raise_m=14), "\nno bridge 1.5 IO12 slip", pb_debt(loan=1.5, io=12, raise_m=14)["cash_before"], "annualized", (1.01) ** 12 - 1)

# ---------- Pier 8 bridge (min of LTV / debt yield / DSCR; perm takeout on stabilized NOI; paydown = funded − takeout) ----------
def p8b(funded=43.0, noi=3.08, value=57.0, stab_noi=3.58, cap=0.0575):
    asis = min(0.70 * value, noi / 0.08, noi / (1.10 * 0.0725))
    sv = stab_noi / cap
    take = min(0.60 * sv, stab_noi / 0.08, stab_noi / (1.25 * 0.065))
    return dict(asis=asis, take=take, paydown=max(0.0, funded - take), ltv=funded / value)

m = [-(43 * 0.99)] + [0.0725 / 12 * 43] * 23 + [0.0725 / 12 * 43 + 43]
print("pier8 bridge request", p8b(), "\nsponsor marks takeout", p8b(stab_noi=3.905)["take"], "\nafter event: request", p8b(stab_noi=3.48)["paydown"], "$38.5M", p8b(38.5, stab_noi=3.48)["paydown"], "$36.25M", p8b(36.25, stab_noi=3.48), "\nlender IRR", (1 + irr(m)) ** 12 - 1)
