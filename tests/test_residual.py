import json, re, tempfile, unittest
from pathlib import Path
from unittest import mock

from residual import stats, pipeline
from storage import Store


def q(id, zone='private_vs_perceived', kind='norm', headline='A'):
    options = pipeline.NORM_OPTIONS if kind == 'norm' else [{'code': 'A', 'label': 'Yes'}, {'code': 'B', 'label': 'No'}]
    return {'id': id, 'zone': zone, 'kind': kind, 'text': 'Statement ' + id, 'options': options, 'headline': headline}


class StatsTests(unittest.TestCase):
    def test_wilson_contains_estimate_and_is_bounded(self):
        lo, hi = stats.wilson(30, 50)
        self.assertTrue(0 <= lo < 0.6 < hi <= 1)
        self.assertEqual(stats.wilson(0, 0), (0.0, 1.0))

    def test_kl_is_zero_for_identical_and_positive_otherwise(self):
        p = {'A': .5, 'B': .5}
        self.assertAlmostEqual(stats.kl_bits(p, p), 0, places=9)
        self.assertGreater(stats.kl_bits({'A': .9, 'B': .1}, p), 0.4)

    def test_confidently_wrong_versus_right(self):
        question = q('R01')
        rows = [{'answers': {'R01': 'A', 'R01_EST': 30}} for _ in range(40)] + [{'answers': {'R01': 'D', 'R01_EST': 40}} for _ in range(10)]
        wrong = stats.question_result(question, {'dist': {'A': .35, 'D': .55, 'N': .10}, 'spread_pp': 2, 'perceived_mean': 32}, rows)
        self.assertEqual(wrong['verdict'], 'confidently_wrong')
        self.assertAlmostEqual(wrong['human_share'], .8)
        self.assertGreater(wrong['gap_pp'], 40)
        self.assertLess(wrong['perception_gap_pp'], -40)
        self.assertTrue(wrong['ai_mirrors_perceived'])
        right = stats.question_result(question, {'dist': {'A': .78, 'D': .2, 'N': .02}, 'spread_pp': 2}, rows)
        self.assertEqual(right['verdict'], 'right')

    def test_binomial_p_and_fdr(self):
        self.assertAlmostEqual(stats.binom_p_two_sided(5, 10, .5), 1.0)
        self.assertLess(stats.binom_p_two_sided(40, 50, .35), 1e-6)
        self.assertEqual(stats.benjamini_hochberg({'a': .001, 'b': .04, 'c': .5}, .10), {'a', 'b'})
        self.assertEqual(stats.benjamini_hochberg({'a': .2, 'b': .5}, .10), set())

    def test_rehearsal_noise_is_not_called_a_miss(self):
        import random
        rng = random.Random(7)
        questions = [q(f'R{i:02d}', kind='choice') for i in range(1, 13)]
        preds = {x['id']: {'dist': {'A': .3 + .04 * i, 'B': .7 - .04 * i}, 'spread_pp': 2} for i, x in enumerate(questions)}
        rows = [{'answers': {x['id']: ('A' if rng.random() < preds[x['id']]['dist']['A'] else 'B') for x in questions}} for _ in range(50)]
        results = stats.analyze(questions, preds, rows)
        misses = [k for k, r in results.items() if r['verdict'] != 'right']
        self.assertLessEqual(len(misses), 1)

    def test_answers_accept_codes_labels_and_indexes(self):
        question = q('R02', kind='choice')
        rows = [{'answers': {'R02': 'A'}}, {'answers': {'R02': 'No'}}, {'answers': {'R02': '1'}}, {'answers': {'R02': 'maybe'}}]
        r = stats.question_result(question, {'dist': {'A': .5, 'B': .5}}, rows, min_n=1)
        self.assertEqual(r['counts'], {'A': 2, 'B': 1})

    def test_allocation_deals_buy_buy_hold_and_keeps_controls(self):
        questions = [q(f'R{i:02d}') for i in range(1, 10)] + [q('R10', zone='control'), q('R11', zone='control')]
        preds = {x['id']: {'dist': {'A': .2 + i * .05, 'D': .7 - i * .05, 'N': .1}, 'spread_pp': 10 - i} for i, x in enumerate(questions)}
        a = stats.allocate(questions, preds, buy=4, holdout=2, controls=1)
        self.assertEqual(len(a['buy']), 4)
        self.assertEqual(len(a['holdout']), 2)
        self.assertEqual(len(a['controls']), 1)
        self.assertFalse(set(a['buy']) & set(a['holdout']))
        self.assertTrue(all(c.startswith('R1') for c in a['controls']))

    def test_calibration_reports_error_change(self):
        questions = [q('R01')]
        result = {'R01': {'verdict': 'wrong', 'human_share': .7}}
        c = stats.calibration({'R01': {'dist': {'A': .4, 'D': .5, 'N': .1}}}, {'R01': {'dist': {'A': .6, 'D': .3, 'N': .1}}}, result, questions)
        self.assertAlmostEqual(c['baseline_mae_pp'], 30)
        self.assertAlmostEqual(c['recalibrated_mae_pp'], 10)
        self.assertEqual(c['improved'], 1)


