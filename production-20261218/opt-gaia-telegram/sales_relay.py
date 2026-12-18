#!/usr/bin/python3
import base64,json,os,pathlib,re,sqlite3,subprocess,tempfile,time,unicodedata,uuid,sys
DB=pathlib.Path("/var/lib/gaia-telegram/inbox.sqlite3")
NAMESPACE=uuid.UUID("b798d6e1-482c-4de0-a7fb-0a8a874541c1")
SERVICES={"Site","Landing page","Loja virtual","Sistema personalizado","E-book","PDF","Planilha","Design","Automação","Redação"}
TAGS={"guia educativo","captação","divulgação","vendas","treinamento","catálogo","conteúdo interno"}
WINDOWS={"flexível","urgente, confirmar data","período informado, confirmar data","data a confirmar"}
def item(i,raw):
    if type(i) is not int or i<0 or not isinstance(raw,str) or len(raw)>450:return None
    try:d=json.loads(raw)
    except ValueError:return None
    if not isinstance(d,dict) or set(d)!={"service","goal_tags","deadline_window"}:return None
    service,tags,deadline=d["service"],d["goal_tags"],d["deadline_window"]
    if not isinstance(service,str) or service not in SERVICES or not isinstance(tags,list) or len(tags)>7 or not all(isinstance(t,str) and t in TAGS for t in tags):return None
    if not isinstance(deadline,str) or (deadline not in WINDOWS and not re.fullmatch(r"(?:[0-3]?\d/[01]?\d(?:/20\d{2})?|20\d{2}-[01]\d-[0-3]\d)",deadline)):return None
    prompt=("TELEGRAM GAIA | RASCUNHO INTERNO. Qualifique o serviço e formule até três perguntas faltantes. "
            "Não envie mensagens, não emita proposta final, não confirme preço, prazo, disponibilidade ou pagamento. "
            "Responda em português. Resumo estruturado e não identificável: "+json.dumps(d,ensure_ascii=False))
    return {"id":str(uuid.uuid5(NAMESPACE,"telegram-quote-"+str(i))),"prompt":prompt}
def followup_item(i,answer,service="Site"):
    if type(i) is not int or i<0 or not isinstance(answer,str) or len(answer)>100:return None
    plain="".join(c for c in unicodedata.normalize("NFD",answer.casefold()) if not unicodedata.combining(c)).strip(" .!?")
    if service=="E-book":
        if re.fullmatch(r"(?:eu )?(?:ja )?tenho (?:o )?texto|texto pronto|texto fornecido",plain):
            variant="e-book com texto fornecido pelo solicitante"
        elif re.fullmatch(r"(?:eu )?preciso de redacao|redacao|criar (?:o )?texto|nao tenho texto",plain):
            variant="e-book que pode precisar de redação, avaliar extensão e escopo"
        else:return None
    elif re.fullmatch(r"(?:uma )?(?:vitrine|vitrine online|site vitrine|sem carrinho|vitrine, sem carrinho)",plain):
        variant="site de apresentação sem carrinho"
    elif re.fullmatch(r"(?:uma )?(?:loja|loja virtual|com carrinho|carrinho|loja, com carrinho)",plain):
        variant="loja virtual com carrinho"
    else:return None
    return {"id":str(uuid.uuid5(NAMESPACE,"telegram-quote-followup-"+str(i))),
            "prompt":"TELEGRAM GAIA | RASCUNHO INTERNO. Complemento opt-in do mesmo briefing: "+variant+
            ". Estruture escopo básico, exclusões e o que precisa ser confirmado. Não contate o cliente, não confirme datas, não envie proposta ou cobrança. Responda em português."}

SUPPORT_TOPICS={"acesso ao portal","dúvida sobre pagamento","dúvida sobre entrega","dúvida sobre proposta","erro no portal","outra dúvida"}
def support_item(i,topic):
    if type(i) is not int or i<0 or not isinstance(topic,str) or topic not in SUPPORT_TOPICS:return None
    return {"id":str(uuid.uuid5(NAMESPACE,"telegram-support-"+str(i))),"agent":"SUPPORT",
       "prompt":"TELEGRAM GAIA | SUPORTE INTERNO. Categoria informada: "+topic+
       ". Prepare rascunho com orientações públicas verificáveis ou duas perguntas de diagnóstico. Não solicite credenciais ou dados de cobrança. Não comunique externamente nem altere conta ou pedido."}

