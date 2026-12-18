import pg from 'pg';
import {buildSupportHandoff} from './support-handoff.mjs';
const db=new pg.Client({host:'/var/run/postgresql',database:'gaia_nemisis',user:'ubuntu',connectionTimeoutMillis:5000});

let imported=0, skipped=0;
try {
 await db.connect();
 await db.query('BEGIN');
 await db.query('SELECT pg_advisory_xact_lock(8090,22)');
 const backlog=Number((await db.query("SELECT count(*) FROM nemisis_lab.support_triage s JOIN nemisis_lab.queue q ON q.id=s.queue_id WHERE q.status IN ('pending','running')")).rows[0].count);
 const max=Math.min(4,Math.max(0,10-backlog));
 const {rows}=await db.query("SELECT t.id,t.subject,t.description,t.locale,t.priority,v.project_title FROM nemisis_lab.support_tickets t LEFT JOIN nemisis_lab.support_overview v ON v.id=t.id WHERE t.status IN ('open','triage') AND NOT EXISTS (SELECT 1 FROM nemisis_lab.support_triage s WHERE s.ticket_id=t.id) ORDER BY CASE t.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,t.created_at LIMIT $1",[max]);
 for(const t of rows){
   const handoff=buildSupportHandoff(t);
   if (!handoff) {skipped++;continue;}
   const q=await db.query("INSERT INTO nemisis_lab.queue(agent,prompt,priority,locale) VALUES('SUPPORT',$1,$2,$3) RETURNING id",[handoff.prompt,handoff.priority,handoff.locale]);
   await db.query("INSERT INTO nemisis_lab.support_triage(ticket_id,queue_id) VALUES($1,$2)",[t.id,q.rows[0].id]);
   imported++;
 }
 await db.query('COMMIT');
 console.log(JSON.stringify({imported,skipped,backlog_before:backlog,external_contact:false}));
} catch(e){await db.query('ROLLBACK').catch(()=>{}); console.error(e.message); process.exitCode=1;} finally{await db.end();}
