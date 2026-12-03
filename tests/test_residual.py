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
        audit = w1['audit_ids']
        self.assertTrue(audit and set(audit) <= set(a['skipped']), 'audit questions come only from questions it chose not to buy')
        self.assertEqual(audit, stats.audit_pick(s['seals'][0]['sha256'], a['skipped'], pipeline.AUDIT_K), 'audit is fixed by the seal')
        self.assertEqual(set(w1['results']), set(a['buy'] + a['controls'] + audit))
        labels = [i['label'] for i in w1['instrument']['items']]
        self.assertEqual(labels[-3:], ['D_AGE', 'D_GENDER', 'D_EDU'])
        self.assertIn('plan_w1', {x['label'] for x in s['seals']})
        self.assertIn('joint', w1['summary'])
        self.assertIn('allocation_check', w1['summary'])
        self.assertIn('ledger', w1)
        pipeline.learn(self.store, s)
        self.assertTrue(s['learning']['lessons'])
        self.assertTrue(all(x in s['learning']['recalibrated'] for x in a['holdout']))
        self.assertEqual({x['label'] for x in s['seals']}, {'baseline', 'plan_w1', 'recalibrated', 'drilldowns'})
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
    PAYEE = '0x' + 'ab' * 20

    def requirement(self, units, pay_to=None):
        import wallet
        return mock.Mock(network='eip155:8453', scheme='exact', asset=wallet.USDC, pay_to=pay_to or self.PAYEE, get_amount=lambda: str(units))

    def test_large_payment_needs_exact_amount_payee_and_thread(self):
        import threading, wallet
        big = self.requirement(25_000_000)
        self.assertEqual(wallet.payment_policy(2, [big]), [])
        with wallet.approved_payment(25, self.PAYEE):
            self.assertEqual(wallet.payment_policy(2, [big]), [big])
            self.assertEqual(wallet.payment_policy(2, [self.requirement(24_999_999)]), [], 'less than approved is still not the approved amount')
            self.assertEqual(wallet.payment_policy(2, [self.requirement(30_000_000)]), [])
            self.assertEqual(wallet.payment_policy(2, [self.requirement(25_000_000, '0x' + 'cd' * 20)]), [], 'other payee')
            seen = []
            other = threading.Thread(target=lambda: seen.append(wallet.payment_policy(2, [big])))
            other.start(); other.join()
            self.assertEqual(seen, [[]], 'another thread cannot use the approval')
        self.assertEqual(wallet.payment_policy(2, [big]), [])
        small = self.requirement(600_000)
        self.assertEqual(wallet.payment_policy(2, [small]), [small])
        with self.assertRaises(ValueError):
            wallet.approved_payment(500, self.PAYEE)
        with self.assertRaises(ValueError):
            wallet.approved_payment(25, None)

    def test_payment_request_is_structured_only(self):
        from residual import fieldwork
        prose = {'content': [{'type': 'text', 'text': 'Total is $116.62, pay at intent abc'}]}
        self.assertFalse(fieldwork.payment_request(prose)['ready'])
        structured = {'structuredContent': {'intent_id': 'int_1', 'maxAmountRequired': '116620000', 'payTo': self.PAYEE}}
        got = fieldwork.payment_request(structured)
        self.assertTrue(got['ready'])
        self.assertEqual(got['amount_units'], 116_620_000)
        self.assertAlmostEqual(got['amount_usdc'], 116.62)
        no_payee = {'structuredContent': {'intent_id': 'int_1', 'amount_usdc': '116.62'}}
        self.assertFalse(fieldwork.payment_request(no_payee)['ready'])


