/* Portable decision memo. Pure formatter; no model calls or external requests. */
(function (root) {
  'use strict';
  const md = value => String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/[\\`*_[\]<>#!|]/g, '\\$&');
  function sourceLink(source) {
    let url;
    try {
      const parsed = new URL(source.url);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw Error();
      url = parsed.href.replace(/[()<>]/g, ch => '%' + ch.charCodeAt(0).toString(16).toUpperCase());
    } catch { return md(source.title) + ' (source URL unavailable)'; }
    return '[' + md(source.title) + '](' + url + ')';
  }
  function decisionBrief(workspace) {
    const run = workspace.current || workspace.adaptive;
    if (!run) throw Error('Run or open a discovery first.');
    const baseline = workspace.other || workspace.baseline;
    const draft = workspace.draft || workspace.experiment;
    const analysis = workspace.analysis;
    const receipt = workspace.receipt;
    const study = workspace.study;
    const rehearsal = workspace.rehearsal;
    const plan = draft?.plan;
    const replay = run.mode === 'curated replay';
    const provenance = analysis?.provenance;
    const realReported = provenance === 'human_reported';
    const lines = [
      '# Sideways — decision brief', '',
      '> ' + (replay ? 'AUTHORED REHEARSAL: curated sources, graph and hypotheses. Not a live discovery or independent performance benchmark.' : 'LIVE RESEARCH: search excerpts and model audits. Sources still require independent review.'), '',
      '## The question', '', md(run.question), '',
      '## What is actually demonstrated', '',
      '- Research: ' + (replay ? 'curated replay' : 'live excerpts') + '; ' + md(run.used) + ' budget units used.',
      '- Experiment: ' + (plan ? 'preregistered draft, not proof of a completed study.' : 'not yet designed.'),
      '- Flashpoint: ' + (receipt ? (receipt.isError ? 'provider tool error saved; no draft creation established.' : 'provider response saved; inspect survey ID, draft status and randomization separately.') : 'no provider receipt; handoff has not been verified.'),
      '- Results: ' + (analysis ? (realReported ? 'human counts manually reported; source and study design are not authenticated by Sideways.' : 'rehearsal only (' + md(provenance) + '); no human demand conclusion.') : 'no results analyzed.'), '',
      '## Hypothesis and reasons to doubt it', ''
    ];
    const ideas = run.ideas || [];
    const selected = plan ? ideas.filter(idea => idea.title === plan.title) : ideas.filter(idea => idea.status !== 'counterevidence');
    for (const idea of selected) {
      lines.push('### ' + md(idea.title), '', md(idea.claim), '', 'Evidence IDs: ' + (idea.evidence_ids || []).map(md).join(', '), '', 'Unresolved: ' + md(idea.risk), '');
      if (idea.audit) lines.push('Excerpt audit: ' + md(idea.audit.verdict) + ' — ' + md(idea.audit.reason), '');
    }
    if (!selected.length) lines.push('No cited hypothesis selected.', '');
    for (const idea of ideas.filter(idea => idea.status === 'counterevidence')) lines.push('**Counterevidence — ' + md(idea.title) + ':** ' + md(idea.claim) + ' [' + (idea.evidence_ids || []).map(md).join(', ') + ']', '');
    if (baseline) {
      lines.push('## Same-budget comparison', '', '| Metric | Direct-only | Sideways |', '| --- | ---: | ---: |');
      for (const [key, value] of Object.entries(run.metrics || {})) lines.push('| ' + md(key.replaceAll('_', ' ')) + ' | ' + md(baseline.metrics?.[key] ?? '—') + ' | ' + md(value) + ' |');
      lines.push('', replay ? 'This authored case demonstrates a route difference, not general superiority.' : 'Compare actual token usage as well as equal search/model-call caps. This single run is not a generalization study.', '');
    }
    if (plan) {
      lines.push('## The experiment', '', '**' + md(plan.title) + '** · ID ' + md(plan.experiment_id), '',
        '- Audience: ' + md(plan.audience), '- A / Control: ' + md(plan.variants.A), '- B / Treatment: ' + md(plan.variants.B),
        '- Primary outcome: ' + md(plan.primary_metric), '- Target: ' + md(plan.target_per_arm) + ' participants per arm.',
        '- Baseline: ' + (plan.baseline_rate * 100).toFixed(1) + '%. Minimum worthwhile lift: ' + (plan.minimum_lift * 100).toFixed(1) + ' percentage points.', '',
        'Decision rule: ' + md(plan.decision_rule), '', 'Study design: ' + md(plan.design), '');
    }
    if (study?.history?.length) {
      lines.push('## Flashpoint fieldwork', '',
        '- Survey: ' + md(study.survey_id || 'not returned'),
        '- Stage: ' + md(study.phase || 'unknown'),
        '- Completed responses reported by provider: ' + md(study.response_count ?? study.total_responses ?? 'not checked'),
        '- Instrument QA: ' + (study.design_verified === true ? 'provider reports verified; inspect the retained QA receipt.' : 'not verified.'),
        '- Waves retained: ' + md((study.previous_waves?.length || 0) + 1), '',
        'Fieldwork receipts are retained separately. A published instrument is not evidence of demand. Pilot responses remain exploratory.', '');
      if (study.followup_rationale) lines.push('Follow-up rationale: ' + md(study.followup_rationale), '');
    }
    if (rehearsal) {
      lines.push('## Solo rehearsal - synthetic data', '',
        'The following answers were generated locally for fictional personas. They are not human responses or Flashpoint panel observations and cannot establish demand.', '',
        '- Fictional A opt-ins: ' + md(rehearsal.counts.A.yes) + '/' + md(rehearsal.counts.A.n),
        '- Fictional B opt-ins: ' + md(rehearsal.counts.B.yes) + '/' + md(rehearsal.counts.B.n),
        '- Proposed next question: ' + md(rehearsal.followup?.question || 'not prepared'),
        '- Unpublished rehearsal draft: ' + md(rehearsal.draft?.survey_id || 'not confirmed'), '');
    }
    lines.push('## What changed — and what has not', '');
    if (analysis) {
      lines.push('**Provenance: ' + md(provenance) + '**', '', realReported ? md(analysis.decision) : 'Rehearsal only. These results cannot establish human demand or validate the market hypothesis.', '');
      for (const arm of ['A', 'B']) { const row = analysis.counts[arm]; lines.push('- ' + arm + ': ' + md(row.yes) + '/' + md(row.n) + ' opt-ins (' + (100 * row.yes / row.n).toFixed(1) + '%).'); }
      lines.push('- Estimated lift: ' + (100 * analysis.absolute_lift).toFixed(1) + ' percentage points.', '- 95% interval: ' + analysis.ci95.map(x => (100 * x).toFixed(1)).join(' to ') + ' percentage points.', '',
        'Source / collection note: ' + md(analysis.source_note || 'No source note supplied.'), '', 'Next investigation: ' + md(analysis.next_research), '', md(analysis.limitations), '');
    } else lines.push('The opportunity is unvalidated. Collect and inspect evidence before making a demand claim.', '');
    lines.push('## Evidence ledger', '');
    for (const source of run.evidence || []) lines.push('- **' + md(source.id) + '** · ' + sourceLink(source) + ' · ' + md(source.kind) + ' / ' + md(source.domain));
    lines.push('', '## Research limits', '', md(run.limits), '', 'Generated locally from the saved discovery. No model call is used to write this brief.', '');
    return lines.join('\n');
  }
  root.SidewaysBrief = { decisionBrief };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SidewaysBrief;
})(typeof globalThis !== 'undefined' ? globalThis : this);
