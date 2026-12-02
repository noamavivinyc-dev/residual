"""Pure statistics for Residual. No I/O, no model calls.

Conventions
- A distribution is a dict {option_code: probability}.
- "Headline" share is the share of one named option (for example Agree).
- Human intervals are 95% Wilson intervals on the headline share.
- Surprise is KL(human || AI) in bits, using Jeffreys smoothing on human
  counts and a probability floor on the AI side so a confident zero never
  produces an infinite score.
"""
import math
import re

Z95 = 1.959963984540054
FLOOR = 0.01

ZONE_PRIOR = {
    'private_vs_perceived': 1.0,
    'this_month': 0.9,
    'local_particulars': 0.8,
    'homogenized': 0.8,
    'control': 0.0,
}


def normalize(dist, codes=None):
    codes = list(codes or dist.keys())
    values = {c: max(0.0, float(dist.get(c, 0) or 0)) for c in codes}
    total = sum(values.values())
    if total <= 0:
        return {c: 1 / len(codes) for c in codes}
    return {c: v / total for c, v in values.items()}


def floor_dist(dist, floor=FLOOR):
    raised = {c: max(floor, p) for c, p in dist.items()}
    return normalize(raised)


def entropy_bits(dist):
    return -sum(p * math.log2(p) for p in dist.values() if p > 0)


def kl_bits(p, q):
    """KL(p || q) in bits. q is floored so the result is finite."""
    q = floor_dist(normalize(q, p.keys()))
    return sum(pi * math.log2(pi / q[c]) for c, pi in p.items() if pi > 0)


def wilson(k, n, z=Z95):
    if n <= 0:
        return (0.0, 1.0)
    phat = k / n
    denom = 1 + z * z / n
    centre = (phat + z * z / (2 * n)) / denom
    half = z * math.sqrt(phat * (1 - phat) / n + z * z / (4 * n * n)) / denom
    return (max(0.0, centre - half), min(1.0, centre + half))


def mean_ci(values, z=Z95):
    n = len(values)
    if n == 0:
        return None, (None, None)
    m = sum(values) / n
    if n == 1:
        return m, (None, None)
    sd = math.sqrt(sum((v - m) ** 2 for v in values) / (n - 1))
    half = z * sd / math.sqrt(n)
    return m, (m - half, m + half)


def combine_variants(variants, codes):
    """Average prompt-variant forecasts; report spread of the headline-free shape.

    Returns (mean_dist, spread_pp) where spread_pp is the largest standard
    deviation, across options, of the variant probabilities (in points).
    """
    dists = [normalize(v, codes) for v in variants if v]
    if not dists:
        raise ValueError('No usable forecast variants.')
    mean = {c: sum(d[c] for d in dists) / len(dists) for c in codes}
    spread = 0.0
    if len(dists) > 1:
        for c in codes:
            m = mean[c]
            sd = math.sqrt(sum((d[c] - m) ** 2 for d in dists) / (len(dists) - 1))
            spread = max(spread, sd * 100)
    return mean, spread


def expected_surprise(question, prediction):
    """Heuristic priority for buying human answers (0..1).

    Combines (a) the forecast's own uncertainty, (b) disagreement between
    prompt variants (format sensitivity) and (c) a prior about which kinds of
    questions models tend to miss. This is a disclosed heuristic, not a
    calibrated value-of-information estimate.
    """
    codes = [o['code'] for o in question['options']]
    max_h = math.log2(len(codes)) if len(codes) > 1 else 1
    h = entropy_bits(normalize(prediction['dist'], codes)) / max_h
    spread = min(1.0, (prediction.get('spread_pp') or 0) / 15)
    zone = ZONE_PRIOR.get(question.get('zone'), 0.5)
    score = 0.45 * h + 0.35 * spread + 0.20 * zone
    return {'score': round(score, 4), 'uncertainty': round(h, 4), 'variant_spread': round(spread, 4), 'zone_prior': zone}


