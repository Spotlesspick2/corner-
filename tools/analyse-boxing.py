"""Local, aggregate-only analysis. See docs/graphics-motion-research.md for inputs."""
import csv
import math
import statistics as stats
import sys
import zipfile
from collections import defaultdict


def span(force, peak, baseline, fraction):
    """Contiguous width around the largest panel peak in 10 ms sample bins."""
    threshold = baseline + fraction * (force[peak] - baseline)
    left = right = peak
    while left and force[left - 1] >= threshold:
        left -= 1
    while right + 1 < len(force) and force[right + 1] >= threshold:
        right += 1
    if left == 0 or right == len(force) - 1:
        raise ValueError('incomplete pulse')
    return (right - left + 1) * 10


def analyse_trial(data):
    rows = [list(map(float, line.split(b',')[3:])) for line in data.splitlines()[2:] if line.strip()]
    force = [row[3] for row in rows]
    peak = force.index(max(force))
    base = stats.median(force[:20])
    if peak < 20 or peak + 15 >= len(rows) or force[peak] <= base:
        raise ValueError('insufficient baseline or missing peak')
    angular = [math.hypot(*row[:3]) for row in rows]
    gyro_peak = max(range(peak - 15, peak + 16), key=angular.__getitem__)
    # Three-bin averages around contact, normalized to each trial's
    # local angular peak. Keep the same exclusions as the force study.
    if not angular[gyro_peak]:
        raise ValueError('missing angular signal')
    windows = [stats.mean(angular[k - 1:k + 2]) / angular[gyro_peak]
               for k in range(peak - 12, peak + 13, 3)]
    widths = [span(force, peak, base, p) for p in (0.1, 0.2, 0.5)]
    return widths + [(gyro_peak - peak) * 10] + windows


def summary(values):
    return [round(x, 3) for x in stats.quantiles(values, n=4, method='inclusive')]


def panels(path):
    groups = defaultdict(lambda: defaultdict(list))
    rejected = 0
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            if '/data raw/' not in name or not name.endswith('.csv'):
                continue
            person, punch = name.split('/')[-3:-1]
            try:
                values = analyse_trial(archive.read(name))
            except (ValueError, IndexError):
                rejected += 1
                continue
            groups[punch][person].append(values)
    print('Excluded trials', rejected)
    for punch, people in sorted(groups.items()):
        medians = [[stats.median(col) for col in zip(*trials)] for trials in people.values()]
        columns = list(zip(*medians))
        print(punch, len(people), sum(map(len, people.values())), [summary(col) for col in columns[:4]])
        print('Angular speed (% of local peak), -120 to +120 ms by 30 ms',
              [round(100 * stats.median(col), 1) for col in columns[4:]])


def bouts(path):
    with open(path, encoding='utf-8-sig') as source:
        rows = list(csv.DictReader(source))
    for key in ('pendulum_freq_hz', 'torso_evasion_iqr', 'median_torso_angle'):
        print(key, len(rows), summary([float(r[key]) for r in rows]))


if __name__ == '__main__':
    panels(sys.argv[1])
    bouts(sys.argv[2])
