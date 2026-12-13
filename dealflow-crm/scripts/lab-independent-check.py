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
