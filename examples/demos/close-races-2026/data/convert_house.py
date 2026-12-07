"""House and governor half of convert.py."""

RATING_KEYS = {'solidD': 'Solid D', 'likelyD': 'Likely D', 'leanD': 'Lean D', 'tossUp': 'Toss-up',
               'leanR': 'Lean R', 'likelyR': 'Likely R', 'solidR': 'Solid R'}


def strip(r):
    return r.replace(' (flip)', '') if r else r


def f(v):
    return None if v is None else float(v)


def gov(g):
    a = g.get('currentAverage')
    avg = dict(D=f(a['dPct']), R=f(a['rPct']), source=a['source'], date=a['asOf']) if a else None
    if avg is None:
        # Alaska: no aggregator average. Leave null rather than substitute a poll mean.
        pass
    p = g.get('previousGovernor')
    rt = g['ratings']
    return dict(
        code=g['postal'], name=g['state'], office='Governor', special=False,
        holder=g['incumbentParty'], open=bool(g.get('openSeat')),
        dem=g.get('dNominee'), rep=g.get('rNominee'), ind=None,
        ratings=dict(cook=strip(rt.get('cook')), sabato=strip(rt.get('sabato')), inside=strip(rt.get('insideElections'))),
        avg=avg,
        trend=[dict(month=t['month'], D=f(t['dMean']), R=f(t['rMean'])) for t in g['trend'] if t.get('rMean') is not None],
        polls=[dict(pollster=x['pollster'], end=x['endDate'], n=x.get('sampleSize'), pop=x.get('population'),
                    moe=x.get('moe'), D=f(x['dPct']), R=f(x['rPct'])) for x in g['polls'] if x.get('rPct') is not None],
        money=None,
        prev=dict(year=p['year'], D=f(p['dPct']), R=f(p['rPct'])) if p and p.get('rPct') is not None else None,
        pres2024=round(g['pres2024']['marginRminusD'], 2) if g.get('pres2024') else None,
        forecast=None,
    )


def apply(snap, H, _senate_race):
    snap['governors'] = [gov(g) for g in H['governors']]
    hr = H['houseRatings']
    snap['houseRatings'] = dict(source='Cook Political Report', date=hr['date'],
                                counts={RATING_KEYS[k]: v for k, v in hr['counts'].items()})
    snap['houseDistricts'] = [
        dict(code=d['district'], state=d['state'],
             holder=d.get('heldBy') if d.get('heldBy') in ('D', 'R') else None,
             incumbent=d.get('incumbent') if d.get('incumbentRunning') else None,
             dem=d.get('dNominee'), rep=d.get('rNominee'), cook=strip(d['cookRating']),
             house2024=f(d.get('house2024MarginRminusD')), pres2024=f(d.get('pres2024MarginRminusD')))
        for d in H['houseDistricts']
    ]
    snap['house2024Closest'] = [
        dict(code=c['district'], party=c['winnerParty'], votes=c['marginVotes'], points=c['marginPoints'])
        for c in H['house2024Closest']
    ]
