# Residual: methods, power and threats to validity

> **Proprietary.** Copyright (c) 2026 Noam Avivi. All rights reserved. Hackathon organizers and judges may view and run this solely to evaluate it; any other use needs a written license. See [LICENSE](../LICENSE).

Residual forecasts how a population will answer, seals the forecasts with SHA-256, pays real people through Flashpoint only where the forecasts look weakest, and reports the gap. This note says what the design can and cannot conclude, at what sample sizes, and why. It was written before any human answers were collected.

## 1. What Residual claims

**Primary claim (wave 1):** across the questions it asked, the sealed AI forecast is (or is not) systematically off from what people answered, and by how many points once sampling noise is removed.

**Secondary claims:**
- Which single questions the AI missed.
- Whether the agent's choice of where to spend was better than chance.
- Whether the AI under-predicts "Not sure."
- Whether the lessons from wave 1 improve the held-out forecasts in wave 2.

**Not claimed:**
- That the AI is wrong in general. Results describe the questions asked.
- That Prolific respondents are a probability sample of Massachusetts.
- Any single-question finding smaller than the detectable gap in §4.

## 2. Design

| Element | What it does | Why |
| --- | --- | --- |
| Three forecast variants (forecaster, synthetic panel, reversed options) | Disagreement between them is one input to "where might I be wrong". | LLM survey answers carry strong option-order and label bias; reversing the order exposes it (Dominguez-Olmedo, Hardt & Mendler-Dünner, NeurIPS 2024). |
| SHA-256 seal of all forecasts before fieldwork | Forecasts cannot be changed after answers arrive. | Prospective, preregistered validation is the standard that retrospective "the AI matched the survey" studies fail (Hullman, Broska, Sun & Shaw, 2026; preregistered prospective validation, arXiv 2611.31532). |
| Sealed analysis plan per wave (`plan_wN`) | Fixes the primary and secondary tests, audit questions and labels before answers. | Prevents choosing the test after seeing the data. |
| Buy / hold out / control / skip | Spends on questions with high forecast uncertainty and variant disagreement. Holds 6 back for the learning test. Keeps 2 controls where the AI should be right. | Spending labels where a model is unsure is the core idea of active statistical inference (Zrnic & Candès, ICML 2024). |
| **Random audits** (4 of the skipped questions, chosen by `random.Random(int(baseline_sha256, 16))`) | Tests the agent's own judgement: if it knows where it is wrong, error on bought questions exceeds error on audits. | A deterministic "buy the top 10" design cannot show the allocation beats chance. The seed comes from the seal, so nobody could pick the audits after the fact. |
| **Demographics** (age band, gender, education; asked last) | Lets the opt-in sample be compared with, and raked to, Census margins. | Opt-in panels are not probability samples; see §5. |
| Belief questions with an "out of 100, how many agree?" follow-up | Measures private opinion against perceived norm, the classic pluralistic-ignorance gap. | Misperceived norms are large and policy-relevant (Bursztyn, González & Yanagizawa-Drott, AER 2020). Own answer plus prediction of others is also the input to the "surprisingly popular" method (Prelec, Seung & McCoy, Nature 2017). |

## 3. Statistics

All code is in `residual/stats.py` and is covered by tests in `tests/test_residual.py`.

- **Joint test (primary).** Under H0 every sealed forecast equals the population share of its key answer. The statistic is Σ nᵢ(p̂ᵢ − aᵢ)² / (aᵢ(1 − aᵢ)), compared with χ² on k degrees of freedom. This has far more power than any single question.
- **Noise-corrected error (primary).** The raw gap between a forecast and a small sample overstates AI error, because E[(p̂ − a)²] = (p − a)² + p(1 − p)/n. Residual reports √mean[(p̂ − a)² − p̂(1 − p̂)/(n − 1)], which is unbiased for the mean squared error, beside the raw gap and the gap that noise alone would produce.
  - Example: with 40 people per question, a *perfect* forecast still shows a raw average gap of about 6 points.
