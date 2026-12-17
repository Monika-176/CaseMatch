"""Constraint-aware hearing scheduling engine using Google OR-Tools CP-SAT.

Implements hard constraints (leave, holidays, statutory deadlines, fixed orders,
procedural intervals, court capacity, unavailable dates/sessions) and soft
constraints with weighted optimization: 5*D + 3*P + 2*W + 4*R.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any
from ortools.sat.python import cp_model

SESSION_TIMES = {
    'MORNING': '10:30 AM',
    'AFTERNOON': '02:30 PM',
}
SESSIONS = ['MORNING', 'AFTERNOON']
WEIGHTS = {'D': 5, 'P': 3, 'W': 2, 'R': 4}


def _parse_date(val: str) -> date:
    return datetime.strptime(val[:10], '%Y-%m-%d').date()


def _fmt_date(d: date) -> str:
    return d.isoformat()


def session_from_time(start_time: str | None) -> str:
    t = (start_time or '').strip().upper()
    if any(k in t for k in ('PM', '14:', '15:', '16:', '02:', '03:', '04:')):
        if not t.startswith('12:'):
            return 'AFTERNOON'
    return 'MORNING'


def time_for_session(session: str, custom_time: str | None = None) -> str:
    if custom_time and custom_time.strip():
        return custom_time.strip()
    return SESSION_TIMES.get(session, '10:30 AM')


def validate_edits(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate proposed or manually edited hearings against hard and soft constraints."""
    prefs = payload.get('preferences') or {}
    working_days = set(prefs.get('working_days', [0, 1, 2, 3, 4]))
    preferred_days = set(prefs.get('preferred_days', [0, 1, 2, 3, 4]))
    preferred_sessions = set(prefs.get('preferred_sessions', SESSIONS))
    max_per_day = int(prefs.get('max_hearings_per_day', 4))
    max_per_session = int(prefs.get('max_hearings_per_session', 2))

    leave_dates = set(payload.get('leave_dates') or [])
    holidays = set(payload.get('court_holidays') or [])
    unavail_dates = set(prefs.get('unavailable_dates') or [])
    unavail_sessions = {
        (x.get('date'), x.get('session'))
        for x in (prefs.get('unavailable_sessions') or [])
        if x.get('date') and x.get('session')
    }

    existing = payload.get('existing_hearings') or []
    edits = payload.get('edits') or []
    editing_ids = {str(e.get('hearing_id')) for e in edits if e.get('hearing_id')}

    # Count baseline confirmed hearings excluding ones being modified
    day_counts: dict[str, int] = {}
    slot_counts: dict[tuple[str, str], int] = {}
    case_days: dict[tuple[str, str], int] = {}
    for h in existing:
        if str(h.get('hearing_id') or '') in editing_ids:
            continue
        if h.get('status') not in (None, 'Scheduled'):
            continue
        d = (h.get('scheduled_date') or '')[:10]
        if not d:
            continue
        sess = h.get('session') or session_from_time(h.get('start_time'))
        day_counts[d] = day_counts.get(d, 0) + 1
        slot_counts[(d, sess)] = slot_counts.get((d, sess), 0) + 1
        if h.get('case_id'):
            case_days[(str(h['case_id']), d)] = case_days.get((str(h['case_id']), d), 0) + 1

    results = []
    valid = True
    for item in edits:
        d_str = (item.get('scheduled_date') or '')[:10]
        sess = item.get('session') or session_from_time(item.get('start_time'))
        conflicts = []
        warnings = []
        try:
            d_obj = _parse_date(d_str)
        except ValueError:
            conflicts.append('Invalid hearing date format (expected YYYY-MM-DD)')
            results.append({'item_id': item.get('item_id') or item.get('hearing_id') or item.get('case_id'), 'valid': False, 'conflicts': conflicts, 'warnings': warnings})
            valid = False
            continue

        if d_obj.weekday() not in working_days:
            conflicts.append(f'{d_str} is outside configured court working days')
        if d_str in leave_dates:
            conflicts.append(f'{d_str} falls on approved/recorded judicial leave')
        if d_str in holidays:
            conflicts.append(f'{d_str} is a court holiday')
        if d_str in unavail_dates:
            conflicts.append(f'{d_str} is marked unavailable by the judge')
        if (d_str, sess) in unavail_sessions:
            conflicts.append(f'{sess} session on {d_str} is marked unavailable')

        if item.get('earliest_date') and d_str < item['earliest_date'][:10]:
            conflicts.append(f'Violates required procedural interval (earliest allowed: {item["earliest_date"][:10]})')
        if item.get('statutory_deadline') and d_str > item['statutory_deadline'][:10]:
            conflicts.append(f'Exceeds statutory deadline ({item["statutory_deadline"][:10]})')
        if item.get('fixed_order_date') and d_str != item['fixed_order_date'][:10]:
            conflicts.append(f'Violates fixed judicial order date ({item["fixed_order_date"][:10]})')

        day_counts[d_str] = day_counts.get(d_str, 0) + 1
        slot_counts[(d_str, sess)] = slot_counts.get((d_str, sess), 0) + 1
        if day_counts[d_str] > max_per_day:
            conflicts.append(f'Exceeds daily court capacity ({day_counts[d_str]}/{max_per_day}) on {d_str}')
        if slot_counts[(d_str, sess)] > max_per_session:
            conflicts.append(f'Exceeds {sess} session capacity ({slot_counts[(d_str, sess)]}/{max_per_session}) on {d_str}')

        cid = str(item.get('case_id') or '')
        if cid:
            case_days[(cid, d_str)] = case_days.get((cid, d_str), 0) + 1
            if case_days[(cid, d_str)] > 1:
                conflicts.append(f'Case already has another hearing scheduled on {d_str}')

        if sess not in preferred_sessions:
            warnings.append(f'{sess} is outside preferred hearing sessions')
        if d_obj.weekday() not in preferred_days:
            warnings.append(f'{d_obj.strftime("%A")} is outside preferred working days')

        if conflicts:
            valid = False
        results.append({
            'item_id': item.get('item_id') or item.get('hearing_id') or item.get('case_id'),
            'scheduled_date': d_str,
            'session': sess,
            'valid': len(conflicts) == 0,
            'conflicts': conflicts,
            'warnings': warnings,
        })

    return {'valid': valid, 'items': results}


