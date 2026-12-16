"""Normalizes the research JSON into examples/demos/close-races-2026/data/snapshot.json."""
import json
import sys

senate_in, house_in, out = sys.argv[1:4]
S = json.load(open(senate_in))
H = json.load(open(house_in)) if house_in != '-' else {}


def num(v):
    return None if v is None else float(v)


def shares(o):
    out = {'D': num(o.get('D')), 'R': num(o.get('R'))}
    if o.get('I') is not None:
        out['I'] = num(o['I'])
    if out['D'] is None:
        out['D'] = 0.0
    return out


def rate(r, *keys):
    for k in keys:
        v = r.get(k)
        if v:
            return v['rating'] if isinstance(v, dict) else v
    return None


def senate_race(r):
    cands = r['candidates']
    ind = next((o['name'] for o in cands.get('others') or [] if o.get('party') == 'I'), None)
    avg = r.get('currentAverage')
    if avg and avg.get('R') is not None:
        a = shares(avg)
        a.update(source='Silver Bulletin', date=avg.get('updated'))
    else:
        a = None
    trend = [dict(month=p['month'], **shares(p)) for p in r['trend']['points'] if p.get('R') is not None]
    polls = [
        dict(pollster=p['pollster'], end=p['endDate'], n=p.get('sampleSize'), pop=p.get('population'),
             moe=p.get('moe'), **shares(p))
        for p in r['polls'] if p.get('R') is not None
    ]
    money = None
    m = r.get('money')
    if m and m.get('candidates'):
        def find(tag, name):
            for c in m['candidates']:
                if name and name.split()[-1] in c['candidate']:
                    return c
            for c in m['candidates']:
                if f'({tag})' in c['candidate']:
                    return c
            return None
        d = find('I' if ind else 'D', ind or cands.get('D'))
        g = find('R', cands.get('R'))
        if d and g:
            money = dict(date=m.get('asOf'),
                         dem=dict(raised=d.get('totalRaised'), cash=d.get('cashOnHand')),
                         rep=dict(raised=g.get('totalRaised'), cash=g.get('cashOnHand')))
    prev = r.get('previousResult')
    pres = r.get('pres2024')
    fc = None
    pm = (r.get('forecast') or {}).get('polymarket')
    if pm and pm.get('prices'):
        pr = pm['prices']
        dn = ind or cands.get('D')
        dp = next((v for k, v in pr.items() if dn and dn.split()[-1] in k), pr.get('Independent') if ind else None)
        rp = next((v for k, v in pr.items() if cands.get('R') and cands['R'].split()[-1] in k and (not dn or dn.split()[-1] not in k)), None)
        if dp is not None and rp is not None and dp + rp > 0:
            fc = dict(source='Polymarket, Oct 28', pD=round(100 * dp / (dp + rp), 1))
    rt = r['ratings']
    return dict(
        code=r['postal'], name=r['state'], office='Senate', special=bool(r.get('special')),
        holder=r['incumbent']['party'], open=bool(r.get('openSeat')),
        dem=cands.get('D'), rep=cands.get('R'), ind=ind,
        ratings=dict(cook=rate(rt, 'cook'), sabato=rate(rt, 'sabato'), inside=rate(rt, 'insideElections')),
        avg=a, trend=trend, polls=polls, money=money,
        prev=dict(year=prev['year'], D=num(prev.get('D')) or 0.0, R=num(prev['R'])) if prev and prev.get('R') is not None else None,
        pres2024=round(pres['marginRminusD'], 2) if pres and pres.get('marginRminusD') is not None else None,
        forecast=fc,
    )


snap = dict(
    retrieved=S['retrieved'],
    senate=[senate_race(r) for r in S['senate']],
    governors=[],
    houseRatings=dict(source='Cook Political Report', date='', counts={}),
    houseDistricts=[],
    house2024Closest=[],
    genericBallot=dict(source='Silver Bulletin', points=S['genericBallot']['points']),
)
if H:
    sys.path.insert(0, __import__("os").path.dirname(__file__)); import convert_house
    convert_house.apply(snap, H, senate_race)
json.dump(snap, open(out, 'w'), indent=1)
print(len(snap['senate']), 'senate races;', len(snap['governors']), 'governors;', len(snap['houseDistricts']), 'districts')
