import pg from 'pg';

const { Client } = pg;

const db = new Client({
    host: '/var/run/postgresql',
    database: 'gaia_nemisis',
    user: 'ubuntu',
    connectionTimeoutMillis: 5000
});

async function demo() {

    await db.query('BEGIN');

    await db.query(
        'SELECT pg_advisory_xact_lock(8090, 9)'
    );

    const existing = await db.query(`
        SELECT id
        FROM nemisis_lab.customers
        WHERE source = $1
    `, ['NEMISIS_DEMO_001']);

    if (existing.rows.length) {
        await db.query('ROLLBACK');
        console.log('Oportunidade de teste ja cadastrada.');
        return;
    }

    const customer = await db.query(`
        INSERT INTO nemisis_lab.customers
        (name, company, source)
        VALUES ($1, $2, $3)
        RETURNING id
    `, [
        'Cliente ficticio',
        'Empresa de contabilidade ficticia',
        'NEMISIS_DEMO_001'
    ]);

    const service = await db.query(`
        SELECT id FROM nemisis_lab.services
        WHERE code = 'SITE'
    `);

    if (!service.rows.length) {
        throw new Error('Servico nao encontrado');
    }

    const opportunity = await db.query(`
        INSERT INTO nemisis_lab.opportunities
        (customer_id, service_id, title, description)
        VALUES ($1, $2, $3, $4)
        RETURNING id
    `, [
        customer.rows[0].id,
        service.rows[0].id,
        'Site institucional - TESTE',
        'Empresa ficticia solicita um site profissional.'
    ]);

    const task = await db.query(`
        INSERT INTO nemisis_lab.queue
        (agent, prompt, priority)
        VALUES ($1, $2, $3)
        RETURNING id
    `, [
        'HUNTER',
        'Analise a oportunidade ficticia de uma empresa de contabilidade que solicita um site institucional. Identifique requisitos e perguntas necessarias. O servico ainda nao foi homologado.',
        7
    ]);

    await db.query('COMMIT');

    console.log(JSON.stringify({
        customer_id: customer.rows[0].id,
        opportunity_id: opportunity.rows[0].id,
        task_id: task.rows[0].id,
        mode: 'TESTE',
        contact_authorized: false
    }, null, 2));

    console.log('OPORTUNIDADE REGISTRADA');
}

try {
    await db.connect();
    await demo();
} catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await db.end();
}