def allocate(questions, predictions, buy=10, holdout=6, controls=2):
    """Choose which questions to buy now, which to hold out, which to use as controls.

    Ranked non-control questions are dealt in a buy, buy, hold pattern so the
    held-out set resembles the bought set; that lets wave 2 test whether what
    the agent learned transfers to questions it has not yet seen answered.
    """
    scores = {q['id']: expected_surprise(q, predictions[q['id']]) for q in questions if q['id'] in predictions}
    ranked = sorted((q for q in questions if q.get('zone') != 'control' and q['id'] in scores),
                    key=lambda q: -scores[q['id']]['score'])
    chosen, held = [], []
    pattern = ['buy', 'buy', 'hold']
    for i, q in enumerate(ranked):
        slot = pattern[i % 3]
        if slot == 'buy' and len(chosen) < buy:
            chosen.append(q['id'])
        elif slot == 'hold' and len(held) < holdout:
            held.append(q['id'])
        elif len(chosen) < buy:
            chosen.append(q['id'])
        elif len(held) < holdout:
            held.append(q['id'])
    ctrl = sorted((q for q in questions if q.get('zone') == 'control' and q['id'] in scores),
                  key=lambda q: scores[q['id']]['score'])[:controls]
    skipped = [q['id'] for q in ranked if q['id'] not in chosen and q['id'] not in held]
    return {'buy': chosen, 'holdout': held, 'controls': [q['id'] for q in ctrl], 'skipped': skipped, 'scores': scores,
            'method': 'Disclosed heuristic: 0.45 forecast uncertainty + 0.35 prompt-variant disagreement + 0.20 blind-spot zone prior.'}


def code_of(value, question):
    """Map a stored answer (code, label or 1-based index) to an option code."""
    if value is None:
        return None
    if isinstance(value, dict):
        value = value.get('code', value.get('value', value.get('answer')))
    if isinstance(value, list):
        value = value[0] if len(value) == 1 else None
    if value is None:
        return None
    text = str(value).strip()
    options = question['options']
    for o in options:
        if text == o['code'] or text.lower() == o['label'].lower():
            return o['code']
    if text.isdigit() and 1 <= int(text) <= len(options):
        return options[int(text) - 1]['code']
    return None


def number_of(value):
    if isinstance(value, dict):
        value = value.get('value', value.get('answer'))
    try:
        x = float(str(value).strip().rstrip('%'))
    except (TypeError, ValueError):
        return None
    return x if 0 <= x <= 100 else None


def binom_p_two_sided(k, n, p):
    """Exact two-sided binomial test: P(outcome at least as unlikely as k | n, p)."""
    p = min(max(p, 0.005), 0.995)
    pmf = [math.comb(n, i) * p ** i * (1 - p) ** (n - i) for i in range(n + 1)]
    cutoff = pmf[k] * (1 + 1e-7)
    return min(1.0, sum(x for x in pmf if x <= cutoff))


def benjamini_hochberg(pvalues, q=0.10):
    """Return the set of keys whose p-values survive BH false-discovery control at level q."""
    items = sorted(pvalues.items(), key=lambda kv: kv[1])
    m = len(items)
    passed = 0
    for i, (_, p) in enumerate(items, 1):
        if p <= q * i / m:
            passed = i
    return {k for k, _ in items[:passed]}


FDR_Q = 0.10