- **Single questions (secondary).** Exact two-sided binomial tests against the sealed forecast, with Benjamini–Hochberg false-discovery control at q = 0.10 across the wave. "Confidently wrong" means significant, a gap of 10 points or more, and the three forecast variants agreeing within 6 points.
- **Allocation check (secondary).** Noise-corrected error on bought questions versus on random audits plus controls. With 4 audits this is directional, not confirmatory.
- **"Not sure" (secondary, pre-specified).** Mean human-minus-AI share of "Not sure," with a sign test. Pew (2026) found people chose "not sure" about four times as often as AI respondents.
- **Learning (wave 2, exploratory).** Both forecasts are scored against the same answers, so the noise term cancels in the paired difference: E[(b − p̂)² − (r − p̂)²] = (b − p)² − (r − p)². Residual reports that gain and a sign test. With 6 held-out questions it cannot show learning reliably and is labeled exploratory.
- **Null test.** Rehearsal answers are drawn from the AI's own forecast, so a correct pipeline must report no misses. On the stored rehearsal (50 simulated answers, 12 questions), the results are:
  - joint test p = 0.28;
  - noise-corrected error 3.7 points, against a raw 5.8;
  - zero single-question misses;
  - learning sign test p = 0.22, reported as not yet reliable.

### 3a. Correction, Dec 2 2026 (before any answers): the same people answer every question

