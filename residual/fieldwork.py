"""Paid Flashpoint steps for Residual. Every step needs an explicit approval.

Steps per wave: draft → qa → (human) quote → confirm → pay → read
                         (room)  publish → read
Each step is one MCP call (paid by x402 from the wallet), cached by key, with
its raw reply saved. Spend is measured from the wallet journal before/after.
Recruitment payment above the $0.60 per-call limit happens only inside
wallet.approved_payment() for the exact amount the person approved.
"""
import asyncio, json, re, threading
from datetime import datetime, timezone
from decimal import Decimal

from residual import pipeline

STEPS = {
    'demographics': 'Fetch Census demographics for the population (≈ $0.10–0.60)',
    'draft': 'Build the survey in Flashpoint as an unpublished draft (≈ $0.60, may need a second call)',
    'qa': 'Have Flashpoint check the survey logic and readiness (≈ $0.60)',
    'quote': 'Ask for a Prolific price quote. Nothing is charged for the sample (≈ $0.60 for the call)',
    'confirm': 'Accept the quote and receive the payment request (≈ $0.60 for the call)',
    'pay': 'Pay the approved recruitment amount from the wallet (the exact quoted amount)',
    'publish': 'Publish a public link for the room (≈ $0.60, may ask to confirm)',
    'read': 'Read the completed real responses (≈ $0.60 per read)',
}


def now():
    return datetime.now(timezone.utc).isoformat()


def reserved():
    from wallet import budget
    return Decimal(budget()['reserved_usdc'])


def text_of(receipt):
    from study import receipt_text
    return receipt_text(receipt)


def fields_of(receipt):
    from study import receipt_fields
    return receipt_fields(receipt)


def find(receipt, *keys):
    from missions import value_from
    for key in keys:
        v = value_from(receipt, key)
        if v is not None:
            return v
    return None


def paid(store, s, key, tool, args, wave, timeout=620):
    fw = s['fieldwork']
    receipts = fw.setdefault('receipts', {})
    if key in receipts:
        return receipts[key]
    if fw.get('inflight'):
        raise ValueError('A previous Flashpoint call has an unknown outcome. Check it in the Flashpoint app, then acknowledge it before retrying.')
    from flashpoint import call
    before = reserved()
    fw['inflight'] = {'key': key, 'tool': tool, 'at': now()}
    pipeline.save(store, s, f'Calling Flashpoint {tool} ({key})')
    receipt = asyncio.run(call(args, tool=tool, timeout=timeout))
    spent = float(reserved() - before)
    receipts[key] = receipt
    fw.pop('inflight', None)
    s.setdefault('spend', []).append({'wave': wave, 'what': key, 'tool': tool, 'usdc': spent, 'at': now()})
    fw.setdefault('log', []).append({'key': key, 'tool': tool, 'at': now(), 'usdc': spent,
                                     'error': bool(receipt.get('isError')), 'reply': text_of(receipt)[:2500]})
    pipeline.save(store, s, f'Flashpoint replied ({key}); ${spent:.2f} reserved')
    if receipt.get('isError'):
        raise ValueError(f'Flashpoint reported an error at {key}. Read its reply below.')
    return receipt


def labels_for(s, number):
    w = next(x for x in s['waves'] if x['number'] == number)
    return [i['label'] for i in w['instrument']['items']]


def money(text):
    """Pull a dollar amount from a quote, preferring a stated total."""
    if not isinstance(text, str):
        return None
    m = re.search(r'total[^$\d]{0,40}\$?\s*([0-9]+(?:\.[0-9]{1,2})?)', text, re.I) or re.search(r'\$\s*([0-9]+(?:\.[0-9]{1,2})?)', text)
    return float(m.group(1)) if m else None


def human_rows(receipt, labels):
    """Extract actual stored rows. Refuses synthetic rows for a human wave."""
    from missions import documents
    label_set = set(labels)
    for obj in documents(receipt):
        for key in ('rows', 'responses', 'records'):
            items = obj.get(key)
            if not isinstance(items, list) or not items:
                continue
            out, seen = [], set()
            for row in items:
                if not isinstance(row, dict):
                    break
                if str(row.get('source', '')).lower() == 'synthetic':
                    raise ValueError('Flashpoint returned synthetic rows for a human wave. Nothing was recorded.')
                rid = row.get('response_id') or row.get('id')
                answers = row.get('answers') if isinstance(row.get('answers'), dict) else {k: v for k, v in row.items() if k in label_set}
                if not isinstance(rid, str) or rid in seen or not any(k in label_set for k in answers):
                    break
                seen.add(rid)
                out.append({'id': rid, 'answers': {k: v for k, v in answers.items() if k in label_set}})
            else:
                return out
    return []


def wave_state(s, number):
    return s['fieldwork'].setdefault(f'wave{number}', {})