def optimize_schedule(payload: dict[str, Any]) -> dict[str, Any]:
    """Solve hearing schedule optimization with Google OR-Tools CP-SAT."""
    start_date = _parse_date(payload.get('horizon_start') or _fmt_date(date.today()))
    horizon_days = max(1, min(60, int(payload.get('horizon_days', 28))))

    prefs = payload.get('preferences') or {}
    working_days = set(prefs.get('working_days', [0, 1, 2, 3, 4]))
    preferred_days = set(prefs.get('preferred_days', [0, 1, 2, 3, 4]))
    preferred_sessions = set(prefs.get('preferred_sessions', SESSIONS))
    max_per_day = max(1, int(prefs.get('max_hearings_per_day', 4)))
    max_per_session = max(1, int(prefs.get('max_hearings_per_session', 2)))

    leave_dates = set(payload.get('leave_dates') or [])
    holidays = set(payload.get('court_holidays') or [])
    unavail_dates = set(prefs.get('unavailable_dates') or [])
    unavail_sessions = {
        (x.get('date'), x.get('session'))
        for x in (prefs.get('unavailable_sessions') or [])
        if x.get('date') and x.get('session')
    }

    tasks = payload.get('tasks') or []
    if not tasks:
        return {
            'status': 'OPTIMAL',
            'formula': '5D + 3P + 2W + 4R',
            'weights': WEIGHTS,
            'proposed': [],
            'flagged': [],
            'costs': {'D': 0, 'P': 0, 'W': 0, 'R': 0, 'total': 0},
        }

    dates = [start_date + timedelta(days=i) for i in range(horizon_days)]
    date_strs = [_fmt_date(d) for d in dates]
    date_index = {ds: i for i, ds in enumerate(date_strs)}

    # Pre-calculate baseline confirmed hearings that remain fixed
    moving_hearing_ids = {str(t.get('hearing_id')) for t in tasks if t.get('hearing_id')}
    existing_day_load = [0] * horizon_days
    existing_slot_load = [[0, 0] for _ in range(horizon_days)]
    existing_case_days: set[tuple[str, int]] = set()

    for h in (payload.get('existing_hearings') or []):
        if str(h.get('hearing_id') or '') in moving_hearing_ids:
            continue
        if h.get('status') not in (None, 'Scheduled'):
            continue
        ds = (h.get('scheduled_date') or '')[:10]
        if ds not in date_index:
            continue
        di = date_index[ds]
        si = 1 if (h.get('session') or session_from_time(h.get('start_time'))) == 'AFTERNOON' else 0
        existing_day_load[di] += 1
        existing_slot_load[di][si] += 1
        if h.get('case_id'):
            existing_case_days.add((str(h['case_id']), di))

    def day_allowed(di: int) -> bool:
        ds = date_strs[di]
        if dates[di].weekday() not in working_days:
            return False
        if ds in leave_dates or ds in holidays or ds in unavail_dates:
            return False
        return True

    def slot_allowed(di: int, si: int) -> bool:
        if not day_allowed(di):
            return False
        if (date_strs[di], SESSIONS[si]) in unavail_sessions:
            return False
        if existing_day_load[di] >= max_per_day:
            return False
        if existing_slot_load[di][si] >= max_per_session:
            return False
        return True

    # Pre-screen tasks for impossible hard constraints (e.g., fixed order on leave/holiday)
    flagged: list[dict[str, Any]] = []
    solvable_tasks: list[dict[str, Any]] = []

    for t in tasks:
        cid = str(t.get('case_id') or '')
        earliest_d = _parse_date(t['earliest_date'][:10]) if t.get('earliest_date') else start_date
        deadline_d = _parse_date(t['statutory_deadline'][:10]) if t.get('statutory_deadline') else dates[-1]
        fixed_d = _parse_date(t['fixed_order_date'][:10]) if t.get('fixed_order_date') else None

        reasons = []
        valid_slots = []
        for di in range(horizon_days):
            d_obj = dates[di]
            if d_obj < earliest_d or d_obj > deadline_d:
                continue
            if fixed_d is not None and d_obj != fixed_d:
                continue
            if cid and (cid, di) in existing_case_days:
                continue
            for si in (0, 1):
                if slot_allowed(di, si):
                    valid_slots.append((di, si))

        if not valid_slots:
            if fixed_d is not None:
                reasons.append(f'Fixed judicial order date {_fmt_date(fixed_d)} is unavailable (leave/holiday/capacity/horizon)')
            elif deadline_d < earliest_d:
                reasons.append('Statutory deadline precedes required procedural interval')
            else:
                reasons.append('No feasible working slot before statutory deadline within court capacity')
            flagged.append({
                'task_id': t.get('task_id') or t.get('hearing_id') or cid,
                'case_id': cid,
                'case_number': t.get('case_number'),
                'title': t.get('title'),
                'hearing_id': t.get('hearing_id'),
                'original_date': t.get('original_date'),
                'reason': '; '.join(reasons),
                'human_review_required': True,
            })
        else:
            solvable_tasks.append({**t, '_valid_slots': valid_slots, '_earliest_d': earliest_d})

    if not solvable_tasks:
        return {
            'status': 'INFEASIBLE' if flagged else 'OPTIMAL',
            'formula': '5D + 3P + 2W + 4R',
            'weights': WEIGHTS,
            'proposed': [],
            'flagged': flagged,
            'costs': {'D': 0, 'P': 0, 'W': 0, 'R': 0, 'total': 0},
        }

    model = cp_model.CpModel()
    x: dict[tuple[int, int, int], cp_model.IntVar] = {}
    for ti, t in enumerate(solvable_tasks):
        vars_for_task = []
        for di, si in t['_valid_slots']:
            v = model.NewBoolVar(f'x_{ti}_{di}_{si}')
            x[(ti, di, si)] = v
            vars_for_task.append(v)
        # Soft-fallback slack so one infeasible capacity collision doesn't collapse other tasks
        unscheduled = model.NewBoolVar(f'unsched_{ti}')
        t['_unsched'] = unscheduled
        model.Add(sum(vars_for_task) + unscheduled == 1)

    # Court capacity hard constraints (day & session)
    day_loads = []
    active_days = [di for di in range(horizon_days) if day_allowed(di)]
    for di in range(horizon_days):
        assigned_day = [x[(ti, di, si)] for ti in range(len(solvable_tasks)) for si in (0, 1) if (ti, di, si) in x]
        load_var = model.NewIntVar(0, max_per_day, f'load_d_{di}')
        model.Add(load_var == existing_day_load[di] + sum(assigned_day))
        day_loads.append(load_var)
        for si in (0, 1):
            assigned_slot = [x[(ti, di, si)] for ti in range(len(solvable_tasks)) if (ti, di, si) in x]
            if assigned_slot:
                model.Add(existing_slot_load[di][si] + sum(assigned_slot) <= max_per_session)

    # Same case cannot be scheduled twice on the same day among solvable tasks
    case_groups: dict[str, list[int]] = {}
    for ti, t in enumerate(solvable_tasks):
        cid = str(t.get('case_id') or '')
        if cid:
            case_groups.setdefault(cid, []).append(ti)
    for cid, tis in case_groups.items():
        if len(tis) > 1:
            for di in range(horizon_days):
                same_day = [x[(ti, di, si)] for ti in tis for si in (0, 1) if (ti, di, si) in x]
                if len(same_day) > 1:
                    model.Add(sum(same_day) <= 1)

    # Cost terms: 5D + 3P + 2W + 4R
    d_terms = []
    p_terms = []
    r_terms = []
    unsched_terms = []

    for ti, t in enumerate(solvable_tasks):
        unsched_terms.append(t['_unsched'])
        urgency = (t.get('urgency') or t.get('priority') or 'Normal').lower()
        base_mult = 2 if any(k in urgency for k in ('emerg', 'urgent', 'high', 'senior', 'differently')) else 1
        urg_mult = max(base_mult, min(5, int(t.get('priority_weight') or base_mult)))
        earliest_idx = max(0, (t['_earliest_d'] - start_date).days)

        orig_idx = None
        if t.get('original_date'):
            try:
                orig_idx = (_parse_date(t['original_date'][:10]) - start_date).days
            except ValueError:
                orig_idx = None
        orig_sess = t.get('original_session')

        for di, si in t['_valid_slots']:
            v = x[(ti, di, si)]
            delay = max(0, di - earliest_idx) * urg_mult
            if delay:
                d_terms.append(delay * v)

            pref_pen = 0
            if SESSIONS[si] not in preferred_sessions:
                pref_pen += 1
            if dates[di].weekday() not in preferred_days:
                pref_pen += 1
            if pref_pen:
                p_terms.append(pref_pen * v)

            if orig_idx is not None:
                disrupt = abs(di - orig_idx) + (1 if (orig_sess and SESSIONS[si] != orig_sess) else 0)
                if disrupt:
                    r_terms.append(disrupt * v)

    d_cost = model.NewIntVar(0, 100000, 'D_cost')
    p_cost = model.NewIntVar(0, 100000, 'P_cost')
    r_cost = model.NewIntVar(0, 100000, 'R_cost')
    model.Add(d_cost == sum(d_terms))
    model.Add(p_cost == sum(p_terms))
    model.Add(r_cost == sum(r_terms))

    # W: workload imbalance across active working days (max_load - min_load)
    w_cost = model.NewIntVar(0, max_per_day, 'W_cost')
    if active_days:
        max_l = model.NewIntVar(0, max_per_day, 'max_day_load')
        min_l = model.NewIntVar(0, max_per_day, 'min_day_load')
        model.AddMaxEquality(max_l, [day_loads[di] for di in active_days])
        model.AddMinEquality(min_l, [day_loads[di] for di in active_days])
        model.Add(w_cost == max_l - min_l)
    else:
        model.Add(w_cost == 0)

    model.Minimize(
        100000 * sum(unsched_terms)
        + WEIGHTS['D'] * d_cost
        + WEIGHTS['P'] * p_cost
        + WEIGHTS['W'] * w_cost
        + WEIGHTS['R'] * r_cost
    )

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5.0
    status = solver.Solve(model)
    status_name = solver.StatusName(status)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        for t in solvable_tasks:
            flagged.append({
                'task_id': t.get('task_id') or t.get('hearing_id') or str(t.get('case_id') or ''),
                'case_id': str(t.get('case_id') or ''),
                'case_number': t.get('case_number'),
                'title': t.get('title'),
                'hearing_id': t.get('hearing_id'),
                'original_date': t.get('original_date'),
                'reason': f'Solver status {status_name}: no feasible allocation within horizon',
                'human_review_required': True,
            })
        return {
            'status': status_name,
            'formula': '5D + 3P + 2W + 4R',
            'weights': WEIGHTS,
            'proposed': [],
            'flagged': flagged,
            'costs': {'D': 0, 'P': 0, 'W': 0, 'R': 0, 'total': 0},
        }

    proposed = []
    for ti, t in enumerate(solvable_tasks):
        if solver.Value(t['_unsched']) == 1:
            flagged.append({
                'task_id': t.get('task_id') or t.get('hearing_id') or str(t.get('case_id') or ''),
                'case_id': str(t.get('case_id') or ''),
                'case_number': t.get('case_number'),
                'title': t.get('title'),
                'hearing_id': t.get('hearing_id'),
                'original_date': t.get('original_date'),
                'reason': 'Insufficient court capacity before deadline; requires human review',
                'human_review_required': True,
            })
            continue
        for di, si in t['_valid_slots']:
            if solver.Value(x[(ti, di, si)]) == 1:
                ds = date_strs[di]
                sess = SESSIONS[si]
                orig = (t.get('original_date') or '')[:10] or None
                action = 'RESCHEDULED' if (orig and (orig != ds or (t.get('original_session') and t.get('original_session') != sess))) else ('UNCHANGED' if orig == ds else 'PROPOSED')
                proposed.append({
                    'task_id': t.get('task_id') or t.get('hearing_id') or str(t.get('case_id') or ''),
                    'case_id': str(t.get('case_id') or ''),
                    'case_number': t.get('case_number'),
                    'title': t.get('title'),
                    'hearing_id': t.get('hearing_id'),
                    'stage': t.get('stage') or 'Hearing',
                    'urgency': t.get('urgency') or t.get('priority') or 'Normal',
                    'scheduled_date': ds,
                    'session': sess,
                    'start_time': time_for_session(sess),
                    'original_date': orig,
                    'original_session': t.get('original_session'),
                    'earliest_date': _fmt_date(t['_earliest_d']),
                    'statutory_deadline': t.get('statutory_deadline'),
                    'fixed_order_date': t.get('fixed_order_date'),
                    'action': action,
                    'preference_matched': (sess in preferred_sessions and dates[di].weekday() in preferred_days),
                })
                break

    d_val = int(solver.Value(d_cost))
    p_val = int(solver.Value(p_cost))
    w_val = int(solver.Value(w_cost))
    r_val = int(solver.Value(r_cost))
    total_val = WEIGHTS['D'] * d_val + WEIGHTS['P'] * p_val + WEIGHTS['W'] * w_val + WEIGHTS['R'] * r_val

    return {
        'status': 'PARTIAL' if flagged else status_name,
        'formula': '5D + 3P + 2W + 4R',
        'weights': WEIGHTS,
        'proposed': proposed,
        'flagged': flagged,
        'costs': {'D': d_val, 'P': p_val, 'W': w_val, 'R': r_val, 'total': total_val},
    }