def question_result(question, prediction, rows, min_n=10):
    qid = question['id']
    codes = [o['code'] for o in question['options']]
    counts = {c: 0 for c in codes}
    for row in rows:
        c = code_of(row.get('answers', {}).get(qid), question)
        if c:
            counts[c] += 1
    n = sum(counts.values())
    ai = normalize(prediction['dist'], codes)
    head = question.get('headline') or codes[0]
    result = {'id': qid, 'n': n, 'counts': counts, 'ai_dist': ai, 'headline': head,
              'ai_share': ai[head], 'ai_spread_pp': prediction.get('spread_pp', 0)}
    if n == 0:
        result['verdict'] = 'no_answers'
        return result
    smoothed = normalize({c: counts[c] + 0.5 for c in codes})
    human = {c: counts[c] / n for c in codes}
    lo, hi = wilson(counts[head], n)
    share = human[head]
    gap = (share - ai[head]) * 100
    outside = not (lo <= ai[head] <= hi)
    kl = kl_bits(smoothed, ai)
    result.update({
        'human_dist': human, 'human_share': share, 'ci': [lo, hi], 'gap_pp': gap,
        'outside_ci': outside, 'p_value': binom_p_two_sided(counts[head], n, ai[head]),
        'kl_bits': kl, 'surprise_bits': kl * n,
        'ai_entropy_bits': entropy_bits(ai), 'human_entropy_bits': entropy_bits(smoothed),
    })
    result['flattened_bits'] = max(0.0, result['human_entropy_bits'] - result['ai_entropy_bits'])
    if n < min_n:
        verdict = 'too_few'
    elif outside and abs(gap) >= 10 and (prediction.get('spread_pp') or 0) < 6:
        verdict = 'confidently_wrong'
    elif outside:
        verdict = 'wrong'
    else:
        verdict = 'right'
    result['verdict'] = verdict
    if question.get('kind') == 'norm':
        estimates = [number_of(r.get('answers', {}).get(qid + '_EST')) for r in rows]
        estimates = [e for e in estimates if e is not None]
        mean, (elo, ehi) = mean_ci(estimates)
        result['perceived'] = {'n': len(estimates), 'mean': mean, 'ci': [elo, ehi]}
        if mean is not None:
            actual = share * 100
            result['perception_gap_pp'] = mean - actual
            ai_actual = ai[head] * 100
            ai_perceived = prediction.get('perceived_mean')
            result['ai_perceived'] = ai_perceived
            result['ai_mirrors_perceived'] = abs(ai_actual - mean) < abs(ai_actual - actual)
    return result


def analyze(questions, predictions, rows, ids=None):
    """Per-question results with misses decided under Benjamini–Hochberg FDR control.

    Testing a dozen questions at once, a plain 95% interval would flag about
    one 'miss' by chance. A question only counts as an AI miss if its exact
    binomial test survives BH at q=0.10 across the wave.
    """
    wanted = set(ids) if ids else None
    out = {}
    for q in questions:
        if (wanted is None or q['id'] in wanted) and q['id'] in predictions:
            out[q['id']] = question_result(q, predictions[q['id']], rows)
    testable = {k: r['p_value'] for k, r in out.items() if r.get('p_value') is not None and r['verdict'] not in ('too_few', 'no_answers')}
    significant = benjamini_hochberg(testable, FDR_Q) if testable else set()
    for k in testable:
        r = out[k]
        r['fdr_significant'] = k in significant
        if k not in significant:
            r['verdict'] = 'right'
        elif abs(r['gap_pp']) >= 10 and (r.get('ai_spread_pp') or 0) < 6:
            r['verdict'] = 'confidently_wrong'
        else:
            r['verdict'] = 'wrong'
    return out


def ledger(results, cost_usdc, bought_ids, control_ids):
    bits = sum(results[i].get('surprise_bits', 0) for i in bought_ids if i in results)
    wasted = sum(1 for i in bought_ids if results.get(i, {}).get('verdict') == 'right')
    misses = sum(1 for i in bought_ids if results.get(i, {}).get('verdict') in ('wrong', 'confidently_wrong'))
    controls_right = sum(1 for i in control_ids if results.get(i, {}).get('verdict') == 'right')
    return {
        'cost_usdc': round(cost_usdc, 4),
        'surprise_bits': round(bits, 2),
        'bits_per_usdc': round(bits / cost_usdc, 2) if cost_usdc > 0 else None,
        'bought': len(bought_ids), 'ai_missed': misses, 'ai_already_knew': wasted,
        'controls': len(control_ids), 'controls_ai_right': controls_right,
    }


# ------------------------------------------------ design and wave-level tests ---
# Per-question tests at survey sample sizes are weak: with 40 people a 95%
# interval is about ±15 points, so only large misses can be confirmed one
# question at a time. The primary, pre-specified evidence is therefore
# wave-level: a joint test across all asked questions, and an average error
# with sampling noise removed.

def _reg_lower_gamma(a, x):
    """Regularized lower incomplete gamma P(a, x) (series / continued fraction)."""
    if x <= 0:
        return 0.0
    log_front = -x + a * math.log(x) - math.lgamma(a)
    if x < a + 1:
        term = total = 1.0 / a
        ap = a
        for _ in range(1000):
            ap += 1
            term *= x / ap
            total += term
            if abs(term) < abs(total) * 1e-14:
                break
        return min(1.0, total * math.exp(log_front))
    b = x + 1 - a
    c = 1e300
    d = 1 / b
    out = d
    for i in range(1, 1000):
        an = -i * (i - a)
        b += 2
        d = an * d + b
        d = d if abs(d) > 1e-300 else 1e-300
        c = b + an / c
        c = c if abs(c) > 1e-300 else 1e-300
        d = 1 / d
        delta = d * c
        out *= delta
        if abs(delta - 1) < 1e-14:
            break
    return max(0.0, 1 - math.exp(log_front) * out)


