"""Configurable Policy-Based Priority Engine for CaseMatch Feature 5.

Computes P = w1*U + w2*A + w3*V + w4*C for discretionary ranking after
hard constraints (mandatory deadlines, judicial directions) are separated.
Includes an aging mechanism to prevent indefinite postponement of ordinary cases.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any

DEFAULT_WEIGHTS = {
    'w1_urgency': 0.35,
    'w2_age': 0.25,
    'w3_vulnerable': 0.25,
    'w4_court_policy': 0.15,
}

DEFAULT_AGING = {
    'enabled': True,
    'threshold_days': 90,
    'boost_per_30_days': 10,
    'max_age_score': 100,
}

DEFAULT_ENABLED = {
    'senior_citizen': True,
    'person_with_disability': True,
    'urgent_case': True,
    'custody_matter': True,
    'long_pending': True,
    'special_case': True,
}

DEFAULT_POINTS = {
    'senior_citizen': 75,
    'person_with_disability': 85,
    'urgent_case': 90,
    'custody_matter': 95,
    'long_pending': 70,
    'special_case': 85,
}


def _parse_date(val: str | None, fallback: date) -> date:
    if not val:
        return fallback
    try:
        return datetime.strptime(str(val)[:10], '%Y-%m-%d').date()
    except ValueError:
        return fallback


def evaluate_priorities(payload: dict[str, Any]) -> dict[str, Any]:
    ref_date = _parse_date(payload.get('reference_date'), date.today())
    policy = payload.get('policy') or {}

    raw_w = {**DEFAULT_WEIGHTS, **(policy.get('weights') or {})}
    w_sum = sum(max(0.0, float(raw_w[k])) for k in DEFAULT_WEIGHTS)
    if w_sum <= 0:
        w = dict(DEFAULT_WEIGHTS)
    else:
        w = {k: max(0.0, float(raw_w[k])) / w_sum for k in DEFAULT_WEIGHTS}

    aging = {**DEFAULT_AGING, **(policy.get('aging') or {})}
    enabled = {**DEFAULT_ENABLED, **(policy.get('enabled_categories') or {})}
    pts = {**DEFAULT_POINTS, **(policy.get('category_points') or {})}

    cases = payload.get('cases') or []
    evaluated = []

    for c in cases:
        profile = c.get('priority_profile') or {}
        filed_d = _parse_date(c.get('filed_date') or c.get('createdAt'), ref_date)
        age_days = max(0, (ref_date - filed_d).days)
        legacy_priority = str(c.get('priority') or 'Normal')

        # Verified flags
        is_senior = bool(profile.get('senior_citizen_verified')) or legacy_priority == 'Senior Citizen'
        is_disability = bool(profile.get('disability_verified')) or legacy_priority == 'Differently-Abled'
        is_urgent = bool(profile.get('statutory_urgency')) or legacy_priority == 'Emergency'
        is_custody = bool(profile.get('custody_matter'))
        is_special = bool(str(profile.get('special_direction_ref') or '').strip())
        is_long_pending = age_days >= int(aging['threshold_days'])

        categories = []
        if is_urgent and enabled['urgent_case']:
            categories.append('Urgent Case')
        if is_custody and enabled['custody_matter']:
            categories.append('Custody Matter')
        if is_senior and enabled['senior_citizen']:
            categories.append('Senior Citizen')
        if is_disability and enabled['person_with_disability']:
            categories.append('Person with Disability')
        if is_long_pending and enabled['long_pending']:
            categories.append('Long-Pending Case')
        if is_special and enabled['special_case']:
            categories.append('Special Case Direction')

        # U: Urgency score (0..100)
        u_score = 0.0
        if is_urgent and enabled['urgent_case']:
            u_score = max(u_score, float(pts['urgent_case']))
        if is_custody and enabled['custody_matter']:
            u_score = max(u_score, float(pts['custody_matter']))
        if c.get('statutory_deadline'):
            days_left = (_parse_date(c['statutory_deadline'], ref_date) - ref_date).days
            if days_left <= 7:
                u_score = max(u_score, 100.0)
            elif days_left <= 21:
                u_score = max(u_score, 75.0)
            else:
                u_score = max(u_score, 40.0)

        # A: Case age + aging mechanism (0..100)
        base_age = min(50.0, (age_days / max(1, int(aging['threshold_days']))) * 35.0)
        aging_boost = 0.0
        if aging.get('enabled') and age_days >= int(aging['threshold_days']):
            extra_periods = (age_days - int(aging['threshold_days'])) // 30 + 1
            aging_boost = extra_periods * float(aging['boost_per_30_days'])
            if enabled['long_pending']:
                aging_boost = max(aging_boost, float(pts['long_pending']) - base_age)
        a_score = min(float(aging['max_age_score']), round(base_age + aging_boost, 2))

        # V: Approved vulnerable-person priority (0..100)
        v_candidates = []
        if is_senior and enabled['senior_citizen']:
            v_candidates.append(float(pts['senior_citizen']))
        if is_disability and enabled['person_with_disability']:
            v_candidates.append(float(pts['person_with_disability']))
        v_score = max(v_candidates) if v_candidates else 0.0
        if len(v_candidates) > 1:
            v_score = min(100.0, v_score + 10.0)

        # C: Applicable court-policy priority (0..100)
        c_score = 0.0
        if is_special and enabled['special_case']:
            c_score = max(c_score, float(pts['special_case']))
        if profile.get('verified_by_court') and categories:
            c_score = min(100.0, max(c_score, 50.0))

        p_score = round(
            w['w1_urgency'] * u_score
            + w['w2_age'] * a_score
            + w['w3_vulnerable'] * v_score
            + w['w4_court_policy'] * c_score,
            2,
        )

        # Classification label
        if c.get('fixed_order_date') or c.get('statutory_deadline'):
            hard_gate = 'MANDATORY_CONSTRAINT'
        else:
            hard_gate = 'DISCRETIONARY_RANKING'

        if p_score >= 65:
            tier = 'HIGH_PRIORITY'
        elif p_score >= 30:
            tier = 'ELEVATED_PRIORITY'
        else:
            tier = 'STANDARD'

        # CP-SAT delay weight (1..5)
        cpsat_weight = max(1, min(5, 1 + int(round(p_score / 25.0))))

        evaluated.append({
            'case_id': str(c.get('case_id') or c.get('_id') or ''),
            'case_number': c.get('case_number') or '',
            'title': c.get('title') or '',
            'case_age_days': age_days,
            'categories': categories,
            'hard_gate': hard_gate,
            'tier': tier,
            'components': {
                'U': round(u_score, 2),
                'A': round(a_score, 2),
                'V': round(v_score, 2),
                'C': round(c_score, 2),
            },
            'aging_applied': bool(aging.get('enabled') and age_days >= int(aging['threshold_days'])),
            'priority_score': p_score,
            'cpsat_delay_weight': cpsat_weight,
            'accessibility_accommodations': profile.get('accessibility_accommodations') or '',
        })

    # Rank: mandatory constraint cases first, then descending P score, then oldest case age
    evaluated.sort(
        key=lambda x: (
            0 if x['hard_gate'] == 'MANDATORY_CONSTRAINT' else 1,
            -x['priority_score'],
            -x['case_age_days'],
        )
    )

    # Experimental baseline comparison: legacy 1-per-10 fixed quota simulation
    vulnerable_pool = [x['case_number'] or x['title'] for x in evaluated if any(k in x['categories'] for k in ('Senior Citizen', 'Person with Disability'))]
    ordinary_pool = [x['case_number'] or x['title'] for x in evaluated if (x['case_number'] or x['title']) not in vulnerable_pool]
    fixed_quota_order = []
    oi = 0
    vi = 0
    while oi < len(ordinary_pool) or vi < len(vulnerable_pool):
        for _ in range(10):
            if oi < len(ordinary_pool):
                fixed_quota_order.append(ordinary_pool[oi])
                oi += 1
        if vi < len(vulnerable_pool):
            fixed_quota_order.append(vulnerable_pool[vi])
            vi += 1

    return {
        'formula': 'P = w1*U + w2*A + w3*V + w4*C',
        'normalized_weights': {k: round(val, 4) for k, val in w.items()},
        'ranked_cases': evaluated,
        'experimental_fixed_quota_order': fixed_quota_order,
        'policy_disclosure': 'Configurable priority weights are experimental scheduling parameters, not official judicial policies. Mandatory deadlines and fixed judicial orders are enforced as hard constraints before ranking.',
    }
