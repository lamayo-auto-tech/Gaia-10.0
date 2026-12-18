import { classifyReview } from './review-triage.mjs';
import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
    host: '/var/run/postgresql',
    database: 'gaia_nemisis',
    user: 'ubuntu',
    max: 2,
    connectionTimeoutMillis: 5000
});

export async function saveTask(agent, prompt, response, review) {
    const result = await pool.query(
        `INSERT INTO nemisis_lab.tasks
         (agent, prompt, response, status, review_flags)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         RETURNING id`,
        [agent, prompt, response, review.status, JSON.stringify(review.flags)]
    );

    return result.rows[0].id;
}

export async function getHistory() {
    const result = await pool.query(
        `SELECT id, agent, prompt, response,
                status, review_flags, created_at
         FROM nemisis_lab.tasks
         ORDER BY created_at DESC
         LIMIT 20`
    );

    return result.rows;
}

export async function getOperations() {
    const result = await pool.query(
        "SELECT 'queue' AS source, 'total' AS state, count(*)::int AS total FROM nemisis_lab.queue UNION ALL SELECT 'queue', status, count(*)::int FROM nemisis_lab.queue GROUP BY status UNION ALL SELECT 'tasks', 'total', count(*)::int FROM nemisis_lab.tasks UNION ALL SELECT 'tasks', status, count(*)::int FROM nemisis_lab.tasks GROUP BY status UNION ALL SELECT 'decisions', 'total', count(*)::int FROM nemisis_lab.review_decisions UNION ALL SELECT 'decisions', decision, count(*)::int FROM nemisis_lab.review_decisions GROUP BY decision UNION ALL SELECT source,state,total FROM nemisis_lab.project_operational_counts ORDER BY 1,2"
    );
    const review = await pool.query(`
        SELECT agent, count(*)::int AS total,
               min(created_at) AS oldest_at,
               max(priority)::int AS highest_priority
        FROM nemisis_lab.queue q
        WHERE status = 'needs_review'
          AND NOT EXISTS (
            SELECT 1
            FROM nemisis_lab.review_decisions d
            JOIN nemisis_lab.tasks t ON t.id = d.task_id
            WHERE d.queue_id = q.id
              AND d.task_id = q.result_id
              AND d.response_sha256 =
                encode(sha256(convert_to(t.response,'UTF8')),'hex')
          )
        GROUP BY agent
        ORDER BY min(created_at), agent
    `);
    return {counts: result.rows, review_by_agent: review.rows, checked_at: new Date().toISOString()};
}

// Read-only review worklist. Do not include message bodies, addresses or draft text.
export async function getReviewWorklist() {
    const result = await pool.query(`
        WITH eligible AS (
            SELECT DISTINCT v.queue_id, v.task_id
            FROM nemisis_lab.review_candidates v
            WHERE v.decision IS NULL
        )
        SELECT q.id AS queue_id, e.task_id, q.agent,
               q.priority, q.created_at, t.review_flags,
               count(*) OVER ()::int AS eligible_total
        FROM eligible e
        JOIN nemisis_lab.queue q ON q.id=e.queue_id AND q.result_id=e.task_id
        JOIN nemisis_lab.tasks t ON t.id=e.task_id
        ORDER BY q.priority DESC, q.created_at ASC, q.id
        LIMIT 100
    `);
    const total = result.rows[0]?.eligible_total ?? 0;
    return {total, items:result.rows.map(({eligible_total,review_flags,...item})=>({...item,triage:classifyReview(item.agent,review_flags)})), checked_at:new Date().toISOString()};
}