class WaveLevelStatisticsTests(unittest.TestCase):
    def test_chi_square_tail_matches_tables(self):
        from residual import stats
        self.assertAlmostEqual(stats.chi2_sf(18.307, 10), 0.05, places=3)
        self.assertAlmostEqual(stats.chi2_sf(3.841, 1), 0.05, places=3)
        self.assertAlmostEqual(stats.chi2_isf(0.05, 12), 21.026, places=2)

    def test_detectable_gaps_shrink_with_n(self):
        from residual import stats
        self.assertAlmostEqual(stats.mde_pp(40), 22.1, places=1)
        self.assertLess(stats.pooled_mde_pp(40, 12), stats.mde_pp(40) / 2)
        table = stats.power_table(12)
        self.assertTrue(all(a['per_question_pp'] > b['per_question_pp'] for a, b in zip(table, table[1:])))

    def test_noise_correction_on_a_perfect_forecast(self):
        import random
        from residual import stats
        rnd = random.Random(7)
        results = {}
        for i in range(40):
            p = rnd.uniform(.2, .8)
            n = 40
            k = sum(rnd.random() < p for _ in range(n))
            results[f'R{i}'] = {'ai_share': p, 'human_share': k / n, 'n': n, 'verdict': 'right'}
        e = stats.error_summary(results)
        self.assertGreater(e['naive_mae_pp'], 4, 'raw gaps look like AI error even when the AI is exact')
        self.assertLess(e['debiased_rmse_pp'], 3.5, 'noise-corrected error is near zero')
        self.assertGreater(stats.joint_test(results)['p_value'], 0.01)

    def test_joint_test_flags_a_systematic_miss(self):
        from residual import stats
        results = {f'R{i}': {'ai_share': .40, 'human_share': .52, 'n': 40, 'verdict': 'right'} for i in range(10)}
        self.assertLess(stats.joint_test(results)['p_value'], 0.01)

    def test_audit_pick_is_reproducible_from_the_seal(self):
        from residual import stats
        ids = [f'R{i:02d}' for i in range(20)]
        a = stats.audit_pick('5db8e595' * 8, ids, 4)
        self.assertEqual(a, stats.audit_pick('5db8e595' * 8, list(reversed(ids)), 4))
        self.assertEqual(len(a), 4)
        self.assertNotEqual(a, stats.audit_pick('e47dd4d1' * 8, ids, 4))

    def test_not_sure_check_counts_only_not_sure_options(self):
        from residual import stats
        q = {'id': 'R1', 'options': [{'code': 'A', 'label': 'Agree'}, {'code': 'D', 'label': 'Disagree'}, {'code': 'N', 'label': 'Not sure'}]}
        r = {'verdict': 'right', 'human_dist': {'A': .5, 'D': .3, 'N': .2}, 'ai_dist': {'A': .6, 'D': .35, 'N': .05}}
        got = stats.not_sure_check({'R1': r}, [q])
        self.assertEqual(got['k'], 1)
        self.assertAlmostEqual(got['mean_gap_pp'], 15.0)


class CreativeMethodsTests(unittest.TestCase):
    def test_betting_is_safe_under_continuous_monitoring(self):
        import random
        from residual import stats
        rnd = random.Random(11)
        hits = 0
        for _ in range(1500):
            k = 0
            peak = 1.0
            for n in range(1, 51):
                k += rnd.random() < 0.35
                peak = max(peak, stats.betting_wealth(k, n, 0.35))
            hits += peak >= stats.BET_THRESHOLD
        self.assertLess(hits / 1500, 0.05, 'Ville: reaching $20 at any look happens under 5% of the time when the AI is right')
        self.assertGreater(stats.betting_wealth(30, 40, 0.5), stats.BET_THRESHOLD)

    def test_shrinkage_pulls_noisy_gaps_toward_zero(self):
        from residual import stats
        results = {'A': {'ai_share': .5, 'human_share': .8, 'n': 10, 'verdict': 'wrong'},
                   'B': {'ai_share': .5, 'human_share': .55, 'n': 200, 'verdict': 'right'},
                   'C': {'ai_share': .3, 'human_share': .5, 'n': 200, 'verdict': 'wrong'}}
        tau = stats.shrink_gaps(results)
        self.assertGreater(tau, 0)
        self.assertLess(abs(results['A']['gap_shrunk_pp']), 30, 'a 30-point gap from 10 people is shrunk')
        self.assertLess(abs(results['A']['gap_shrunk_pp']) / 30, abs(results['C']['gap_shrunk_pp']) / 20, 'small samples shrink more')

    def test_uncertainty_check_detects_informative_scores(self):
        from residual import stats
        results = {f'Q{i}': {'ai_share': .5, 'human_share': .5 + i * .03, 'n': 400, 'verdict': 'right'} for i in range(8)}
        scores = {f'Q{i}': {'score': i / 10} for i in range(8)}
        got = stats.uncertainty_check(results, scores)
        self.assertEqual(got['rho'], 1.0)
        self.assertLess(got['p_value'], 0.01)

    def test_crowd_vs_ai(self):
        from residual import stats
        r = {'ai_share': .6, 'human_share': .7, 'n': 30, 'perceived': {'mean': 50}}
        got = stats.crowd_vs_ai({'R1': r})
        self.assertEqual((got['crowd_error_pp'], got['ai_error_pp'], got['crowd_wins']), (20.0, 10.0, 0))


