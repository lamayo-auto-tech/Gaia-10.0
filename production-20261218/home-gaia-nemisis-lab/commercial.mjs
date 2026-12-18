import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
    host: '/var/run/postgresql',
    database: 'gaia_nemisis',
    user: 'ubuntu',
    max: 2,
    connectionTimeoutMillis: 5000,
    allowExitOnIdle: true
});

export async function getCommercial() {

    const [services, customers, opportunities] =
        await Promise.all([

        pool.query(`
            SELECT code, name, category,
                   description, price_cents,
                   delivery_days, enabled
            FROM nemisis_lab.services
            ORDER BY category, name
        `),

        pool.query(`
            SELECT COUNT(*)::int AS total
            FROM nemisis_lab.customers
        `),

        pool.query(`
            SELECT status, COUNT(*)::int AS total
            FROM nemisis_lab.opportunities
            GROUP BY status
            ORDER BY status
        `)

    ]);

    const communications = await pool.query(`
        SELECT
          count(*) FILTER (
            WHERE status='sent' AND mode='TEST'
          )::int AS total,
          count(*) FILTER (
            WHERE status='sent' AND mode<>'TEST'
          )::int AS non_test
        FROM nemisis_lab.communications
    `);

    const metrics = await pool.query(`
        SELECT
          count(*) FILTER (
            WHERE source='public_inbound_form'
          )::int AS inbound,
          count(*) FILTER (
            WHERE source='gmail_inbound_request'
          )::int AS gmail_inbound,
          count(*) FILTER (
            WHERE contact_authorized
            AND NOT do_not_contact
          )::int AS authorized
        FROM nemisis_lab.customers
    `);

    return {
        inbound_customers: metrics.rows[0].inbound,
        gmail_inbound_customers: metrics.rows[0].gmail_inbound,
        total_inbound_customers:
            metrics.rows[0].inbound +
            metrics.rows[0].gmail_inbound,
        authorized_contacts: metrics.rows[0].authorized,
        non_test_emails_sent: communications.rows[0].non_test,
        emails_sent: communications.rows[0].total,
        services: services.rows,
        customers: customers.rows[0].total,
        opportunities: opportunities.rows,
        enabled_services: services.rows.filter(
            service => service.enabled
        ).length
    };
}
