"""Monte Carlo check of the room study's tests, using the repo's own stats code.

Design matches study 77bb5483915f: six sealed key-answer forecasts, everyone
answers every question, about 30 people. Answers within a person are
correlated through a shared latent factor (rho is the latent Gaussian
correlation), which is the realistic case for six AI-attitude items.

For each scenario it reports how often each test calls the AI wrong:
  chi2_joint      Pearson chi-square across questions, df = 6 (sealed primary in plan_w1)
  bh_any          any question flagged by exact binomial + BH q = .10 (the 'wrong' verdict)
  holm_any        any question flagged by exact binomial + Holm, alpha = .05
  bet_mean_20     average of per-question bets ever reaches $20 (checked after every answer)
  bet_any_20      any single question's bet ever reaches $20 (what the room slide says now)
  bet_any_120     any single question's bet ever reaches $120 (= 6 x 20, e-Bonferroni)

Under the null rows (truth = forecast) every number should be at most 5%.
Run:  .venv/bin/python scripts/room_validation.py [reps]
"""
import math
import random
import sys
from pathlib import Path
from statistics import NormalDist

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from residual import stats  # noqa: E402

FORECAST = [0.43, 0.39, 0.47, 0.48, 0.63, 0.98]   # sealed baseline, M01..M06
ND = NormalDist()


def draw(truth, rho, n, rnd):
    cut = [ND.inv_cdf(p) for p in truth]
    a, b = math.sqrt(rho), math.sqrt(1 - rho)
    rows = []
    for _ in range(n):
        f = rnd.gauss(0, 1)
        rows.append([1 if a * f + b * rnd.gauss(0, 1) < c else 0 for c in cut])
    return rows


def holm_any(pvals, alpha=0.05):
    """Holm rejects at least one hypothesis exactly when the smallest p-value passes alpha / m."""
    return min(pvals) <= alpha / len(pvals)


def one(truth, rho, n, rnd):
    rows = draw(truth, rho, n, rnd)
    k = len(FORECAST)
    hits = [0] * k
    mean20 = any20 = any120 = False
    for t, row in enumerate(rows, 1):
        for j in range(k):
            hits[j] += row[j]
        w = [stats.betting_wealth(hits[j], t, FORECAST[j]) for j in range(k)]
        mean20 = mean20 or sum(w) / k >= 20
        any20 = any20 or max(w) >= 20
        any120 = any120 or max(w) >= 120
    chi = 0.0
    pvals = {}
    for j in range(k):
        a = min(max(FORECAST[j], 0.01), 0.99)
        chi += n * (hits[j] / n - a) ** 2 / (a * (1 - a))
        pvals[j] = stats.binom_p_two_sided(hits[j], n, FORECAST[j])
    return {
        'chi2_joint': stats.chi2_sf(chi, k) < 0.05,
        'bh_any': bool(stats.benjamini_hochberg(pvals, 0.10)),
        'holm_any': holm_any(list(pvals.values())),
        'bet_mean_20': mean20,
        'bet_any_20': any20,
        'bet_any_120': any120,
    }


SCENARIOS = [
    ('null, independent answers', FORECAST, 0.0),
    ('null, rho .3', FORECAST, 0.3),
    ('null, rho .6', FORECAST, 0.6),
    ('null, rho .9', FORECAST, 0.9),
    ('M02 is really 65%, rho .3', [0.43, 0.65, 0.47, 0.48, 0.63, 0.98], 0.3),
    ('M02 is really 80%, rho .3', [0.43, 0.80, 0.47, 0.48, 0.63, 0.98], 0.3),
    ('M01-M04 all +15 pts, rho .3', [0.58, 0.54, 0.62, 0.63, 0.63, 0.98], 0.3),
    ('M01-M04 all +25 pts, rho .3', [0.68, 0.64, 0.72, 0.73, 0.63, 0.98], 0.3),
]
TESTS = ['chi2_joint', 'bh_any', 'holm_any', 'bet_mean_20', 'bet_any_20', 'bet_any_120']


def main(reps=4000, n=30, seed=20261203):
    rnd = random.Random(seed)
    print(f'n = {n} people, {reps} simulated rooms per row, seed {seed}. Share of rooms where the test calls the AI wrong (%).')
    print(f"{'scenario':32s}" + ''.join(f'{t:>13s}' for t in TESTS))
    for name, truth, rho in SCENARIOS:
        tally = dict.fromkeys(TESTS, 0)
        for _ in range(reps):
            for key, hit in one(truth, rho, n, rnd).items():
                tally[key] += hit
        print(f'{name:32s}' + ''.join(f'{100 * tally[t] / reps:13.1f}' for t in TESTS))


if __name__ == '__main__':
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 4000)