class QuestionValidationTests(unittest.TestCase):
    def test_headline_may_be_given_as_label(self):
        raw = [{'zone': 'control', 'kind': 'choice', 'text': 'Did you use an AI chatbot in the past seven days?', 'headline': 'Yes',
                'options': [{'code': 'A', 'label': 'Yes'}, {'code': 'B', 'label': 'No'}]}]
        out = pipeline.validate_questions(raw, room=True)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]['headline'], 'A')


class DependenceRobustTests(unittest.TestCase):
    """Same people answer every question, so tests must survive correlated answers (scripts/room_validation.py)."""

    def test_holm_rejects_step_down_and_adjusts(self):
        rejected, adj = stats.holm({'a': 0.001, 'b': 0.02, 'c': 0.04, 'd': 0.30})
        self.assertEqual(rejected, {'a'}, 'b fails its step: 0.02 > 0.05 / 3')
        self.assertAlmostEqual(adj['a'], 0.004)
        self.assertAlmostEqual(adj['b'], 0.06)
        self.assertAlmostEqual(adj['c'], 0.08)
        self.assertAlmostEqual(adj['d'], 0.30)
        self.assertEqual(stats.holm({'a': 0.2})[0], set())

    def _results(self, shares, n=30, forecast=0.4):
        return {f'Q{i}': {'id': f'Q{i}', 'n': n, 'human_share': s, 'ai_share': forecast, 'verdict': 'right',
                          'gap_pp': (s - forecast) * 100, 'ai_spread_pp': 2,
                          'p_value': stats.binom_p_two_sided(round(s * n), n, forecast)}
                for i, s in enumerate(shares)}

    def test_single_question_bar_is_k_times_twenty(self):
        res = self._results([0.4, 0.4, 0.4, 0.4, 0.4, 0.8])
        bet = stats.wave_betting(res)
        self.assertEqual(bet['per_question_threshold'], 120)
        self.assertGreater(bet['per_question']['Q5'], 120)
        self.assertEqual(bet['misses'], ['Q5'])
        mild = stats.wave_betting(self._results([0.4] * 5 + [0.7]))
        self.assertGreater(mild['per_question']['Q5'], 20, 'would have been called a miss under the old $20 bar')
        self.assertEqual(mild['misses'], [], 'but $20 is not enough evidence when six questions are watched')

    def test_summary_reports_the_sealed_primary(self):
        res = self._results([0.4] * 5 + [0.8])
        for test in ('betting', 'holm', 'joint'):
            prim = stats.wave_summary(res, primary=test)['primary']
            self.assertEqual(prim['test'], test)
            self.assertTrue(prim['rejected'])
        self.assertTrue(stats.wave_summary(res)['joint']['assumes_independent_questions'])

    def test_apply_misses_never_calls_a_nonrejection_a_miss(self):
        res = self._results([0.4] * 5 + [0.8])
        stats.apply_misses(res, {'Q5'})
        self.assertEqual(res['Q5']['verdict'], 'confidently_wrong')
        self.assertTrue(all(res[f'Q{i}']['verdict'] == 'right' for i in range(5)))


