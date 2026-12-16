"""Rebuild the bundled official-source snapshot (Python standard library only).
Run from any directory: python3 examples/demos/election-2026/data/refresh.py
Network access is required only for this maintainer command, never for the demo.
"""
import datetime
import hashlib
import io
import json
from pathlib import Path
import re
from html.parser import HTMLParser
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).parent
NS = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
SOURCES = {
    'census': 'https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment-2020-tableC2.xlsx',
    'president': 'https://www.fec.gov/documents/5645/2024presgeresults.xlsx',
    'senate': 'https://www.senate.gov/senators/index.htm',
    'house': 'https://history.house.gov/Institution/Party-Divisions/Party-Divisions/',
}

class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell = [], [], None
    def handle_starttag(self, tag, attrs):
        if tag == 'tr': self.row = []
        if tag in ('td', 'th'): self.cell = ''
    def handle_data(self, text):
        if self.cell is not None: self.cell += text
    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.cell is not None:
            self.row.append(' '.join(self.cell.split()))
            self.cell = None
        if tag == 'tr': self.rows.append(self.row)

def sheet(raw):
    archive = zipfile.ZipFile(io.BytesIO(raw))
    strings = [''.join(t.itertext()) for t in ET.fromstring(archive.read('xl/sharedStrings.xml')).findall('s:si', NS)]
    rows = []
    for row in ET.fromstring(archive.read('xl/worksheets/sheet1.xml')).findall('.//s:row', NS):
        values = {}
        for cell in row:
            value = cell.findtext('s:v', None, NS)
            if value is not None:
                values[re.sub(r'\d', '', cell.attrib['r'])] = strings[int(value)] if cell.attrib.get('t') == 's' else value
        rows.append(values)
    return rows

# Postal codes in the Census table's alphabetical order; regions follow Census definitions.
CODES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split()
REGIONS = {
    'Northeast': 'CT ME MA NH RI VT NJ NY PA',
    'Midwest': 'IN IL MI OH WI IA KS MN MO NE ND SD',
    'South': 'DE FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX',
    'West': 'AZ CO ID MT NV NM UT WY AK CA HI OR WA',
}
DECADES = list(range(1940, 2030, 10))
# Population / House-seat columns, read directly from Census Table C2.
COLS = [('AL', 'AM'), ('AG', 'AH'), ('AC', 'AD'), ('X', 'Y'), ('T', 'U'), ('O', 'P'), ('K', 'L'), ('F', 'G'), ('B', 'C')]

def main():
    raw = {key: urlopen(Request(url, headers={'User-Agent': 'Holochart demo source refresh'}), timeout=60).read() for key, url in SOURCES.items()}
    census = sheet(raw['census'])[5:55]
    votes = {r.get('A'): r for r in sheet(raw['president']) if r.get('A') in CODES}
    senate = Tables(); senate.feed(raw['senate'].decode())
    house = Tables(); house.feed(raw['house'].decode())
    states = []
    for code, row in zip(CODES, census):
        name = row['A']
        senators = [r for r in senate.rows if len(r) == 6 and r[1] == name]
        assert len(senators) == 2, name
        classes = sorted(int(r[3][0]) for r in senators)
        contest = next((r for r in senators if r[3].startswith('2')), None)
        if code in ('FL', 'OH'): contest = next(r for r in senators if r[3].startswith('3'))
        v = votes[code]
        history = [{'year': year, 'population': int(row[p]) if row.get(p, '').isdigit() else None, 'seats': int(row[s]) if row.get(s, '').isdigit() else None} for year, (p, s) in zip(DECADES, COLS)]
        states.append({'code': code, 'name': name, 'region': next(k for k, v in REGIONS.items() if code in v.split()), 'population': int(row['B']), 'seats': int(row['C']), 'change': int(row['D']), 'classes': classes, 'senateParty': None if contest is None else ('D' if contest[2] == 'Democratic' else 'R'), 'special': code in ('FL', 'OH'), 'votes2024': {'D': int(v['M']), 'R': int(v['Y']), 'total': int(v['AE'])}, 'history': history})
    history = []
    for r in house.rows:
        match = re.match(r'(\d+)(?:st|nd|rd|th) \((\d{4})', r[0] if r else '')
        if not match or int(match[1]) < 105: continue
        d, rep = int(r[2]), int(r[3])
        other = sum(map(int, re.findall(r'\((\d+)\)', r[4])))
        history.append({'year': int(match[2]) - 1, 'D': d, 'R': rep, 'other': other, 'unresolved': 435 - d - rep - other})
    assert len(states) == 50 and sum(s['seats'] for s in states) == 435
    assert sum(s['senateParty'] is not None for s in states) == 35
    assert sum(s['senateParty'] == 'D' for s in states) == 13
    assert sum(s['change'] for s in states) == 0
    snapshot = {'retrieved': datetime.date.today().isoformat(), 'sources': {k: {'url': url, 'sha256': hashlib.sha256(raw[k]).hexdigest()} for k, url in SOURCES.items()}, 'states': states, 'houseHistory': history}
    formatted = re.sub(r'\[\n\s+([123]),\n\s+([123])\n\s+\]', r'[\1, \2]', json.dumps(snapshot, indent=2))
    (ROOT / 'snapshot.json').write_text(formatted + '\n')
    print('Saved 50 states, 35 Senate contests and', len(history), 'House elections.')

if __name__ == '__main__': main()
