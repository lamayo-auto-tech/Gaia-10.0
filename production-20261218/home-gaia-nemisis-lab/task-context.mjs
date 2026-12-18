/** Retrieve only an explicitly linked, approved and unchanged parent draft. */
export async function getApprovedParent(db, taskId) {
    const result = await db.query(
        "SELECT t.id AS task_id, p.id AS queue_id, p.parent_queue_id, p.agent, left(t.response, 2500) AS response FROM nemisis_lab.queue c JOIN nemisis_lab.queue p ON p.id=c.parent_queue_id JOIN nemisis_lab.tasks t ON t.id=p.result_id JOIN nemisis_lab.review_decisions r ON r.queue_id=p.id AND r.task_id=t.id WHERE c.id=$1 AND c.id<>p.id AND c.agent<>p.agent AND t.agent=p.agent AND p.status IN ('needs_review','completed') AND (c.opportunity_id IS NOT NULL OR c.incoming_message_id IS NOT NULL) AND p.opportunity_id IS NOT DISTINCT FROM c.opportunity_id AND p.incoming_message_id IS NOT DISTINCT FROM c.incoming_message_id AND r.decision='approved_draft' AND r.response_sha256=encode(sha256(convert_to(t.response,'UTF8')),'hex') AND t.review_flags='[\"Aprovacao humana pendente\"]'::jsonb LIMIT 1",
        [taskId]
    );
    return result.rows[0] || null;
}

/** Bounded, explicitly linked memory; never search unrelated tasks or unapproved drafts. */
export async function getApprovedContext(db, taskId) {
    const visited = new Set([taskId]);
    const memory = [];
    let current = taskId;
    let remaining = 2500;
    for (let depth = 0; depth < 3 && remaining > 0; depth++) {
        const parent = await getApprovedParent(db, current);
        if (!parent || !parent.queue_id || visited.has(parent.queue_id)) break;
        visited.add(parent.queue_id);
        if (typeof parent.response !== 'string' || !parent.response.trim()) break;
        const limit = Math.min(remaining, depth === 0 ? 1500 : 500);
        const chars = Array.from(parent.response);
        const draft = chars.slice(0, limit).join('');
        memory.push({agent: parent.agent, task_id: parent.task_id, draft,
            truncated: chars.length > limit});
        remaining -= Math.min(chars.length, limit);
        if (!parent.parent_queue_id || visited.has(parent.parent_queue_id)) break;
        current = parent.queue_id;
    }
    return memory;
}

/** Read only versioned project metadata from the existing restricted view. */
export async function getProjectContext(db, taskId) {
    const result = await db.query(`SELECT p.stage,p.brief_revision,p.brief_status,p.criteria_total::text,p.criteria_passed::text
FROM nemisis_lab.queue q
JOIN nemisis_lab.project_overview p ON p.opportunity_id=q.opportunity_id
WHERE q.id=$1 AND q.opportunity_id IS NOT NULL AND q.status='running'
LIMIT 2`, [taskId]);
    if (result.rows.length !== 1) return null;
    const p = result.rows[0];
    // PostgreSQL returns these count columns as canonical non-negative decimal text.
    // Do not coerce absent or malformed metadata to an apparently valid zero.
    const validCount = value => typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value);
    if (!validCount(p.criteria_total) || !validCount(p.criteria_passed)) return null;
    const total = Number(p.criteria_total), passed = Number(p.criteria_passed);
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(passed) ||
        total < 0 || passed < 0 || passed > total ||
        typeof p.stage !== 'string' || !/^[a-z_]{1,40}$/.test(p.stage) ||
        (p.brief_status !== null && (typeof p.brief_status !== 'string' || !/^[a-z_]{1,40}$/.test(p.brief_status))) ||
        (p.brief_revision !== null && (!Number.isSafeInteger(p.brief_revision) || p.brief_revision < 1))) return null;
    return {source:'project_overview', stage:p.stage, brief_revision:p.brief_revision,
        brief_status:p.brief_status, criteria_total:total, criteria_passed:passed};
}