def fake_model(prompt, max_tokens, schema):
    if schema is pipeline.QUESTION_SCHEMA:
        zones = ['private_vs_perceived'] * 8 + ['this_month'] * 4 + ['local_particulars'] * 4 + ['homogenized'] * 3 + ['control'] * 3
        out = []
        for i, z in enumerate(zones):
            if i % 2 == 0 and z != 'control':
                out.append({'zone': z, 'kind': 'norm', 'text': f'Statement number {i} about local life', 'options': [], 'headline': 'A', 'why_ai_may_miss': 'x'})
            else:
                out.append({'zone': z, 'kind': 'choice', 'text': f'Question number {i} about local life?',
                            'options': [{'code': 'A', 'label': 'Often'}, {'code': 'B', 'label': 'Rarely'}], 'headline': 'A', 'why_ai_may_miss': 'y'})
        return {'questions': out}
    if schema is pipeline.FORECAST_SCHEMA:
        items = json.loads(prompt.split('Questions: ', 1)[1])
        shift = .05 if 'reverse order' in prompt else 0
        res = []
        for n, it in enumerate(items):
            codes = [o['code'] for o in it['options']]
            first = .3 + (n % 5) * .1 + shift
            probs = [{'code': codes[0], 'p': first}] + [{'code': c, 'p': (1 - first) / (len(codes) - 1)} for c in codes[1:]]
            res.append({'id': it['id'], 'probabilities': probs, 'perceived_mean': 35 if 'also_predict' in it else -1, 'confidence': 'medium', 'rationale': 'r'})
        return {'forecasts': res}
    if schema is pipeline.NOTES_SCHEMA:
        ids = [x['id'] for x in json.loads(prompt.split('Results: ', 1)[1])]
        return {'lessons': [{'lesson': 'People are more positive than assumed.', 'evidence_ids': ids[:2]}],
                'drilldowns': [{'about': ids[0], 'purpose': 'wording', 'kind': 'norm', 'text': 'A reworded version of the first statement', 'options': [], 'headline': 'A'}]}
    if schema is pipeline.EDITION_SCHEMA:
        ids = [x['id'] for x in json.loads(prompt.split('): ', 1)[1])]
        return {'masthead': 'The Residual', 'deck': 'What AI could not guess.',
                'stories': [{'id': ids[0], 'kicker': 'Hidden majority', 'headline': 'More of us agree than we think', 'dek': 'A quiet consensus.'},
                            {'id': ids[0], 'kicker': 'Bad', 'headline': 'Seventy 70 percent', 'dek': 'has digits 70'}],
                'ai_got_right': 'Daily habits.', 'invitation': 'Be asked next time.'}
    raise AssertionError('unexpected schema')


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.dir.name) / 'w.sqlite3')
        self.sealed = mock.patch.object(pipeline, 'SEALED_DIR', Path(self.dir.name) / 'sealed')
        self.root = mock.patch.object(pipeline, 'ROOT', Path(self.dir.name))
        self.model = mock.patch.object(pipeline, 'model', side_effect=fake_model)
        self.news = mock.patch.object(pipeline, 'gather_news', return_value=[])
        for p in (self.sealed, self.root, self.model, self.news):
            p.start()

    def tearDown(self):
        mock.patch.stopall()
        self.dir.cleanup()

    def test_full_loop_with_rehearsal(self):
        s = pipeline.create(self.store)
        pipeline.prepare(self.store, s)
        self.assertGreaterEqual(len(s['questions']), 20)
        self.assertEqual(s['seals'][0]['label'], 'baseline')
        self.assertTrue(pipeline.verify_seal(s['seals'][0]))
        a = s['allocation']
        self.assertEqual(len(a['buy']), 10)
        self.assertEqual(len(a['controls']), 2)
        pipeline.rehearse(self.store, s, 1, n=40)
        w1 = s['waves'][0]
        self.assertEqual(w1['source'], 'rehearsal')
        self.assertEqual(set(w1['results']), set(a['buy'] + a['controls']))
        self.assertIn('ledger', w1)
        pipeline.learn(self.store, s)
        self.assertTrue(s['learning']['lessons'])
        self.assertTrue(all(x in s['learning']['recalibrated'] for x in a['holdout']))
        self.assertEqual({x['label'] for x in s['seals']}, {'baseline', 'recalibrated', 'drilldowns'})
        pipeline.rehearse(self.store, s, 2, n=40)
        self.assertIn('comparison', s['learning'])
        self.assertEqual(s['learning']['comparison']['n'], len(a['holdout']))
        pipeline.edition(self.store, s)
        self.assertEqual(len(s['edition']['stories']), 1, 'stories with numerals must be dropped')
        view = pipeline.public(s)
        self.assertNotIn('rows', view['waves'][0])
        self.assertTrue(view['seals'][0]['verified'])

    def test_tampered_seal_fails_verification(self):
        s = pipeline.create(self.store)
        pipeline.prepare(self.store, s)
        path = Path(self.dir.name) / s['seals'][0]['file']
        path.write_text(path.read_text().replace('"A":0.', '"A":1.', 1))
        self.assertFalse(pipeline.verify_seal(s['seals'][0]))

    def test_import_csv_requires_people_and_labels(self):
        s = pipeline.create(self.store)
        pipeline.prepare(self.store, s)
        ids = s['allocation']['buy'] + s['allocation']['controls']
        header = ','.join(['response_id'] + ids)
        body = '\n'.join(','.join([f'r{i}'] + ['A'] * len(ids)) for i in range(12))
        with self.assertRaises(ValueError):
            pipeline.import_rows(self.store, s, 1, header + '\n' + body, 'rehearsal')
        pipeline.import_rows(self.store, s, 1, header + '\n' + body, 'human')
        self.assertEqual(len(s['waves'][0]['rows']), 12)
        self.assertEqual(s['waves'][0]['source'], 'human')
        with self.assertRaises(ValueError):
            pipeline.rehearse(self.store, s, 1)

    def test_estimate_phrase(self):
        self.assertEqual(pipeline.estimate_phrase({'kind': 'main', 'population': 'Adults (18+) living in Massachusetts'}), 'adults living in Massachusetts')
        self.assertEqual(pipeline.estimate_phrase({'kind': 'room', 'population': 'x'}), 'people in this room')


class WalletAllowanceTests(unittest.TestCase):
    def requirement(self, units):
        import wallet
        return mock.Mock(network='eip155:8453', scheme='exact', asset=wallet.USDC, get_amount=lambda: str(units))

    def test_large_payment_needs_explicit_single_approval(self):
        import wallet
        big = self.requirement(25_000_000)
        self.assertEqual(wallet.payment_policy(2, [big]), [])
        with wallet.approved_payment(25.005):
            self.assertEqual(wallet.payment_policy(2, [big]), [big])
            self.assertEqual(wallet.payment_policy(2, [self.requirement(30_000_000)]), [])
        self.assertEqual(wallet.payment_policy(2, [big]), [])
        small = self.requirement(600_000)
        self.assertEqual(wallet.payment_policy(2, [small]), [small])
        with self.assertRaises(ValueError):
            wallet.approved_payment(500)


if __name__ == '__main__':
    unittest.main()