def write(rows,test=False):
    b64=base64.b64encode(json.dumps(rows,ensure_ascii=False).encode()).decode()
    sql=f"""
BEGIN;
SET LOCAL statement_timeout='8s';
SET LOCAL lock_timeout='2s';
SELECT pg_advisory_xact_lock(8090,1231);
WITH input AS (
 SELECT id,prompt,coalesce(agent,'SALES') AS agent FROM jsonb_to_recordset(convert_from(decode('{b64}','base64'),'UTF8')::jsonb)
 AS j(id uuid,prompt text,agent text)
), candidates AS (
 SELECT id,prompt,agent FROM input WHERE agent IN ('SALES','SUPPORT') AND NOT EXISTS(SELECT 1 FROM nemisis_lab.queue q WHERE q.id=input.id)
 ORDER BY id LIMIT 4
), inserted AS (
 INSERT INTO nemisis_lab.queue(id,agent,prompt,priority,locale)
 SELECT id,agent,prompt,5,'pt-BR' FROM candidates
 WHERE (SELECT count(*) FROM nemisis_lab.queue WHERE status IN ('pending','running') AND (prompt LIKE 'TELEGRAM GAIA | RASCUNHO INTERNO.%' OR prompt LIKE 'TELEGRAM GAIA | SUPORTE INTERNO.%'))<12
 ON CONFLICT (id) DO NOTHING RETURNING id
)
SELECT count(*) FROM inserted;
{"ROLLBACK;" if test else "COMMIT;"}
"""
    p=subprocess.run(["/usr/sbin/runuser","-u","ubuntu","--","/usr/bin/psql","-X","-qAt","-w","-v","ON_ERROR_STOP=1","-d","gaia_nemisis"],input=sql,text=True,capture_output=True,timeout=15,check=True)
    return int(p.stdout.strip().splitlines()[-1])
def publish_status(rows):
    ids=[row["id"] for row in rows]
    states={}
    if ids:
        assert all(str(uuid.UUID(i))==i for i in ids)
        encoded=base64.b64encode(json.dumps(ids).encode()).decode()
        sql=f"""
BEGIN READ ONLY;
SET LOCAL statement_timeout='8s';
WITH permitted AS (
 SELECT raw::uuid id FROM jsonb_array_elements_text(convert_from(decode('{encoded}','base64'),'UTF8')::jsonb) j(raw)
), states AS (
 SELECT q.id::text id,
 CASE
   WHEN q.status='failed' THEN 'error'
   WHEN EXISTS (SELECT 1 FROM nemisis_lab.exception_queue e WHERE e.queue_id=q.id AND e.status='open') THEN 'blocked'
   WHEN d.decision='rejected_draft' THEN 'blocked'
   WHEN d.decision='approved_draft' AND t.agent=q.agent
    AND t.review_flags='["Aprovacao humana pendente"]'::jsonb
    AND d.response_sha256=encode(sha256(convert_to(t.response,'UTF8')),'hex') THEN 'clarify'
   WHEN q.status='running' THEN 'drafting'
   WHEN q.status='pending' THEN 'queued'
   ELSE 'review'
 END AS state
 FROM permitted p JOIN nemisis_lab.queue q ON q.id=p.id
 LEFT JOIN nemisis_lab.tasks t ON t.id=q.result_id
 LEFT JOIN nemisis_lab.review_decisions d ON d.queue_id=q.id AND d.task_id=t.id
 WHERE q.incoming_message_id IS NULL AND ((q.agent='SALES' AND q.prompt LIKE 'TELEGRAM GAIA | RASCUNHO INTERNO.%') OR (q.agent='SUPPORT' AND q.prompt LIKE 'TELEGRAM GAIA | SUPORTE INTERNO.%'))
)
SELECT coalesce(json_object_agg(id,state),'{{}}'::json) FROM states;
COMMIT;
"""
        p=subprocess.run(["/usr/sbin/runuser","-u","ubuntu","--","/usr/bin/psql","-X","-qAt","-w","-v","ON_ERROR_STOP=1","-d","gaia_nemisis"],input=sql,text=True,capture_output=True,timeout=12,check=True)
        states=json.loads(p.stdout.strip())
    sql="""BEGIN READ ONLY;
SET LOCAL statement_timeout='5s';
SELECT coalesce(json_object_agg(s.code,json_build_object('price_cents',s.price_cents,'currency',s.currency)),'{}'::json)
FROM nemisis_lab.services s JOIN gaia_comercial_v1.launch_readiness r ON r.code=s.code
WHERE s.code IN ('SITE','ECOMMERCE','EBOOK') AND s.enabled AND r.release_ready AND s.currency='BRL' AND s.price_cents>0;
COMMIT;
"""
    try:
        p=subprocess.run(["/usr/sbin/runuser","-u","ubuntu","--","/usr/bin/psql","-X","-qAt","-w","-v","ON_ERROR_STOP=1","-d","gaia_nemisis"],input=sql,text=True,capture_output=True,timeout=8,check=True)
        catalog=json.loads(p.stdout.strip())
    except (subprocess.SubprocessError,ValueError):
        catalog={}
    root=pathlib.Path(os.environ["CACHE_DIRECTORY"])
    fd,tmp=tempfile.mkstemp(dir=root,prefix=".status-")
    try:
        with os.fdopen(fd,"w") as f:
            json.dump({"generated":int(time.time()),"items":states,"catalog":catalog},f,sort_keys=True)
            f.flush();os.fsync(f.fileno())
        os.chmod(tmp,0o644)
        os.replace(tmp,root/"status.json")
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
    return states