def chi2_sf(x, k):
    """P(chi-square with k degrees of freedom > x)."""
    return max(0.0, min(1.0, 1 - _reg_lower_gamma(k / 2, x / 2)))


def chi2_isf(alpha, k):
    lo, hi = 0.0, max(10.0, 10 * k)
    while chi2_sf(hi, k) > alpha:
        hi *= 2
    for _ in range(200):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if chi2_sf(mid, k) > alpha else (lo, mid)
    return (lo + hi) / 2


def _ncx2_power(k, lam, alpha):
    """Power of a size-alpha chi-square test against noncentrality lam (Patnaik approximation)."""
    crit = chi2_isf(alpha, k)
    if lam <= 0:
        return alpha
    c = (k + 2 * lam) / (k + lam)
    nu = (k + lam) ** 2 / (k + 2 * lam)
    return chi2_sf(crit / c, nu)


def mde_pp(n, p=0.5, alpha=0.05, power=0.80):
    """Smallest gap, in points, a single question can reliably detect with n answers."""
    if not n:
        return None
    from statistics import NormalDist
    nd = NormalDist()
    return (nd.inv_cdf(1 - alpha / 2) + nd.inv_cdf(power)) * math.sqrt(p * (1 - p) / n) * 100


def pooled_mde_pp(n, k, p=0.5, alpha=0.05, power=0.80):
    """Smallest gap, common to all k questions, that the joint test reliably detects."""
    if not n or not k:
        return None
    lo, hi = 0.0, 0.5
    for _ in range(60):
        mid = (lo + hi) / 2
        lam = k * n * mid ** 2 / (p * (1 - p))
        lo, hi = (mid, hi) if _ncx2_power(k, lam, alpha) < power else (lo, mid)
    return hi * 100


def power_table(k, sizes=range(10, 205, 5)):
    """Detectable gaps by sample size for a wave with k scored questions."""
    return [{'n': n, 'per_question_pp': round(mde_pp(n), 1), 'all_questions_pp': round(pooled_mde_pp(n, k), 1),
             'ci_halfwidth_pp': round(Z95 * math.sqrt(0.25 / n) * 100, 1)} for n in sizes]


def _scored(results):
    for r in results.values():
        if r.get('verdict') in ('no_answers', 'too_few') or r.get('human_share') is None or not r.get('n'):
            continue
        yield r


def joint_test(results):
    """Is the sealed forecast off across these questions taken together?

    H0: every forecast equals the population share of its key answer. The
    statistic sums squared standardized gaps (a Pearson chi-square using the
    sealed forecast as the null proportion), with one degree of freedom per
    question.
    """
    stat, k = 0.0, 0
    for r in _scored(results):
        a = min(max(r['ai_share'], 0.01), 0.99)
        stat += r['n'] * (r['human_share'] - a) ** 2 / (a * (1 - a))
        k += 1
    return {'k': k, 'chi2': round(stat, 2), 'p_value': chi2_sf(stat, k) if k else None}


def error_summary(results):
    """Average AI error with sampling noise removed.

    The raw gap between a forecast and a small sample overstates the AI's
    error, because the sample itself is noisy: E[(p_hat - a)^2] = (p - a)^2 +
    p(1-p)/n. Subtracting p_hat(1-p_hat)/(n-1) gives an unbiased estimate of
    (p - a)^2 for each question. `noise_mae_pp` is roughly what the raw average
    gap would be if the AI were exactly right.
    """
    rows = list(_scored(results))
    if not rows:
        return {'k': 0}
    k = len(rows)
    naive = sum(abs(r['human_share'] - r['ai_share']) for r in rows) / k
    mse = sum((r['human_share'] - r['ai_share']) ** 2 - r['human_share'] * (1 - r['human_share']) / max(1, r['n'] - 1) for r in rows) / k
    noise = sum(math.sqrt(2 / math.pi) * math.sqrt(max(r['human_share'] * (1 - r['human_share']), 1e-4) / r['n']) for r in rows) / k
    return {'k': k, 'naive_mae_pp': round(naive * 100, 1), 'debiased_rmse_pp': round(math.sqrt(max(0.0, mse)) * 100, 1),
            'noise_mae_pp': round(noise * 100, 1)}