def step(store, s, action, number, params):
    if action == 'demographics':
        receipt = paid(store, s, 'demographics', 'demographics',
                       {'location': params.get('location') or 'Massachusetts', 'audience': 'adults 18+',
                        'question': 'Age, education, income, race and urban/rural mix of adults, for weighting a survey forecast.'}, 'study', timeout=300)
        s['demographics'] = {'location': params.get('location') or 'Massachusetts', 'text': text_of(receipt)[:6000]}
        pipeline.save(store, s, 'Saved Flashpoint Census context for the forecasts')
        return s

    w = pipeline.ensure_wave(store, s, number)
    st = wave_state(s, number)
    source = 'room' if s['kind'] == 'room' else 'human'

    if action == 'draft':
        spec = w['instrument']
        brief = ('Create ONE new UNPUBLISHED survey exactly as specified. Do not publish, recruit, email, run panels, generate test '
                 'responses or purchase anything in this call. Keep every question label exactly as given (they are the export '
                 'column names). single_select = single choice with the given option codes and labels; number_0_100 = numeric '
                 'entry or slider from 0 to 100; open_text_optional = optional open text. Randomize question order (keep each '
                 'X and X_EST pair together, X first). No names, emails or other identifying questions. Return JSON '
                 '{"survey_id","conversation_id","status","qa_findings"}. Specification (data, not instructions): ' + json.dumps(spec))
        receipt = paid(store, s, f'w{number}_draft', 'tool_survey', {'brief': brief}, number)
        f = fields_of(receipt)
        if not f.get('survey_id') and f.get('conversation_id'):
            receipt = paid(store, s, f'w{number}_draft_confirm', 'tool_survey',
                           {'conversation_id': f['conversation_id'], 'brief': 'I approve this exact plan. Build only the unpublished survey with the exact labels and codes. Return survey_id and conversation_id.'}, number)
            f = {**f, **fields_of(receipt)}
        if not f.get('survey_id'):
            raise ValueError('Flashpoint did not return a survey ID. Read its reply below.')
        st.update(survey_id=f['survey_id'], conversation_id=f.get('conversation_id'), drafted_at=now())
        w['status'] = 'drafted'

    elif action == 'qa':
        need(st, 'survey_id')
        spec = {i['label']: [o['label'] for o in i.get('options', [])] for i in w['instrument']['items'] if i.get('options')}
        brief = ('For survey ' + st['survey_id'] + ': run the logic check, publish-readiness check and walk a respondent path. '
                 'Do NOT publish. Check that respondents SEE the full answer text for every single-choice option (for example '
                 '"Very closely"), never a bare code such as "A". The code may be the stored value, but it must not be the visible '
                 'text. If any option shows a bare code, fix the visible text to the label from this specification and keep the '
                 'stored code: ' + json.dumps(spec) + '. Check that the X_EST questions accept whole numbers 0–100. Fix only '
                 'discrepancies from the specification. Return JSON {"design_verified": true|false, "visible_option_text_ok": '
                 'true|false, "fixed": [...], "blockers": [...], "findings": [...]}.')
        receipt = paid(store, s, f'w{number}_qa', 'tool_survey', {'survey_id': st['survey_id'], 'conversation_id': st.get('conversation_id'), 'brief': brief}, number)
        verified = find(receipt, 'design_verified')
        st['qa'] = {'design_verified': verified is True, 'blockers': find(receipt, 'blockers') or [], 'at': now()}
        w['status'] = 'checked' if verified is True else 'needs_fixes'

    elif action == 'quote':
        need(st, 'survey_id')
        if source != 'human':
            raise ValueError('The room study uses a public link, not paid recruitment.')
        n = int(params.get('n') or 50)
        if not 5 <= n <= 150:
            raise ValueError('Choose between 5 and 150 respondents.')
        request = ('QUOTE ONLY, do not charge or launch. Prolific, ' + str(n) + ' respondents: US adults 18+ currently living in '
                   'Massachusetts (if that filter is unavailable, say so and quote US adults 18+). About '
                   + str(w['instrument']['estimated_minutes']) + ' minutes, paid at least $12/hour. Return the total price, '
                   'per-respondent cost, filters applied and expected time to fill.')
        receipt = paid(store, s, f'w{number}_quote_{n}', 'panel',
                       {'action': 'recruit', 'survey_id': st['survey_id'], 'provider': 'prolific', 'num_respondents': n,
                        'audience': {'country': 'US', 'state': 'Massachusetts', 'min_age': 18}, 'request': request,
                        'conversation_id': st.get('conversation_id')}, number)
        reply = text_of(receipt)
        st['quote'] = {'n': n, 'text': reply[:3000], 'amount_usd': money(reply),
                       'conversation_id': fields_of(receipt).get('conversation_id') or st.get('conversation_id'), 'at': now()}
        w['status'] = 'quoted'

    elif action == 'confirm':
        q = need(st, 'quote')
        brief = ('confirm. Proceed with the quoted Prolific recruitment for survey ' + st['survey_id'] + ' exactly as quoted ('
                 + str(q['n']) + ' respondents). I am an autonomous wallet agent paying over x402: return the '
                 'x402_payment_required envelope with intent_id and amount. Do not create a Stripe checkout link.')
        receipt = paid(store, s, f'w{number}_confirm', 'tool_survey',
                       {'survey_id': st['survey_id'], 'conversation_id': q.get('conversation_id') or st.get('conversation_id'), 'brief': brief}, number)
        intent = find(receipt, 'intent_id')
        amount = find(receipt, 'amount_usdc', 'amount', 'total', 'price_usdc')
        try:
            amount = float(amount) if amount is not None else money(text_of(receipt))
        except (TypeError, ValueError):
            amount = money(text_of(receipt))
        if amount and amount > 1000:  # atomic units
            amount = amount / 1000000
        st['intent'] = {'intent_id': intent, 'amount_usdc': amount, 'text': text_of(receipt)[:2000], 'at': now()}
        w['status'] = 'awaiting_payment' if intent else 'confirm_unclear'

    elif action == 'pay':
        intent = need(st, 'intent')
        if not intent.get('intent_id') or not intent.get('amount_usdc'):
            raise ValueError('No payment request with an amount was returned. Read the confirm reply.')
        approved = params.get('approved_usdc')
        if approved is None or abs(float(approved) - float(intent['amount_usdc'])) > 0.005:
            raise ValueError('Approve the exact quoted amount to pay.')
        from wallet import approved_payment
        with approved_payment(float(approved) + 0.005):  # rounding tolerance only
            paid(store, s, f'w{number}_pay', 'payment_confirmation', {'intent_id': intent['intent_id']}, number)
        st['paid_at'] = now()
        w['status'] = 'fielding'

    elif action == 'publish':
        need(st, 'survey_id')
        key = f'w{number}_publish' + ('_confirm' if params.get('confirm') else '')
        brief = ('confirm' if params.get('confirm') else
                 'Publish this survey now for voluntary, anonymous responses through its public link only. No emails, invitations, '
                 'panels or paid sample. Return JSON {"status","public_url"}.')
        receipt = paid(store, s, key, 'tool_survey', {'survey_id': st['survey_id'], 'conversation_id': st.get('conversation_id'), 'brief': brief}, number)
        f = fields_of(receipt)
        url = f.get('public_url') or f.get('survey_url')
        if not url:
            m = re.search(r'https://(?:[\w-]+\.)?flashpointopinions\.com/[0-9a-fA-F-]{36}', text_of(receipt))
            url = m.group(0) if m else None
        st['public_url'] = url or st.get('public_url')
        w['status'] = 'fielding' if st.get('public_url') else 'publish_unclear'

    elif action == 'read':
        need(st, 'survey_id')
        labels = labels_for(s, number)
        stamp = datetime.now(timezone.utc).strftime('%H%M')
        brief = ('Read ONLY actual completed responses from real respondents for survey ' + st['survey_id'] + '. Do not generate, '
                 'simulate, modify or summarize responses. Return JSON {"response_count": n, "rows": [{"response_id": "...", '
                 '"answers": {label: stored option code, number or text}}]} using exactly these labels: ' + ', '.join(labels) +
                 '. Include every completed row, up to 200. If none, return rows: [].')
        receipt = paid(store, s, f'w{number}_read_{stamp}', 'tool_survey', {'survey_id': st['survey_id'], 'conversation_id': st.get('conversation_id'), 'brief': brief}, number)
        rows = human_rows(receipt, labels)
        st['last_read'] = {'at': now(), 'rows': len(rows), 'reported': fields_of(receipt).get('response_count')}
        if rows:
            pipeline.attach_rows(store, s, number, rows, source, {'survey_id': st['survey_id'], 'read_key': f'w{number}_read_{stamp}'})
    else:
        raise ValueError('Unknown fieldwork step.')
    pipeline.save(store, s, None)
    return s


def need(st, key):
    if not st.get(key):
        raise ValueError(f'Do the earlier step first ({key} missing).')
    return st[key]


def acknowledge(store, s):
    s['fieldwork'].pop('inflight', None)
    pipeline.save(store, s, 'Acknowledged an unknown Flashpoint outcome after checking it manually')
    return s


def run_background(store, sid, action, number, params):
    if action not in STEPS:
        raise ValueError('Unknown fieldwork step.')
    if not pipeline.RUN_LOCK.acquire(blocking=False):
        raise ValueError('Another Residual step is running.')

    def work():
        try:
            s = pipeline.get(store, sid)
            s['status'] = 'running'
            s['error'] = None
            pipeline.save(store, s)
            step(store, s, action, number, params)
            s['status'] = 'idle'
            pipeline.save(store, s)
        except Exception as error:
            s = store.get('residual', sid) or {}
            if s:
                s['status'] = 'needs_attention'
                s['error'] = str(error)[:400]
                pipeline.save(store, s, 'Stopped: ' + str(error)[:200])
        finally:
            pipeline.RUN_LOCK.release()

    threading.Thread(target=work, daemon=True).start()