def main():
    fixture={"service":"E-book","goal_tags":["guia educativo"],"deadline_window":"flexível"}
    if sys.argv[1:]==["--self-test"]:
        row=item(1,json.dumps(fixture))
        assert row and row["id"]==item(1,json.dumps(fixture))["id"]
        assert item(2,json.dumps({**fixture,"goal_tags":["conteúdo sem filtro"]})) is None
        assert item(2,json.dumps({**fixture,"deadline_window":"=segredo"})) is None
        follow=followup_item(1,"VITRINE")
        assert follow and follow["id"]!=row["id"] and "sem carrinho" in follow["prompt"]
        assert followup_item(1,"Vitrine CPF: 987") is None
        assert followup_item(2,"preciso de redação","E-book") and followup_item(2,"vitrine","E-book") is None
        support=support_item(2,"acesso ao portal")
        assert support and support["agent"]=="SUPPORT" and support_item(3,"token: sigilo") is None
        assert write([{"id":str(uuid.uuid4()),"prompt":row["prompt"]},{**support,"id":str(uuid.uuid4())}],True)==2
        print("Telegram relay test passed; production PostgreSQL transaction rolled back")
        return
    n=int(time.time())
    with sqlite3.connect(DB.as_uri()+"?mode=ro",uri=True,timeout=5) as db:
        pending=db.execute("""SELECT h.request_id,h.summary FROM agent_handoffs h
              JOIN requests r ON r.update_id=h.request_id AND r.chat=h.chat
              JOIN conversations c ON c.chat=h.chat AND c.muted=0
              WHERE h.created>? ORDER BY h.created DESC LIMIT 200""",(n-30*86400,)).fetchall()
        followups=db.execute("""SELECT f.request_id,f.body,json_extract(h.summary,'$.service') FROM followup_notes f
              JOIN agent_handoffs h ON h.request_id=f.request_id AND h.chat=f.chat
              JOIN conversations c ON c.chat=h.chat AND c.muted=0
              WHERE f.created>? AND json_extract(h.summary,'$.service') IN ('Site','Loja virtual','E-book')
              ORDER BY f.created DESC LIMIT 100""",(n-30*86400,)).fetchall()
        supports=db.execute("""SELECT h.request_id,h.topic FROM support_handoffs h
              JOIN requests r ON r.update_id=h.request_id AND r.chat=h.chat AND r.kind='support'
              JOIN conversations c ON c.chat=h.chat AND c.muted=0
              WHERE h.created>? ORDER BY h.created DESC LIMIT 100""",(n-30*86400,)).fetchall()
    rows=[r for i,b in pending if (r:=item(i,b))]
    rows.extend(r for i,t in supports if (r:=support_item(i,t)))
    rows.extend(r for i,b,svc in followups if (r:=followup_item(i,b,svc)))
    added=write(rows) if rows else 0
    states=publish_status(rows)
    print(json.dumps({"eligible_explicit_handoffs":len(rows),"sales_drafts_queued":added,"external_contact":False,
                      "status_counts":{k:list(states.values()).count(k) for k in sorted(set(states.values()))}}))
if __name__=="__main__":main()

