#!/usr/bin/env python3
"""Measure how loud each preview clip is, so the page can play them all at one level.

Writes "lufs" (integrated loudness of the clip, EBU R 128) into every entry of src/catalog.json
that has a preview. Run it again whenever a song is added or a preview address changes:

    python3 tools/loudness.py          # only entries without a measurement
    python3 tools/loudness.py --all    # measure everything again

Needs ffmpeg on the PATH.
"""
import json, pathlib, re, subprocess, sys, tempfile, urllib.request

CATALOG = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'catalog.json'


def measure(url, folder):
    clip = pathlib.Path(folder) / 'clip.m4a'
    request = urllib.request.Request(url, headers={'User-Agent': 'curl/8'})
    with urllib.request.urlopen(request, timeout=60) as response:
        clip.write_bytes(response.read())
    report = subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-i', str(clip), '-af', 'ebur128', '-f', 'null', '-'],
        capture_output=True, text=True).stderr
    summary = report[report.rindex('Summary:'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', summary).group(1))


def main():
    again = '--all' in sys.argv
    text = CATALOG.read_text()
    catalog = json.loads(text)
    measured = {}
    with tempfile.TemporaryDirectory() as folder:
        for key, entry in catalog.items():
            url = entry.get('preview')
            if not url or ('lufs' in entry and not again):
                continue
            if url not in measured:
                measured[url] = measure(url, folder)
            entry['lufs'] = measured[url]
            print(f"{measured[url]:6.1f} LUFS  {key:4s} {entry['title']}")
    CATALOG.write_text(json.dumps(catalog, ensure_ascii='\\u' in text, indent=1) + ('\n' if text.endswith('\n') else ''))


if __name__ == '__main__':
    main()