class PlanAmendmentTests(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.dir.name) / 'w.sqlite3')
        for p in (mock.patch.object(pipeline, 'SEALED_DIR', Path(self.dir.name) / 'sealed'),
                  mock.patch.object(pipeline, 'ROOT', Path(self.dir.name)),
                  mock.patch.object(pipeline, 'model', side_effect=fake_model),
                  mock.patch.object(pipeline, 'gather_news', return_value=[])):
            p.start()
        self.s = pipeline.create(self.store)
        pipeline.prepare(self.store, self.s)
        pipeline.ensure_wave(self.store, self.s, 1)

    def tearDown(self):
        mock.patch.stopall()
        self.dir.cleanup()

    def test_new_plans_name_a_valid_primary(self):
        self.assertEqual(pipeline.primary_test_for(self.s, 1), 'holm')
        self.assertEqual(pipeline.analysis_spec({'kind': 'room'})['primary_test'], 'betting')

    def test_amendment_keeps_the_original_and_changes_the_rule(self):
        plan = next(x for x in self.s['seals'] if x['label'] == 'plan_w1')
        plan.pop('primary_test')  # a plan sealed before the field existed
        original = (Path(self.dir.name) / plan['file']).read_text()
        self.assertEqual(pipeline.primary_test_for(self.s, 1), 'joint')
        rec = pipeline.amend_plan(self.store, self.s, 1, 'Joint chi-square assumes independent questions.')
        self.assertEqual(rec['label'], 'plan_w1_a1')
        self.assertTrue(pipeline.verify_seal(rec))
        self.assertTrue(pipeline.verify_seal(plan), 'the original plan is untouched')
        self.assertEqual((Path(self.dir.name) / plan['file']).read_text(), original)
        body = json.loads((Path(self.dir.name) / rec['file']).read_text())
        self.assertEqual(body['amends']['sha256'], plan['sha256'])
        self.assertEqual(pipeline.primary_test_for(self.s, 1), 'holm')
        with self.assertRaises(ValueError):
            pipeline.amend_plan(self.store, self.s, 1, '   ')

    def test_no_amendment_after_answers(self):
        pipeline.rehearse(self.store, self.s, 1, n=20)
        self.assertEqual(self.s['waves'][0]['summary']['primary']['test'], 'holm')
        with self.assertRaises(ValueError):
            pipeline.amend_plan(self.store, self.s, 1, 'too late')

    def test_replan_keeps_the_old_sealed_file(self):
        plan = next(x for x in self.s['seals'] if x['label'] == 'plan_w1')
        pipeline.replan(self.store, self.s, 1)
        kept = self.s['superseded'][-1]['seals'][0]
        self.assertEqual(kept['sha256'], plan['sha256'])
        self.assertTrue(pipeline.verify_seal(kept), 'the superseded plan still verifies from its moved file')
        new = next(x for x in self.s['seals'] if x['label'] == 'plan_w1')
        self.assertTrue(pipeline.verify_seal(new))


def receipt(obj):
    """A Flashpoint reply as the MCP client returns it."""
    return {'content': [{'type': 'text', 'text': json.dumps(obj)}], 'isError': False}