The joint χ² above assumes the questions are independent. They are not: everyone answers every question, and attitudes about AI move together. `scripts/room_validation.py` checks every test on the room design (30 people, the six sealed forecasts, a shared latent factor with correlation ρ between a person's answers; 4,000 simulated rooms per row, seed 20261203). Each cell is the share of rooms where the test calls the AI wrong:

| Scenario | Joint χ² (old primary) | BH q=.10, any | Holm α=.05, any | Bet average ≥ $20 | Any single bet ≥ $20 (old slide) | Any single bet ≥ $120 |
| --- | --- | --- | --- | --- | --- | --- |
| AI right, ρ = 0 | 5.2 | 6.6 | 2.5 | 1.5 | **12.3** | 1.5 |
| AI right, ρ = .6 | 7.7 | 6.1 | 2.9 | 1.5 | **11.3** | 1.4 |
| AI right, ρ = .9 | **10.5** | 5.8 | 3.0 | 1.8 | **10.0** | 1.4 |
| M02 is really 65% | 56.0 | 68.8 | 66.9 | 34.5 | 63.8 | 34.5 |
| M02 is really 80% | 97.4 | 99.3 | 99.1 | 91.5 | 98.1 | 91.5 |
| M01–M04 all +15 pts | 63.3 | 57.0 | 43.4 | 21.1 | 50.8 | 20.3 |

What changed, in code and in the sealed plans:

- **New plans** (`analysis_spec` in `pipeline.py`): surveys read once at the close use **Holm** (valid under any dependence, the most powerful valid option here). Rooms watched live use **testing by betting** (the average of per-question bets reaching $20 is valid with a check after every answer, as long as people answer independently of one another).
- **A single question** is called a miss only when the sealed test rejects it. With betting that means its own bet reaching k × $20 (e-Bonferroni). The room slide used to say "past $20, the AI is wrong, 95% confidence" per question, which false-alarmed in about 12% of rooms where the AI was right.
- **Not rejected is "no clear miss"**, never "AI right". With 30 people a single question can only catch a gap of about 25 points.
- **The room study (`77bb5483915f`)** keeps its sealed forecasts and original plan. A sealed amendment, `plan_w1_a1`, records the reason, names the hash of `plan_w1`, and switches the primary to betting, with no weighting (a convenience sample of the people present). It was sealed with zero answers, no public link and no payment.
- **The joint χ²** is still reported, labeled as assuming independent questions.
- **Cost of honesty:** betting has less power than the χ² (34.5% vs 56% when one question is off by 26 points). That is the price of being allowed to watch live.

## 4. Power: what each sample size can show

These are detectable gaps at 80% power and α = 0.05, at a 50% share (the worst case). k is the number of scored questions in the wave: 16 after adding the audits.

| People | 95% interval per question | Single question detects | All 16 together detect an average gap of |
| --- | --- | --- | --- |
| 40 | ±15.5 pts | 22 pts | 8.7 pts |
| 60 | ±12.7 pts | 18 pts | 7.1 pts |
| 80 | ±11.0 pts | 16 pts | 6.1 pts |
| 100 | ±9.8 pts | 14 pts | 5.5 pts |

**Reading this:** Pew's 2026 study found AI respondents off by about 12 points on average across nearly 300 questions. At 40 people or more, the joint test can detect a gap of that size, but single questions cannot, unless the miss is large.

**Consequence:** the edition must print single-question stories only when they pass the test. The headline result is the joint estimate. The study page shows this table, by sample size, before anyone pays.

## 5. Threats to validity and what is done about them

1. **Opt-in panel, not a probability sample.**
   - *Risk:* Prolific's Massachusetts pool (about 1,691 eligible) is younger, more educated and more online than the state, so the gap mixes AI error with panel selection. Opt-in samples also carry measurement error that weighting does not fix (Pew methods work, 2024). Prolific does score well on data quality against other platforms.
   - *Mitigation:* collect demographics, and report results both unweighted and raked to ACS age × gender × education margins, with Kish effective sample size. Raking is planned, not yet implemented; it needs the demographic answers first.
   - *Option:* seal a second forecast for "Massachusetts adults who take paid online surveys" before fielding, to separate AI error from panel selection.
2. **AI agents posing as respondents.**
   - *Risk:* an autonomous agent passed 99.8% of standard attention checks (Westwood, PNAS 2025). A study of AI against people that is contaminated by AI is the worst possible failure. Prevalence appears low in practice: under 1% of about 4,800 responses in a 2026 Prolific-funded study.
   - *Mitigation:* keep Flashpoint's bot screening (Research Defender, about $0.05 per complete) and Prolific's own checks. ReDem quality scoring is optional.
3. **LLM homogenization.**
   - *Risk:* synthetic samples match aggregate opinion but understate variance and differ in regressions (Bisbee et al., Political Analysis 2024). They are also less politically diverse and rarely say "not sure" (Pew 2026).
   - *Mitigation:* the "homogenized" question zone and the "Not sure" check target exactly this.
4. **Selection of bought questions.**
   - *Risk:* results on bought questions describe those questions only.
   - *Mitigation:* the random audits give an unbiased look at the rest. A fully design-unbiased estimate of AI error across all 28 questions would need inclusion probabilities, as in active statistical inference. That is the natural next version.
5. **Unincentivized guesses about others.**
   - *Risk:* "out of 100" guesses are noisy and anchored; the economics literature pays for accuracy.
   - *Mitigation:* report medians alongside means. A Prolific accuracy bonus is possible if budget allows.
6. **Small number of questions for learning.**
   - *Risk:* six held-out questions cannot establish learning.
   - *Mitigation:* the result is labeled exploratory, as above.

## 6. How this relates to existing work

- **Prediction-powered inference** (Angelopoulos, Bates, Fannjiang, Jordan & Zrnic, Science 2023) and the **mixed subjects design** (Broska, Howes & van Loon, Sociological Methods & Research 2025) combine cheap model predictions with a smaller gold-standard human sample to get valid estimates. In PPI terms, Residual's "residual" is the rectifier: the measured bias of the model on human-labelled cases.
- **Active statistical inference** (Zrnic & Candès 2024) chooses which cases to label by model uncertainty. Residual applies that idea to *which survey questions* deserve paid human answers.
- What Residual adds is the closed loop around these ideas:
  - an agent that designs the questions from today's news;
  - seals its predictions;
  - spends its own wallet on people over x402;
  - re-forecasts, re-seals and publishes;
  - and treats the human answer as the scarce, priced resource.

## 7. Budget and sample size

Costs are estimated from Flashpoint's Prolific quote ($95 panel for 50 completes of a 4-minute survey, plus $2.62 of bot screening). Panel cost scales with survey length. The revised wave 1 is about 5½ minutes: 16 questions, 3 guess-of-others follow-ups and 3 demographic items.

| Plan | People | Estimated cost |
| --- | --- | --- |
| Wave 1 minimum | 40 | about $110 |
| Wave 1 recommended | 60 | about $166 |
| Wave 2 (held-out and drilldowns, about 3½ minutes) | 40 | about $78 |
| ReDem quality scoring, optional | | +$0.38 per person |

The next Flashpoint quote, not these estimates, sets the actual price.

## 8. Methods borrowed from other fields (added before fieldwork)

| Gap | Method | Source field | What Residual does with it |
| --- | --- | --- | --- |
| Live demo with a small, growing sample | **Testing by betting**: a skeptic stakes $1 against each sealed forecast; wealth is a test martingale, so by Ville's inequality it reaches $20 with at most 5% probability *at any moment*. | Game-theoretic probability (Shafer 2021; Ramdas, Grünwald, Vovk & Shafer 2023; Waudby-Smith & Ramdas 2024) | The room reveal shows "$1 bet against the sealed AI is now $X" after each question, valid however long we watch and whenever we stop. Uses a uniform-mixture likelihood ratio; the overall meter is the average of the per-question bets. In 4,000 simulated runs with the AI exactly right and the meter checked after every answer for 60 answers, the bettor reached $20 in 2.75% of runs. |
| The biggest misses look bigger than they are | **Empirical Bayes shrinkage / Tweedie's formula**: noisy extremes are pulled toward zero by their noise relative to the spread of real errors. | Statistics (Efron 2011; James–Stein) | Each result carries `gap_shrunk_pp`; the wave reports the typical miss τ. Headlines should use shrunk gaps. |
| Does the agent know what it doesn't know? | **Calibrated self-knowledge**: whether a model's confidence predicts its errors. | Machine learning (Kadavath et al. 2022, Anthropic) | Spearman correlation between the agent's own allocation score and the realized (shrunk) error, with a permutation p-value, over bought, audit and control questions. |
| Who reads people better? | **Wisdom of crowds** against the machine. | Psychology and forecasting (Galton; Prelec, Seung & McCoy 2017; Vul & Pashler 2008 on the "crowd within", which also describes the three forecast variants) | For belief questions, the room's own average guess of the room is scored against the sealed AI on the same answers. |
| Tiny samples, opt-in respondents | **Social-circle questions**: ask about the people you know, not only yourself. | Survey methodology (Galesic et al. 2018, Nature Human Behaviour) | Planned: reword the guess-of-others item to "Of the 10 adults you talk to most, how many would agree?" Each respondent then reports on a network, which reaches people who don't take polls. |
| Sealing as a norm | **Blind analysis**: the answer stays hidden until the analysis is frozen. | Particle physics (Klein & Roodman 2005) | The seal and the sealed analysis plan are a blind analysis for survey research. |
| Where to spend humans | **Rectification difficulty and the square-root allocation rule** | LLM-augmented surveys (Ye & Yoganarasimhan 2026) | Closest prior work. Residual's buy/skip choice is the binary version of their continuous rule. They also find difficulty stable across waves, which supports learning between waves. Next version: allocate respondents per question, not just questions. |
| Subscriber growth (Eagle) | What makes people pay for local news | Journalism research (Media Insight Project, *Paths to Subscription*, 2018) | About 60% of recent subscribers cite access to local news as a precondition; in their own words, feeling connected to their community. A section built from what only locals know, with readers as sources, targets exactly that. |

References for this section:
- Shafer, G. (2021). [Testing by betting](https://ideas.repec.org/a/bla/jorssa/v184y2021i2p407-431.html). *JRSS A*, 184(2), 407–431.
- Ramdas, A., Grünwald, P., Vovk, V., & Shafer, G. (2023). [Game-theoretic statistics and safe anytime-valid inference](https://arxiv.org/abs/2210.01948). *Statistical Science*.
- Waudby-Smith, I., & Ramdas, A. (2024). [Estimating means of bounded random variables by betting](https://arxiv.org/abs/2010.09686). *JRSS B*, 86(1).
- Efron, B. (2011). Tweedie's formula and selection bias. *JASA*, 106(496), 1602–1614.
- Kadavath, S., et al. (2022). [Language models (mostly) know what they know](https://arxiv.org/abs/2207.05221). arXiv.
- Galesic, M., Bruine de Bruin, W., Dumas, M., Kapteyn, A., Darling, J. E., & Meijer, E. (2018). [Asking about social circles improves election predictions](https://ideas.repec.org/a/nat/nathum/v2y2018i3d10.1038_s41562-018-0302-y.html). *Nature Human Behaviour*, 2, 187–193.
- Vul, E., & Pashler, H. (2008). Measuring the crowd within. *Psychological Science*, 19, 645–647.
- Klein, J. R., & Roodman, A. (2005). [Blind analysis in nuclear and particle physics](https://www.annualreviews.org/doi/10.1146/annurev.nucl.55.090704.151521). *Annu. Rev. Nucl. Part. Sci.*, 55, 141–163.
- Ye, Z., & Yoganarasimhan, H. (2026). [Rectification difficulty and optimal sample allocation in LLM-augmented surveys](https://arxiv.org/abs/2604.17267). arXiv.
- Media Insight Project (2018). [Paths to subscription](https://americanpressinstitute.org/publications/reports/survey-research/paths-to-subscription).

## References

- Angelopoulos, A. N., Bates, S., Fannjiang, C., Jordan, M. I., & Zrnic, T. (2023). [Prediction-powered inference](https://arxiv.org/abs/2301.09633). *Science*, 382, 669–674.
- Bisbee, J., Clinton, J. D., Dorff, C., Kenkel, B., & Larson, J. M. (2024). [Synthetic replacements for human survey data? The perils of large language models](https://www.cambridge.org/core/product/B92267DC26195C7F36E63EA04A47D2FE). *Political Analysis*, 32, 401–416.
- Broska, D., Howes, M., & van Loon, A. (2025). [The mixed subjects design: Treating large language models as potentially informative observations](https://ideas.repec.org/a/sae/somere/v54y2025i3p1074-1109.html). *Sociological Methods & Research*, 54(3).
- Bursztyn, L., González, A. L., & Yanagizawa-Drott, D. (2020). [Misperceived social norms: Women working outside the home in Saudi Arabia](https://www.aeaweb.org/doi/10.1257/aer.20180975). *American Economic Review*, 110(10), 2997–3029.
- Dominguez-Olmedo, R., Hardt, M., & Mendler-Dünner, C. (2024). [Questioning the survey responses of large language models](https://arxiv.org/abs/2306.07951). NeurIPS.
- Hullman, J., Broska, D., Sun, H., & Shaw, A. (2026). [This human study did not involve human subjects: Validating LLM simulations as behavioral evidence](https://arxiv.org/pdf/2602.15785.pdf). arXiv.
- Pew Research Center (2026, September 30). [Can AI stand in for human survey-takers? Not really](https://www.pewresearch.org/data-labs/2026/09/30/can-ai-stand-in-for-human-survey-takers-not-really/); [How well synthetic samples replicate public opinion](https://www.pewresearch.org/data-labs/2026/09/30/how-well-synthetic-samples-replicate-public-opinion/).
- Prelec, D., Seung, H. S., & McCoy, J. (2017). [A solution to the single-question crowd wisdom problem](https://news.mit.edu/2017/algorithm-better-wisdom-crowds-0125). *Nature*, 541, 532–535.
- Westwood, S. J. (2025). The potential existential threat of large language models to online survey research. *PNAS*. [Coverage](https://fas.dartmouth.edu/news/2026/04/sean-westwood-wins-pnas-prize-ai-polling-study); [counter-evidence on prevalence](https://retractionwatch.com/2026/04/30/are-ai-chatbots-infiltrating-online-survey-data-not-yet-says-new-study/).
- Zrnic, T., & Candès, E. J. (2024). [Active statistical inference](https://proceedings.mlr.press/v235/zrnic24a.html). ICML, PMLR 235.
- [Can LLM-simulated respondents pre-test survey questions? Evidence from preregistered prospective validation](https://arxiv.org/pdf/2611.31532) (2026). arXiv.
- Prolific data-quality comparison: [PMC8480459](https://pmc.ncbi.nlm.nih.gov/articles/PMC8480459).