def wave_summary(results):
    ns = [r['n'] for r in _scored(results)]
    n = min(ns) if ns else 0
    k = len(ns)
    return {'joint': joint_test(results), 'error': error_summary(results),
            'per_question_mde_pp': round(mde_pp(n), 1) if n else None,
            'all_questions_mde_pp': round(pooled_mde_pp(n, k), 1) if n and k else None}


def not_sure_check(results, questions):
    """Pre-specified: does the AI under-predict "Not sure"? (Pew, 2026: people chose it
    about four times as often as AI respondents.) Mean gap in points and a sign test."""
    by_id = {q['id']: q for q in questions}
    gaps = []
    for qid, r in results.items():
        q = by_id.get(qid)
        if not q or r.get('verdict') in ('no_answers', 'too_few') or not r.get('human_dist'):
            continue
        codes = [o['code'] for o in q['options'] if re.search(r"not sure|don.t know|unsure", o['label'], re.I)]
        if not codes:
            continue
        human = sum(r['human_dist'].get(c, 0) for c in codes)
        ai = sum(r['ai_dist'].get(c, 0) for c in codes)
        gaps.append(human - ai)
    if not gaps:
        return {'k': 0}
    above = sum(1 for g in gaps if g > 0)
    m = sum(1 for g in gaps if g != 0)
    return {'k': len(gaps), 'mean_gap_pp': round(sum(gaps) / len(gaps) * 100, 1), 'people_higher': above,
            'sign_test_p': binom_p_two_sided(above, m, 0.5) if m else None}


def audit_pick(seed_hex, ids, k):
    """Choose k audit questions at random, seeded by a seal hash: verifiable, and fixed before any answer."""
    import random
    pool = sorted(ids)
    return sorted(random.Random(int(seed_hex, 16)).sample(pool, min(k, len(pool))))


def calibration(baseline, recalibrated, results, questions):
    """Compare sealed baseline vs sealed recalibrated forecasts on held-out questions."""
    by_id = {q['id']: q for q in questions}
    rows = []
    for qid, r in results.items():
        if qid not in baseline or qid not in recalibrated or r.get('verdict') in ('no_answers', 'too_few'):
            continue
        q = by_id[qid]
        codes = [o['code'] for o in q['options']]
        head = q.get('headline') or codes[0]
        b = normalize(baseline[qid]['dist'], codes)[head]
        a = normalize(recalibrated[qid]['dist'], codes)[head]
        truth = r['human_share']
        rows.append({'id': qid, 'truth': truth, 'baseline': b, 'recalibrated': a,
                     'baseline_error_pp': abs(b - truth) * 100, 'recalibrated_error_pp': abs(a - truth) * 100})
    if not rows:
        return {'questions': [], 'n': 0}
    mb = sum(r['baseline_error_pp'] for r in rows) / len(rows)
    ma = sum(r['recalibrated_error_pp'] for r in rows) / len(rows)
    improved = sum(1 for r in rows if r['recalibrated_error_pp'] < r['baseline_error_pp'])
    ties = sum(1 for r in rows if r['recalibrated_error_pp'] == r['baseline_error_pp'])
    # Paired comparison against the same answers: the sampling noise in the
    # human share cancels in expectation, (b - p_hat)^2 - (r - p_hat)^2 has mean
    # (b - p)^2 - (r - p)^2. Positive means the lessons helped.
    gain = sum((r['baseline'] - r['truth']) ** 2 - (r['recalibrated'] - r['truth']) ** 2 for r in rows) / len(rows)
    m = len(rows) - ties
    return {'questions': rows, 'n': len(rows), 'baseline_mae_pp': mb, 'recalibrated_mae_pp': ma,
            'improved': improved, 'change_pp': ma - mb,
            'mse_gain_pp2': round(gain * 10000, 1),
            'sign_test_p': binom_p_two_sided(improved, m, 0.5) if m else None,
            'exploratory': len(rows) < 10}