class InviteTests(unittest.TestCase):
    """The email round: consent required, addresses go to Flashpoint once and are never stored here."""
    ADDRESSES = ['B.Person@Example.org', 'a.person@example.org', ' c@example.edu ', 'a.person@example.org']

    def setUp(self):
        from decimal import Decimal
        from residual import fieldwork
        self.fw = fieldwork
        self.dir = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.dir.name) / 'w.sqlite3')
        self.calls = []
        self.replies = []

        async def fake_call(args, tool, timeout):
            self.calls.append((tool, args))
            return self.replies.pop(0)
        for p in (mock.patch.object(pipeline, 'SEALED_DIR', Path(self.dir.name) / 'sealed'),
                  mock.patch.object(pipeline, 'ROOT', Path(self.dir.name)),
                  mock.patch.object(pipeline, 'model', side_effect=fake_model),
                  mock.patch.object(pipeline, 'gather_news', return_value=[]),
                  mock.patch.object(fieldwork, 'reserved', return_value=Decimal('0')),
                  mock.patch('flashpoint.call', side_effect=fake_call)):
            p.start()
        self.s = pipeline.create(self.store, population=pipeline.INVITED_POPULATION, kind='invited')
        pipeline.prepare(self.store, self.s)
        pipeline.ensure_wave(self.store, self.s, 1)
        fieldwork.wave_state(self.s, 1).update(survey_id='sv1', conversation_id='c1',
                                               public_url='https://flashpointopinions.com/' + '0' * 36)

    def tearDown(self):
        mock.patch.stopall()
        self.dir.cleanup()

    def test_email_study_claims_only_the_people_invited(self):
        spec = pipeline.analysis_spec(self.s)
        self.assertEqual(spec['primary_test'], 'holm')
        self.assertTrue(spec['weighting'].startswith('none'))
        self.assertEqual(pipeline.estimate_phrase(self.s), 'people taking this survey')
        with self.assertRaises(ValueError):
            pipeline.create(self.store, kind='panel')

    def test_refuses_without_consent_or_on_other_studies(self):
        with self.assertRaisesRegex(ValueError, 'agreed'):
            self.fw.step(self.store, self.s, 'invite', 1, {'emails': self.ADDRESSES})
        main = pipeline.create(self.store)
        pipeline.prepare(self.store, main)
        with self.assertRaisesRegex(ValueError, 'email study'):
            self.fw.step(self.store, main, 'invite', 1, {'emails': self.ADDRESSES, 'consent': True})
        with self.assertRaises(ValueError) as e:
            self.fw.step(self.store, self.s, 'invite', 1, {'emails': ['ok@example.org', 'not-an-address'], 'consent': True})
        self.assertNotIn('not-an-address', str(e.exception), 'errors never echo what was typed')
        self.assertEqual(self.calls, [], 'nothing reached Flashpoint')

    def test_sends_once_and_stores_no_address(self):
        self.replies = [receipt({'status': 'needs_confirmation',
                                 'message': 'I will email a.person@example.org, b.person@example.org and c@example.edu.'}),
                        receipt({'sent': 3, 'status': 'sent'})]
        self.fw.step(self.store, self.s, 'invite', 1, {'emails': self.ADDRESSES, 'consent': True})
        tool, args = self.calls[0]
        self.assertEqual(tool, 'tool_survey')
        for a in ('a.person@example.org', 'b.person@example.org', 'c@example.edu'):
            self.assertIn(a, args['brief'])
        self.assertIn('flashpointopinions.com/', args['brief'])
        self.assertIn('not personalized', args['brief'])
        inv = self.fw.wave_state(self.s, 1)['invite']
        self.assertEqual((inv['count'], inv['state']), (3, 'awaiting_confirm'))

        self.fw.step(self.store, self.s, 'invite', 1, {'confirm': True})
        self.assertEqual(self.calls[1][1]['brief'], 'confirm')
        self.assertEqual(self.fw.wave_state(self.s, 1)['invite']['state'], 'sent')

        saved = json.dumps(self.store.get('residual', self.s['id']))
        self.assertNotIn('@example', saved, 'no address in the saved study, receipts or log')

        # the same people in another order: cached, not emailed again
        self.fw.step(self.store, self.s, 'invite', 1, {'emails': list(reversed(self.ADDRESSES)), 'consent': True})
        self.assertEqual(len(self.calls), 2)
        with self.assertRaisesRegex(ValueError, 'nobody is emailed twice'):
            self.fw.step(self.store, self.s, 'invite', 1, {'emails': ['d@example.org'], 'consent': True})

    def test_publish_confirm_rounds(self):
        url = 'https://flashpointopinions.com/6e656465-29b7-4273-8db8-217cb001aff1'
        self.replies = [receipt({'status': 'needs_confirmation'}), receipt({'status': 'needs_confirmation'}),
                        receipt({'status': 'active', 'public_url': url})]
        self.fw.wave_state(self.s, 1).pop('public_url')
        for rounds in (None, True, 2):
            self.fw.step(self.store, self.s, 'publish', 1, {'confirm': rounds} if rounds else {})
        briefs = [a['brief'] for _, a in self.calls]
        self.assertIn('public link only', briefs[0])
        self.assertTrue(briefs[1].startswith('Confirmed.') and 'no quotas' in briefs[1])
        self.assertEqual(briefs[2], 'confirm', 'a repeated ask gets the bare word Flashpoint asked for')
        self.assertEqual(set(self.fw.wave_state(self.s, 1)), {'survey_id', 'conversation_id', 'public_url'})
        self.assertEqual(self.fw.wave_state(self.s, 1)['public_url'], url)
        self.assertEqual(sorted(self.s['fieldwork']['receipts']), ['w1_publish', 'w1_publish_confirm', 'w1_publish_confirm2'])

    def test_needs_a_published_link_first(self):
        self.fw.wave_state(self.s, 1).pop('public_url')
        with self.assertRaisesRegex(ValueError, 'public_url'):
            self.fw.step(self.store, self.s, 'invite', 1, {'emails': self.ADDRESSES, 'consent': True})


if __name__ == '__main__':
    unittest.main()
