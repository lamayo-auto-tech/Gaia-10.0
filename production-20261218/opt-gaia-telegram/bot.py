#!/usr/bin/python3
import contextlib, json, os, pathlib, re, sqlite3, sys, time, unicodedata, urllib.error, urllib.request, uuid
if "/opt/gaia-telegram" not in sys.path: sys.path.insert(0, "/opt/gaia-telegram")
import ai_consultor
BOT="GaiaNemisisBot"
PORTAL="https://gaia.lamayoai.com/"
def portal_links():
    return PORTAL

TOKEN=re.compile(r"[0-9]{6,20}:[A-Za-z0-9_-]{20,100}\Z")
WINDOW=30*86400

class StopSetup(Exception): pass
class APIError(Exception): pass
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
HTTP=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())

def api(token, method, payload=None):
    if method not in {"getMe","getWebhookInfo","getUpdates","sendMessage"}: raise APIError("method")
    req=urllib.request.Request("https://api.telegram.org/bot"+token+"/"+method,
                               json.dumps(payload or {}).encode(),
                               {"Content-Type":"application/json"},method="POST")
    try:
        with HTTP.open(req,timeout=40 if method=="getUpdates" else 12) as res:
            d=json.loads(res.read(2000000))
    except urllib.error.HTTPError as e:
        raise APIError("HTTP "+str(e.code)) from None
    except (OSError, ValueError, UnicodeError):
        raise APIError("network or response") from None
    if d.get("ok") is not True: raise APIError("request denied")
    return d["result"]

def verify(token):
    if not TOKEN.fullmatch(token): raise StopSetup("Formato de token inválido.")
    try:
        identity=api(token,"getMe")
        if identity.get("is_bot") is not True or identity.get("username","").casefold()!=BOT.casefold():
            raise StopSetup("O token não pertence ao @"+BOT+".")
        if api(token,"getWebhookInfo").get("url"):
            raise StopSetup("O bot já tem um webhook ativo. Nenhum webhook foi removido.")
    except APIError as e:
        raise StopSetup("A verificação do Telegram não passou: "+str(e)+".") from None

def open_db(path):
    db=sqlite3.connect(path,timeout=8)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS cursors(id INTEGER PRIMARY KEY CHECK(id=1),last_id INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS conversations(chat INTEGER PRIMARY KEY, waiting INTEGER NOT NULL,
      muted INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS requests(update_id INTEGER PRIMARY KEY,chat INTEGER NOT NULL,
      kind TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS scope_previews(request_id INTEGER PRIMARY KEY,chat INTEGER NOT NULL,sku TEXT NOT NULL,reference_cents INTEGER NOT NULL,created INTEGER NOT NULL,delivery TEXT NOT NULL,confirmed INTEGER);
    CREATE TABLE IF NOT EXISTS handoff_returns(request_id INTEGER PRIMARY KEY,chat INTEGER NOT NULL,created INTEGER NOT NULL,delivery TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS followup_notes(request_id INTEGER PRIMARY KEY,chat INTEGER NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS rate_notice(chat INTEGER PRIMARY KEY,last_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS quote_forward_consent(chat INTEGER PRIMARY KEY,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS acquisition_starts(chat INTEGER NOT NULL, entry TEXT NOT NULL, seen_at INTEGER NOT NULL, PRIMARY KEY(chat,entry));
    CREATE TABLE IF NOT EXISTS support_handoffs(request_id INTEGER PRIMARY KEY,chat INTEGER NOT NULL,topic TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS agent_handoffs(request_id INTEGER PRIMARY KEY, chat INTEGER NOT NULL, summary TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS quote_drafts(chat INTEGER PRIMARY KEY, service TEXT NOT NULL, goal TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events(update_id INTEGER PRIMARY KEY,chat INTEGER NOT NULL,
      created INTEGER NOT NULL,delivery TEXT NOT NULL);
    """)
    return db

def cleanup(db,now):
    db.execute("DELETE FROM scope_previews WHERE created<?",(now-WINDOW,))
    db.execute("DELETE FROM handoff_returns WHERE created<?",(now-WINDOW,))
    db.execute("DELETE FROM followup_notes WHERE created<?",(now-WINDOW,))
    db.execute("DELETE FROM rate_notice WHERE last_at<?",(now-3600,))
    db.execute("DELETE FROM acquisition_starts WHERE seen_at<?",(now-WINDOW,))
    db.execute("DELETE FROM support_handoffs WHERE created<?",(now-WINDOW,))
    db.execute("DELETE FROM agent_handoffs WHERE created<?",(now-WINDOW,))
    db.execute("DELETE FROM quote_forward_consent WHERE created<?",(now-86400,))
    db.execute("DELETE FROM quote_drafts WHERE updated<?",(now-WINDOW,))
    db.execute("DELETE FROM requests WHERE created<?",(now-WINDOW,))
    db.execute("DELETE FROM events WHERE created<?",(now-WINDOW,))
    db.execute("DELETE FROM conversations WHERE muted=0 AND updated<?",(now-WINDOW,))

def command_name(raw):
    bare=raw.split("@",1)[0].casefold()
    return "".join(c for c in unicodedata.normalize("NFD",bare) if not unicodedata.combining(c))

def plain(raw):
    return "".join(c for c in unicodedata.normalize("NFD",raw.casefold()) if not unicodedata.combining(c))

MENU="GAIA TAX (Inteligência Tributária CBS/IBS/IS e auditoria XML NF-e), sites, landing pages, lojas virtuais, sistemas personalizados, e-books, PDFs, planilhas, design, automação e redação."
HELP=("Olá! Sou o atendimento da GAIA NEMISIS. Pode escrever normalmente: "
      "por exemplo, “Como funciona a GAIA?” ou “Quero um orçamento para e-book”. "
      "Use /cancelar para sair de um orçamento e /apagar para apagar seus pedidos deste canal.")
FAQ=("A GAIA NEMISIS oferece serviços digitais como sites, e-books e automações. "
     "Aqui eu explico os serviços e ajudo a montar o briefing: serviço, objetivo e prazo. "
     "O pedido completo fica registrado neste canal, mas ainda não vira proposta automaticamente. "
     "Para começar, diga qual serviço você precisa.")
ALIASES=(
    ("Landing page",r"\blanding page\b|\bp[aá]gina de captura\b"),
    ("Loja virtual",r"\bloja virtual\b|\be[\s-]?commerce\b"),
    ("Site",r"\bsites?\b|\bwebsite\b"),
    ("GAIA TAX",r"\bgaia[\s-]*tax\b|\breforma\s+tribut|\bcbs\b|\bibs\b|\bauditoria\s+fiscal\b|\bxml\s+nf"),
    ("Sistema personalizado",r"\bsistemas?\b|\bsoftware\b"),
    ("E-book",r"\be[\s-]?books?\b|\blivro digital\b"),
    ("PDF",r"\bpdfs?\b|\bdocumentos?\b"),
    ("Planilha",r"\bplanilhas?\b|\bexcel\b"),
    ("Design",r"\bdesign\b|\blogo\b|\bidentidade visual\b"),
    ("Automação",r"\bautomacao\b|\bautomatizar\b"),
    ("Redação",r"\bredacao\b|\btexto comercial\b"),
)
SENSITIVE=r"(?i)(senha|password|token|credencia\w*|cart[aã]o|cpf)\s*[:=]|\b\d{13,19}\b|\b\d{6,20}:[A-Za-z0-9_-]{20,100}\b"

def service_from(text):
    found=[label for label,pattern in ALIASES if re.search(pattern,plain(text))]
    return found[0] if len(found)==1 else ""

def faq_route(cmd,text):
    n=plain(text)
    if cmd=="/servicos" or re.search(r"\b(quais|que) servicos\b|\bo que (a gaia|voces) (faz|oferece)m?\b",n):
        return "Nosso catálogo: "+MENU+" Se quiser orçamento, diga o nome do serviço. Portal oficial: "+portal_links()
    if cmd in {"/pagamento","/proposta","/portal"} or re.search(r"\b(como pagar|formas de pagamento|onde pago|meu pagamento|minha proposta)\b",n):
        return "Consulte sua conta e as opções disponíveis no portal oficial: "+portal_links()+" Não recebo cartão nem confirmo pagamentos pelo Telegram."
    if n.strip(" !?.") in {"oi","ola","bom dia","boa tarde","boa noite","tudo bem"}:
        return "Olá! Como posso ajudar? Pode falar sobre um serviço ou pedir um orçamento."
    if re.search(r"\bcomo (a |o bot )?funciona\b.*\bgaia\b|\bcomo (a )?gaia funciona\b|\bo que e (a )?gaia\b",n):
        return FAQ
    return None

def handoff_summary(brief):
    if brief.get("service") not in {label for label,_ in ALIASES}: return None
    goal=plain(brief.get("goal",""))
    deadline=plain(brief.get("deadline_requested",""))
    tags=[]
    terms={
        "guia educativo":r"\b(guia|ensinar|educa\w*)\b",
        "captação":r"\b(captar|captacao|leads)\b",
        "divulgação":r"\b(divulgar|divulgacao|apresentar)\b",
        "vendas":r"\b(vendas?|vender|comercio)\b",
        "treinamento":r"\b(treinar|treinamento|curso)\b",
        "catálogo":r"\b(catalogo|vitrine|portfolio)\b",
        "conteúdo interno":r"\b(interno|funcionarios|equipe)\b",
    }
    for label,pat in terms.items():
        if re.search(pat,goal): tags.append(label)
    date_match=re.fullmatch(r"(?:[0-3]?\d/[01]?\d(?:/20\d{2})?|20\d{2}-[01]\d-[0-3]\d)",deadline)
    if date_match: window=deadline
    elif re.search(r"\b(sem prazo|flexivel)\b",deadline): window="flexível"
    elif re.search(r"\b(hoje|amanha|urgente|urgencia)\b",deadline): window="urgente, confirmar data"
    elif re.search(r"\b(dias?|semanas?|mes(?:es)?)\b",deadline): window="período informado, confirmar data"
    else: window="data a confirmar"
    return {"service":brief["service"],"goal_tags":tags,"deadline_window":window}

SALES_STATUS=pathlib.Path("/var/cache/gaia-telegram-sales/status.json")
SALES_NS=uuid.UUID("b798d6e1-482c-4de0-a7fb-0a8a874541c1")
SAFE_QUESTIONS={
    "Site":"Você quer uma vitrine para apresentar os produtos e receber contatos ou uma loja com carrinho e pagamento online?",
    "Loja virtual":"Quantos produtos você pretende cadastrar no lançamento e já tem as fotos e descrições?",
    "Landing page":"Qual ação o visitante deve tomar: pedir orçamento, falar no WhatsApp ou preencher um formulário?",
    "E-book":"Você já tem o texto ou precisa da redação? Responda “tenho texto” ou “preciso de redação”.",
    "GAIA TAX":"Sua demanda envolve quantos CNPJs e volume mensal de NF-e para simulação/auditoria CBS/IBS/IS? Veja planos em https://gaia.lamayoai.com/tax/planos",
    "Sistema personalizado":"Qual tarefa principal o sistema precisa resolver e quem vai usá-lo?",
    "PDF":"Você já tem o conteúdo ou precisa que ele seja criado e diagramado?",
    "Planilha":"Que informação precisa acompanhar e o que hoje é feito à mão?",
    "Design":"Quais peças você precisa e onde elas serão usadas?",
    "Automação":"Que tarefa você quer automatizar e quais ferramentas usa hoje?",
    "Redação":"Para quem é o texto e qual ação você quer que a pessoa tome?",
}
STATUS_TEXT={
    "queued":"Seu briefing entrou na fila do SALES.",
    "drafting":"O SALES está analisando seu briefing.",
    "review":"O SALES preparou um rascunho e ele ainda está em revisão.",
    "clarify":"A análise inicial está pronta. Falta confirmar um detalhe do seu briefing.",
    "blocked":"O rascunho não foi liberado para envio. Não há proposta aprovada.",
    "error":"Não consegui concluir a análise agora. Nenhuma proposta foi enviada.",
}

def sales_cache(now):
    try:
        data=json.loads(SALES_STATUS.read_text())
        if type(data["generated"]) is not int or not -10<=now-data["generated"]<=240 or not isinstance(data["items"],dict):
            return {}
        return data
    except (OSError,ValueError,KeyError,TypeError):
        return {}

def status_map(now):
    return sales_cache(now).get("items",{})

def status_key(i):
    return str(uuid.uuid5(SALES_NS,"telegram-quote-"+str(i)))

def second_key(i):
    return str(uuid.uuid5(SALES_NS,"telegram-quote-followup-"+str(i)))

def proposal_context(txt,cmd):
    n=plain(txt).strip(" ?!.")
    return cmd=="/proposta" or bool(re.search(r"\b(?:quero|manda|mande|envie|me da|me envie|cad[eé]|qual|minha|me mostre)\b.*\bproposta\b",n))

def ebook_variant(answer):
    n=plain(answer or "").strip(" .!?")
    if n in {"tenho o texto pronto","ja tenho texto pronto","ja tenho o texto pronto","eu ja tenho texto pronto"}: return "texto fornecido"
    if n in {"preciso da redacao","eu preciso da redacao","nao tenho o texto"}: return "redação a avaliar"
    if re.fullmatch(r"(?:eu )?(?:ja )?tenho (?:o )?texto|texto pronto|texto fornecido",n):return "texto fornecido"
    if re.fullmatch(r"(?:eu )?preciso de redacao|redacao|criar (?:o )?texto|nao tenho texto",n):return "redação a avaliar"
    return None

def project_variant(service,answer):
    if service=="E-book":return "EBOOK" if ebook_variant(answer) else None
    if service in {"Site","Loja virtual"}:return common_variant(answer)
    return None

def proposal_answer(db,cid,now,cache=None):
    row=db.execute("""SELECT h.request_id,h.summary,f.body
      FROM agent_handoffs h LEFT JOIN followup_notes f ON f.request_id=h.request_id AND f.chat=h.chat
      WHERE h.chat=? ORDER BY h.request_id DESC LIMIT 1""",(cid,)).fetchone()
    if not row:return "Ainda não há um pedido encaminhado. Posso montar o briefing; use /orçamento."
    i,summary,answer=row
    cache=cache if cache is not None else sales_cache(now)
    items=cache.get("items",{})
    status=items.get(second_key(i)) or items.get(status_key(i))
    if status in {"blocked","error"}:
        return STATUS_TEXT[status]+" Se quiser, posso registrar um novo briefing."
    try: label=json.loads(summary).get("service")
    except (ValueError,AttributeError): label=None
    if label not in {"Site","Loja virtual","E-book"}:
        return STATUS_TEXT.get(status,"Seu pedido está registrado.")+" Ainda não há proposta final aprovada."
    sku=project_variant(label,answer)
    if not sku:
        question=("Responda “tenho texto” ou “preciso de redação”." if label=="E-book"
                  else "Responda: vitrine ou loja com carrinho?")
        return STATUS_TEXT.get(status,"Seu pedido está registrado.")+" "+question
    price=cache.get("catalog",{}).get(sku,{})
    cents=price.get("price_cents")
    if price.get("currency")!="BRL" or type(cents) is not int or not 1<=cents<=100000000:
        return "Entendi a escolha, mas não consegui conferir o valor vigente no catálogo. Não vou inventar um preço."
    preview=db.execute("""SELECT sku,reference_cents,created,confirmed FROM scope_previews
       WHERE request_id=? AND chat=? AND delivery='sent'""",(i,cid)).fetchone()
    if preview and items.get(second_key(i))=="clarify" and preview[:2]==(sku,cents):
        if preview[3] is not None:
            return portal_step(db,cid,now)
        if 0<=now-preview[2]<=3*86400:
            value=f"{cents//100:,}".replace(",",".")+f",{cents%100:02d}"
            return ("A prévia do seu pedido já está nesta conversa. Referência de catálogo: R$ "+value+
                    ". Use /confirmar_escopo para confirmar só o escopo. Não é proposta final, contrato ou cobrança.")
    value=f"{cents//100:,}".replace(",",".")+f",{cents%100:02d}"
    scope={"SITE":"site para apresentar produtos, sem carrinho","ECOMMERCE":"loja virtual com catálogo e carrinho","EBOOK":"e-book, "+(ebook_variant(answer) or "escopo a confirmar")}[sku]
    next_step=("O escopo ainda está em análise; o prazo desejado não foi confirmado."
               if status!="clarify" else "A análise inicial foi concluída; escopo final e prazo ainda precisam de confirmação.")
    return ("Pelo seu briefing: "+scope+". O valor de referência do catálogo é R$ "+value+
            ". "+next_step+" Isso não é cobrança nem proposta final vinculante.")


def take_returns(db,now,states):
    if not states:return []
    found=[]
    with db:
        rows=db.execute("""SELECT h.request_id,h.chat,h.summary FROM agent_handoffs h
            JOIN conversations c ON c.chat=h.chat AND c.muted=0
            JOIN requests r ON r.update_id=h.request_id AND r.chat=h.chat
            WHERE h.created>=? AND NOT EXISTS(SELECT 1 FROM handoff_returns z WHERE z.request_id=h.request_id)
            ORDER BY h.created LIMIT 100""",(now-WINDOW,)).fetchall()
        for i,cid,summary in rows:
            if states.get(status_key(i))!="clarify":continue
            try: label=json.loads(summary).get("service")
            except (ValueError,AttributeError):continue
            ask=SAFE_QUESTIONS.get(label)
            if not ask:continue
            lock=db.execute("INSERT OR IGNORE INTO handoff_returns VALUES(?,?,?,'claimed')",(i,cid,now))
            if lock.rowcount:
                found.append((i,cid,"Analisei o resumo do seu pedido de "+label+". Para seguir: "+ask+
                              "\nSe preferir, use /parar. Isso ainda não é uma proposta."))
            if len(found)>=4:break
    return found

def deliver_returns(db,token,now):
    for i,cid,msg in take_returns(db,now,status_map(now)):
        result="sent"
        try: api(token,"sendMessage",{"chat_id":cid,"text":msg})
        except APIError as e:
            result="unconfirmed"
            print("sales clarification delivery: "+str(e),flush=True)
        with db: db.execute("UPDATE handoff_returns SET delivery=? WHERE request_id=?",(result,i))
        print("sales clarification delivery: "+result,flush=True)

def common_variant(answer):
    v=plain(answer or "").strip(" .!?")
    if re.fullmatch(r"(?:uma )?(?:vitrine|vitrine online|site vitrine|sem carrinho|vitrine, sem carrinho)",v):return "SITE"
    if re.fullmatch(r"(?:uma )?(?:loja|loja virtual|com carrinho|carrinho|loja, com carrinho)",v):return "ECOMMERCE"
    return None

def scope_price(cache,sku):
    p=cache.get("catalog",{}).get(sku,{})
    n=p.get("price_cents")
    return n if p.get("currency")=="BRL" and type(n) is int and 1<=n<=100000000 else None

def choose_scope_previews(db,now,cache):
    items=cache.get("items",{})
    if not items:return []
    found=[]
    with db:
        rows=db.execute("""SELECT f.request_id,h.chat,f.body,r.body,json_extract(h.summary,'$.service') FROM followup_notes f
              JOIN agent_handoffs h ON h.request_id=f.request_id AND h.chat=f.chat
              JOIN requests r ON r.update_id=h.request_id AND r.chat=h.chat
              JOIN conversations c ON c.chat=h.chat AND c.muted=0
              WHERE f.created>=? AND json_extract(h.summary,'$.service') IN ('Site','Loja virtual','E-book')
              AND NOT EXISTS(SELECT 1 FROM scope_previews p WHERE p.request_id=f.request_id)
              AND NOT EXISTS(SELECT 1 FROM agent_handoffs newer WHERE newer.chat=h.chat AND newer.request_id>h.request_id)
              ORDER BY f.created LIMIT 100""",(now-7*86400,)).fetchall()
        for i,cid,answer,original,service in rows:
            if items.get(second_key(i))!="clarify":continue
            sku=project_variant(service,answer)
            cents=scope_price(cache,sku)
            if cents is None:continue
            label={"SITE":"Site vitrine","ECOMMERCE":"Loja virtual","EBOOK":"E-book"}[sku]
            scope={"SITE":"apresentação dos produtos e canal de contato, sem carrinho ou checkout",
                   "ECOMMERCE":"catálogo com carrinho; integração de pagamento a detalhar",
                   "EBOOK":"estruturação e diagramação do e-book; extensão, revisão e "+(ebook_variant(answer) or "texto")+" a confirmar"}[sku]
            price=f"{cents//100:,}".replace(",",".")+f",{cents%100:02d}"
            delivery="Prazo: sua data desejada não está confirmada."
            row=db.execute("INSERT OR IGNORE INTO scope_previews VALUES(?,?,?,?,?,'claimed',NULL)",(i,cid,sku,cents,now))
            if row.rowcount:
                found.append((i,cid,"Prévia para revisar: "+label+"\nEscopo base: "+scope+
                    ".\nReferência de catálogo: R$ "+price+".\n"+delivery+
                    "\nUse /confirmar_escopo para confirmar só o escopo, ou me diga o que quer mudar. Isso não fecha contrato nem gera cobrança."))
            if len(found)>=4:break
    return found

def deliver_scope_previews(db,token,now):
    for i,cid,msg in choose_scope_previews(db,now,sales_cache(now)):
        result="sent"
        payload={"chat_id":cid,"text":msg,"reply_markup":SCOPE_KEYS}
        try: api(token,"sendMessage",payload)
        except APIError as e:
            result="unconfirmed"
            print("sales scope preview delivery: "+str(e),flush=True)
        with db: db.execute("UPDATE scope_previews SET delivery=? WHERE request_id=?",(result,i))
        print("sales scope preview delivery: "+result,flush=True)

def confirm_scope(db,cid,now,cache):
    row=db.execute("""SELECT p.request_id,p.sku,p.reference_cents,p.confirmed,p.created
       FROM scope_previews p JOIN agent_handoffs h ON h.request_id=p.request_id AND h.chat=p.chat
       WHERE p.chat=? AND p.delivery='sent'
       AND NOT EXISTS(SELECT 1 FROM agent_handoffs newer WHERE newer.chat=h.chat AND newer.request_id>h.request_id)
       ORDER BY p.request_id DESC LIMIT 1""",(cid,)).fetchone()
    if not row:return "Ainda não há uma prévia vigente para confirmar. Use /proposta para ver o andamento."
    i,sku,cents,confirmed,created=row
    if confirmed:return "Esse escopo já foi confirmado. Isso não gera cobrança nem fecha contrato."
    if now-created>3*86400 or scope_price(cache,sku)!=cents or cache.get("items",{}).get(second_key(i))!="clarify":
        return "A prévia precisa ser revalidada antes de confirmar. Nenhum aceite foi registrado."
    db.execute("UPDATE scope_previews SET confirmed=? WHERE request_id=? AND confirmed IS NULL",(now,i))
    return "Confirmei sua escolha de escopo. Use /contratar para consultar o portal. Nenhum contrato, preço final ou cobrança foi gerado."

CHOICE_KEYS={"keyboard":[[{"text":"/vitrine"},{"text":"/loja_virtual"}],[{"text":"/status"}]],"resize_keyboard":True,"one_time_keyboard":True}
EBOOK_KEYS={"keyboard":[[{"text":"Tenho texto"},{"text":"Preciso de redação"}],[{"text":"/status"}]],"resize_keyboard":True,"one_time_keyboard":True}
SCOPE_KEYS={"keyboard":[[{"text":"/confirmar_escopo"},{"text":"/status"}]],"resize_keyboard":True,"one_time_keyboard":True}
PORTAL_KEYS={"keyboard":[[{"text":"/contratar"},{"text":"/status"}]],"resize_keyboard":True,"one_time_keyboard":True}

def portal_step(db,cid,now):
    row=db.execute("""SELECT p.confirmed,p.sku FROM scope_previews p
      JOIN agent_handoffs h ON h.request_id=p.request_id AND h.chat=p.chat
      WHERE p.chat=? AND p.delivery='sent'
      AND NOT EXISTS(SELECT 1 FROM agent_handoffs x WHERE x.chat=h.chat AND x.request_id>h.request_id)
      ORDER BY p.request_id DESC LIMIT 1""",(cid,)).fetchone()
    if not row or not row[0]:
        return "Antes do próximo passo, precisamos confirmar o escopo do pedido atual. Use /status para ver o que falta."
    sku={"SITE":"Site profissional","ECOMMERCE":"Loja virtual","EBOOK":"E-book"}.get(row[1],"serviço")
    return ("Seu escopo de "+sku+" foi confirmado neste chat, mas isso não é um pedido pago. "
            "Abra o catálogo oficial de contratação e entre na sua conta: "+PORTAL+"contratar"+
            "\nNo catálogo, selecione "+sku+" e revise as condições antes de iniciar o pagamento. "+
            "O escopo do Telegram não é transferido automaticamente. Nenhuma cobrança foi criada aqui.")

QUOTE_START_KEYS={"keyboard":[[{"text":"Montar orçamento e encaminhar resumo"}],[{"text":"/orçamento"}]],
                  "resize_keyboard":True,"one_time_keyboard":True}

def reply_markup_for(reply):
    if "Montar orçamento e encaminhar resumo" in reply:return QUOTE_START_KEYS
    if "vitrine ou loja com carrinho" in reply or "Escolha vitrine ou loja virtual" in reply:
        return CHOICE_KEYS
    if "“tenho texto” ou “preciso de redação”" in reply:return EBOOK_KEYS
    if "Use /confirmar_escopo" in reply:return SCOPE_KEYS
    if "Use /contratar" in reply:return PORTAL_KEYS
    if "cancelado" in reply or "Apaguei os pedidos" in reply:return {"remove_keyboard":True}
    return None

def support_topic(raw):
    n=plain(raw)
    if re.search(r"\b(senha|login|cadastro|entrar|conta|acesso|autenticacao)\b",n):return "acesso ao portal"
    if re.search(r"\b(pagamento|cobranca|pix|cartao|pagar)\b",n):return "dúvida sobre pagamento"
    if re.search(r"\b(entrega|download|baixar|arquivo)\b",n):return "dúvida sobre entrega"
    if re.search(r"\b(orcamento|proposta|contratacao)\b",n):return "dúvida sobre proposta"
    if re.search(r"\b(erro|falha|tela|carrega|portal|pagina)\b",n):return "erro no portal"
    return "outra dúvida"

def support_key(i):
    return str(uuid.uuid5(SALES_NS,"telegram-support-"+str(i)))

def support_action(db,cid,cmd,now):
    if cmd=="/encaminhar_suporte":
        row=db.execute("SELECT update_id,body FROM requests WHERE chat=? AND kind='support' ORDER BY update_id DESC LIMIT 1",(cid,)).fetchone()
        if not row:return "Não encontrei uma dúvida registrada. Use /suporte e descreva o problema sem dados sensíveis."
        topic=support_topic(row[1])
        if not db.execute("INSERT OR IGNORE INTO support_handoffs VALUES(?,?,?,?)",(row[0],cid,topic,now)).rowcount:
            return "Este pedido já foi encaminhado. Consulte /status_suporte."
        return "Encaminhamento registrado: "+topic+". O SUPPORT recebe só a categoria, sem seu texto ou identificação. Consulte /status_suporte."
    row=db.execute("SELECT request_id,topic FROM support_handoffs WHERE chat=? ORDER BY request_id DESC LIMIT 1",(cid,)).fetchone()
    if not row:return "Não há solicitação de suporte encaminhada. Use /suporte para registrar uma."
    st=status_map(now).get(support_key(row[0]))
    states={"queued":"está na fila do SUPPORT","drafting":"está em análise pelo SUPPORT","review":"tem rascunho em revisão",
            "clarify":"tem análise interna aprovada, sem resposta externa automática",
            "blocked":"não foi liberada para resposta","error":"não pôde ser processada nesta tentativa"}
    return "Sua solicitação de "+row[1]+" "+states.get(st,"foi registrada; o processamento ainda não foi confirmado")+"."

def commercial_intent(raw):
    n=plain(raw).strip(" ?.!")
    if re.search(r"\b(desconto|parcelad[oa]|parcelamento|melhor preco|da para baratear|valor menor)\b",n):return "terms"
    if re.search(r"\b(qual (?:e )?o prazo|prazo de entrega|quanto tempo|em quanto tempo|quando (?:entrega|fica pronto)|entrega em)\b",n):return "deadline"
    if re.search(r"\b(o que (?:esta )?inclui|o que (?:esta )?incluso|o que (?:esta )?incluido|o que vem|qual (?:e )?o escopo)\b",n):return "scope"
    if re.search(r"\b(quanto (?:custa|fica|sai)|qual (?:e )?o (?:preco|valor)|me diga o valor)\b",n):return "price"
    return None

def commercial_answer(db,cid,kind,now):
    row=db.execute("""SELECT h.summary,f.body,r.body FROM agent_handoffs h
      JOIN requests r ON r.update_id=h.request_id AND r.chat=h.chat
      LEFT JOIN followup_notes f ON f.request_id=h.request_id AND f.chat=h.chat
      WHERE h.chat=? ORDER BY h.request_id DESC LIMIT 1""",(cid,)).fetchone()
    if not row:
        return "Ainda não tenho um briefing encaminhado para esta conversa. Use /orçamento para descrever o que você precisa."
    if kind=="price":
        return proposal_answer(db,cid,now)
    if kind=="terms":
        return ("Não tenho desconto ou condições de parcelamento confirmados para este pedido. "
                "Se quiser reduzir o custo, posso ajudar a separar o essencial do opcional. "
                "O valor final depende da proposta; não vou alterar o preço por aqui.")
    if kind=="deadline":
        return ("O prazo do briefing é o que você pediu, não uma data de entrega confirmada. "
                "O prazo só fica definido quando o escopo final e a disponibilidade forem confirmados.")
    try: label=json.loads(row[0]).get("service")
    except (ValueError,AttributeError):label=None
    sku=project_variant(label,row[1])
    if sku=="SITE":
        return "A vitrine apresenta seus produtos e recebe contatos. Não inclui carrinho ou checkout. Quantidade de páginas, conteúdo e prazo ainda precisam ser combinados."
    if sku=="ECOMMERCE":
        return "O escopo base é uma loja virtual com catálogo e carrinho. Quantidade de produtos, frete e integração de pagamento ainda precisam ser detalhados."
    if sku=="EBOOK":
        return "O escopo base é estruturação e diagramação do e-book. Extensão, revisão e eventual redação precisam ser confirmadas na proposta."
    return "Ainda falta confirmar a versão do serviço. Use /status para ver a próxima escolha antes de eu dizer o que entra no escopo."

def route(db,cid,uid,cmd,txt,content,waiting,now):
    if cmd in {"/parar","/apagar"}:
        db.execute("DELETE FROM scope_previews WHERE chat=?",(cid,))
        db.execute("DELETE FROM followup_notes WHERE chat=?",(cid,))
        db.execute("DELETE FROM handoff_returns WHERE chat=?",(cid,))
        db.execute("DELETE FROM acquisition_starts WHERE chat=?",(cid,))
        db.execute("DELETE FROM support_handoffs WHERE chat=?",(cid,))
        db.execute("DELETE FROM agent_handoffs WHERE chat=?",(cid,))
        db.execute("DELETE FROM requests WHERE chat=?",(cid,))
        db.execute("DELETE FROM quote_forward_consent WHERE chat=?",(cid,))
        db.execute("DELETE FROM quote_drafts WHERE chat=?",(cid,))
        db.execute("DELETE FROM events WHERE chat=? AND update_id<>?",(cid,uid))
        return 0,1,"Apaguei os pedidos guardados neste canal. Um resumo interno já encaminhado pode constar do histórico operacional. Só volto a responder após /start."
    if cmd in {"/encaminhar_suporte","/status_suporte"}:
        return waiting,0,support_action(db,cid,cmd,now)
    if cmd=="/ajuda":
        return waiting,0,HELP+" Seu briefing em andamento foi preservado. Continue de onde parou ou use /cancelar para encerrar."
    if cmd=="/start":
        db.execute("DELETE FROM quote_forward_consent WHERE chat=?",(cid,))
        db.execute("DELETE FROM quote_drafts WHERE chat=?",(cid,))
        choices={
            "site_portal":"Site","ebook_portal":"E-book","loja_portal":"Loja virtual",
            "site_social":"Site","ebook_social":"E-book","loja_social":"Loja virtual",
            "site_parceria":"Site","ebook_parceria":"E-book","loja_parceria":"Loja virtual",
        }
        start_key=content.strip()
        if cmd=="/start" and start_key in choices:
            service=choices[start_key]
            db.execute("INSERT OR IGNORE INTO acquisition_starts VALUES(?,?,?)",(cid,start_key,now))
            db.execute("INSERT INTO quote_drafts VALUES(?,?,?,?)",(cid,service,"",now))
            return 1,0,"Vamos montar seu briefing de "+service+". Qual é o objetivo e para quem é? Não envie senhas ou dados bancários."
        return 0,0,HELP+" Para autorizar o envio de um resumo sem seus dados de contato ao SALES quando terminar, toque em “Montar orçamento e encaminhar resumo”. Ou use /orçamento só para registrar."
    if cmd=="/cancelar":
        db.execute("DELETE FROM quote_forward_consent WHERE chat=?",(cid,))
        db.execute("DELETE FROM quote_drafts WHERE chat=?",(cid,))
        return 0,0,"Briefing em andamento cancelado. Pedidos anteriores não foram alterados."
    if cmd=="/encaminhar" or plain(txt)=="encaminhar ao sales":
        row=db.execute("SELECT update_id,body FROM requests WHERE chat=? AND kind='quote' ORDER BY update_id DESC LIMIT 1",(cid,)).fetchone()
        if not row: return waiting,0,"Ainda não há um briefing completo. Use /orçamento."
        try: brief=json.loads(row[1])
        except ValueError: return waiting,0,"Esse pedido antigo não tem briefing completo. Comece outro com /orçamento."
        summary=handoff_summary(brief) if isinstance(brief,dict) else None
        if not summary: return waiting,0,"Não consegui resumir este briefing. Comece outro com /orçamento."
        if not db.execute("INSERT OR IGNORE INTO agent_handoffs VALUES(?,?,?,?)",(row[0],cid,json.dumps(summary,ensure_ascii=False),now)).rowcount:
            return waiting,0,"Você já solicitou o encaminhamento deste briefing. Não vou duplicar."
        return waiting,0,"Solicitação de encaminhamento registrada. O SALES recebe só um resumo do serviço, sem seu nome, identificador ou texto integral. Isso não envia uma proposta nem gera cobrança."
    selected={"SITE":"vitrine","ECOMMERCE":"loja virtual"}.get(common_variant(txt))
    ebook_selected=ebook_variant(txt)
    if ebook_selected:
        prior=db.execute("""SELECT h.request_id,f.body FROM agent_handoffs h LEFT JOIN followup_notes f ON f.request_id=h.request_id AND f.chat=h.chat
           WHERE h.chat=? AND json_extract(h.summary,'$.service')='E-book'
           AND NOT EXISTS(SELECT 1 FROM agent_handoffs n WHERE n.chat=h.chat AND n.request_id>h.request_id)
           ORDER BY h.request_id DESC LIMIT 1""",(cid,)).fetchone()
        if prior and not waiting:
            if prior[1] and ebook_variant(prior[1]):
                return 0,0,"Já tenho sua escolha para este e-book. Consulte /status ou abra novo briefing para alterar."
            stored="tenho texto" if ebook_selected=="texto fornecido" else "preciso de redação"
            db.execute("""INSERT INTO followup_notes(request_id,chat,body,created) VALUES(?,?,?,?)
                ON CONFLICT(request_id) DO UPDATE SET body=excluded.body,created=excluded.created WHERE followup_notes.chat=excluded.chat""",
                (prior[0],cid,stored,now))
            return 0,0,"Registrei a escolha para o e-book. O SALES vai analisar e você pode acompanhar em /status."
    if cmd=="/vitrine": selected="vitrine"
    if cmd=="/loja_virtual": selected="loja virtual"
    if cmd=="/contratar" or plain(txt).strip(" .?!") in {"quero contratar","como contrato","como contratar"}:
        return waiting,0,portal_step(db,cid,now)
    if selected and not waiting:
        last=db.execute("""SELECT h.request_id,f.body
          FROM agent_handoffs h LEFT JOIN followup_notes f ON f.request_id=h.request_id AND f.chat=h.chat
          WHERE h.chat=? AND json_extract(h.summary,'$.service') IN ('Site','Loja virtual')
          AND NOT EXISTS(SELECT 1 FROM agent_handoffs n WHERE n.chat=h.chat AND n.request_id>h.request_id)
          ORDER BY h.request_id DESC LIMIT 1""",(cid,)).fetchone()
        if last:
            i,previous=last
            if previous and common_variant(previous):
                if common_variant(previous)==common_variant(selected):
                    return 0,0,"Essa escolha já está registrada. Use /status ou /proposta para acompanhar."
                return 0,0,"Já existe uma análise para a escolha anterior. Para mudar o tipo do projeto, abra um novo briefing com /orçamento."
            db.execute("""INSERT INTO followup_notes(request_id,chat,body,created) VALUES(?,?,?,?)
              ON CONFLICT(request_id) DO UPDATE SET body=excluded.body,created=excluded.created
              WHERE followup_notes.chat=excluded.chat""",(i,cid,selected,now))
            return 0,0,"Registrei a escolha no pedido mais recente: "+selected+". O SALES vai analisar. Use /status para acompanhar."
    if cmd in {"/en","/english"} or (cmd=="/start" and plain(content).startswith("en")):
        return 0,0,ai_consultor.english_welcome()
    if cmd in {"/tax","/tributario"}:
        return 0,0,ai_consultor.handle_tax_info(content or txt)
    if cmd in {"/diagnostico","/audit"}:
        return 0,0,ai_consultor.handle_diagnostic(content or txt)
    if cmd in {"/oportunidades","/radar"}:
        return waiting,0,ai_consultor.handle_opportunities()
    if cmd in {"/resumo","/digest"}:
        return waiting,0,ai_consultor.handle_daily_digest()
    if cmd in {"/whatsapp","/wa"}:
        return waiting,0,ai_consultor.handle_whatsapp_leads(content)
    if not waiting and not txt.startswith("/") and ai_consultor.URL_RE.search(txt):
        return 0,0,ai_consultor.handle_diagnostic(txt)
    if cmd=="/confirmar_escopo" or plain(txt).strip(" .!") in {"confirmar escopo","confirmo o escopo","confirmo escopo"}:
        return waiting,0,confirm_scope(db,cid,now,sales_cache(now))
    if cmd in {"/status","/andamento"} or plain(txt).strip(" ?.!") in {"status","andamento","status do pedido","como esta meu pedido"}:
        row=db.execute("""SELECT h.request_id,z.delivery,f.request_id FROM agent_handoffs h
             LEFT JOIN handoff_returns z ON z.request_id=h.request_id
             LEFT JOIN followup_notes f ON f.request_id=h.request_id
             WHERE h.chat=? ORDER BY h.request_id DESC LIMIT 1""",(cid,)).fetchone()
        if not row:return waiting,0,"Não há um briefing encaminhado. Use /orçamento e depois /encaminhar."
        state=status_map(now).get(status_key(row[0]))
        if row[2] is not None:
            info=db.execute("""SELECT json_extract(h.summary,'$.service'),f.body FROM agent_handoffs h
                 JOIN followup_notes f ON f.request_id=h.request_id AND f.chat=h.chat
                 WHERE h.request_id=? AND h.chat=?""",(row[0],cid)).fetchone()
            if info and info[0] in {"Site","Loja virtual","E-book"} and not project_variant(info[0],info[1]):
                question=("Responda “tenho texto” ou “preciso de redação” para eu continuar o e-book." if info[0]=="E-book"
                          else "Escolha vitrine ou loja virtual com carrinho para eu continuar o pedido atual.")
                return waiting,0,question
            preview=db.execute("SELECT confirmed,delivery FROM scope_previews WHERE request_id=? AND chat=?",(row[0],cid)).fetchone()
            if preview and preview[0] is not None:return waiting,0,"O escopo está confirmado. Use /contratar para ver o acesso ao portal. Ainda não há cobrança ou data confirmada."
            if preview and preview[1]=="sent":return waiting,0,"Enviei a prévia neste chat. Use /confirmar_escopo para confirmar só o escopo."
            return waiting,0,proposal_answer(db,cid,now)
        if row[1]=="sent":
            service=db.execute("SELECT json_extract(summary,'$.service') FROM agent_handoffs WHERE request_id=? AND chat=?",(row[0],cid)).fetchone()
            if service and service[0] in {"Site","Loja virtual"}:
                return waiting,0,"Para completar o pedido atual, escolha vitrine ou loja com carrinho."
            return waiting,0,"A pergunta para complementar o briefing foi enviada aqui. Pode responder nesta conversa."
        return waiting,0,STATUS_TEXT.get(state,"Seu pedido de encaminhamento foi recebido. Ainda não tenho um andamento confirmado.")
    if proposal_context(txt,cmd):
        return waiting,0,proposal_answer(db,cid,now)
    intent=commercial_intent(txt)
    if intent:
        return waiting,0,commercial_answer(db,cid,intent,now)
    faq=faq_route(cmd,txt)
    if faq: return waiting,0,faq
    if not waiting and not txt.startswith("/"):
        row=db.execute("""SELECT z.request_id FROM handoff_returns z JOIN agent_handoffs h ON h.request_id=z.request_id AND h.chat=z.chat
              WHERE z.chat=? AND z.delivery='sent' AND z.created>=?
              AND NOT EXISTS (SELECT 1 FROM followup_notes f WHERE f.request_id=z.request_id)
              ORDER BY z.created DESC LIMIT 1""",(cid,now-7*86400)).fetchone()
        if row:
            if not 4<=len(txt)<=1200 or re.search(SENSITIVE,txt):
                return 0,0,"Não registrei esse complemento. Envie uma resposta curta e não inclua dados sensíveis."
            db.execute("INSERT OR IGNORE INTO followup_notes VALUES(?,?,?,?)",(row[0],cid,txt,now))
            return 0,0,"Registrei seu complemento no pedido. Depois de analisar, use /proposta ou escreva “quero uma proposta” para consultar o andamento e o valor de referência."
    if cmd=="/suporte":
        db.execute("DELETE FROM quote_forward_consent WHERE chat=?",(cid,))
        db.execute("DELETE FROM quote_drafts WHERE chat=?",(cid,))
        waiting=2
        if not content.strip(): return 2,0,"Qual é a sua dúvida? Posso explicar a GAIA, os serviços ou como acessar o portal."
    elif cmd=="/orcamento_direto" or plain(txt).strip(" .?!")=="montar orcamento e encaminhar resumo":
        db.execute("DELETE FROM quote_drafts WHERE chat=?",(cid,))
        db.execute("""INSERT INTO quote_forward_consent VALUES(?,?) ON CONFLICT(chat)
                   DO UPDATE SET created=excluded.created""",(cid,now))
        return 1,0,("Vou montar o briefing e, ao final, enviar ao SALES apenas um resumo sem seus dados de contato. "
                    "Qual serviço você precisa? Pode usar /cancelar a qualquer momento.")
    elif cmd=="/orcamento":
        db.execute("DELETE FROM quote_forward_consent WHERE chat=?",(cid,))
        db.execute("DELETE FROM quote_drafts WHERE chat=?",(cid,))
        waiting=1
        if not content.strip(): return 1,0,"Qual serviço você precisa? Pode escrever, por exemplo, “E-book” ou “Landing page”."
    elif not txt.startswith("/"):
        content=txt
        if not waiting and (service_from(txt) or re.search(r"\b(orcamento|cotacao|quanto custa)\b",plain(txt))):
            waiting=1
    else:
        return waiting,0,"Não reconheci esse comando. Pode escrever sua dúvida normalmente. "+HELP
    content=content.strip()
    if not waiting:
        ai_ans = ai_consultor.consult_ai(txt)
        if ai_ans:
            return 0,0,ai_ans
        return 0,0,"Posso te explicar como a GAIA funciona ou montar um orçamento. Qual serviço ou dúvida você tem?"
    if len(content)>1200 or re.search(SENSITIVE,content):
        return waiting,0,"Não registrei essa mensagem. Envie até 1.200 caracteres e retire senhas, tokens ou dados financeiros."
    if waiting==2:
        if len(content)<8:return 2,0,"Pode descrever a dúvida com um pouco mais de detalhe?"
        db.execute("INSERT INTO requests VALUES(?,?,?,?,?)",(uid,cid,"support",content,now))
        return 0,0,"Não tenho resposta confirmada. Registrei a dúvida neste canal por até 30 dias. Envie /encaminhar_suporte para autorizar o envio apenas da categoria ao SUPPORT."
    prev=db.execute("SELECT service,goal FROM quote_drafts WHERE chat=?",(cid,)).fetchone()
    if not prev:
        service=service_from(content)
        if not service:return 1,0,"Qual serviço? "+MENU+" Se forem vários, escolha o principal para começarmos."
        db.execute("INSERT INTO quote_drafts VALUES(?,?,?,?)",(cid,service,"",now))
        return 1,0,"Entendi: "+service+". Qual é o objetivo? Conte em uma frase o que precisa entregar e para quem."
    service,goal=prev
    if not goal:
        if len(content)<8:
            examples={"Site":"Um site com página de serviços e botão de contato","E-book":"Um guia de 15 páginas para novos clientes","Loja virtual":"Uma loja com catálogo e carrinho"}
            return 1,0,"Pode detalhar a entrega e para quem é? Exemplo: “"+examples.get(service,"Quero apresentar meu negócio a novos clientes")+"”."
        db.execute("UPDATE quote_drafts SET goal=?,updated=? WHERE chat=?",(content,now,cid))
        return 1,0,"Qual é o prazo desejado? Pode informar uma data, um período como “duas semanas” ou “sem prazo”."
    prazo=plain(content)
    specific=(
        re.search(r"\b(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|[1-9]\d*)\s+(?:dias?|semanas?|mes(?:es)?)\b",prazo)
        or re.search(r"\b(?:[0-3]?\d/[01]?\d(?:/20\d{2})?|20\d{2}-[01]\d-[0-3]\d)\b",prazo)
        or re.search(r"\b(sem prazo|flexivel|hoje|amanha|urgente|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b",prazo)
    )
    if len(content)>120 or not specific:
        return 1,0,"Preciso de uma data ou de uma quantidade: por exemplo, “duas semanas”, “15/12” ou “sem prazo”."
    brief={"service":service,"goal":goal,"deadline_requested":content}
    body=json.dumps(brief,ensure_ascii=False)
    db.execute("INSERT INTO requests VALUES(?,?,?,?,?)",(uid,cid,"quote",body,now))
    granted=db.execute("SELECT 1 FROM quote_forward_consent WHERE chat=? AND created>=?",(cid,now-86400)).fetchone()
    db.execute("DELETE FROM quote_forward_consent WHERE chat=?",(cid,))
    db.execute("DELETE FROM quote_drafts WHERE chat=?",(cid,))
    if granted:
        summary=handoff_summary(brief)
        if summary and db.execute("INSERT OR IGNORE INTO agent_handoffs VALUES(?,?,?,?)",
              (uid,cid,json.dumps(summary,ensure_ascii=False),now)).rowcount:
            return 0,0,("Briefing de "+service+" registrado. Como você autorizou, deixei o resumo pronto para o SALES "
                        "sem precisar de /encaminhar. Acompanhe em /status. Isso não é proposta final nem cobrança.")
    return 0,0,"Briefing de "+service+" registrado neste canal por até 30 dias. Para mandar um resumo sem seus dados de contato ao agente comercial, envie /encaminhar. Nenhum preço ou prazo foi confirmado."

def process(db,u,now):
    uid=u.get("update_id")
    if type(uid) is not int or uid<0: return None
    with db:
        db.execute("""INSERT INTO cursors VALUES(1,?) ON CONFLICT(id)
                      DO UPDATE SET last_id=max(last_id,excluded.last_id)""",(uid,))
        msg=u.get("message") or {}
        chat=(msg.get("chat") or {})
        sender=(msg.get("from") or {})
        cid=chat.get("id")
        txt=msg.get("text")
        if chat.get("type")!="private" or type(cid) is not int or cid<=0 or sender.get("is_bot") is not False or sender.get("id")!=cid or not isinstance(txt,str):
            return None
        txt=txt.strip()
        if not txt: return None
        cmd,_,content=txt.partition(" ")
        cmd=command_name(cmd)
        prev=db.execute("SELECT waiting,muted FROM conversations WHERE chat=?",(cid,)).fetchone()
        waiting,muted=prev or (0,0)
        if muted and cmd not in {"/start","/apagar"}: return None
        n=db.execute("SELECT count(*) FROM events WHERE chat=? AND created>=?",(cid,now-3600)).fetchone()[0]
        if n>=60 and cmd not in {"/encaminhar","/status","/andamento","/confirmar_escopo","/encaminhar_suporte","/status_suporte","/parar","/apagar"}:
            previous=db.execute("SELECT last_at FROM rate_notice WHERE chat=?",(cid,)).fetchone()
            if previous and now-previous[0]<600: return None
            if not db.execute("INSERT OR IGNORE INTO events VALUES(?,?,?,'claimed')",(uid,cid,now)).rowcount: return None
            db.execute("""INSERT INTO rate_notice VALUES(?,?) ON CONFLICT(chat)
                          DO UPDATE SET last_at=excluded.last_at""",(cid,now))
            return cid,"Muitas mensagens na última hora. Aguarde um pouco; /encaminhar e /apagar continuam disponíveis.",uid
        added=db.execute("INSERT OR IGNORE INTO events VALUES(?,?,?,'claimed')",(uid,cid,now)).rowcount
        if not added: return None
        waiting,muted,reply=route(db,cid,uid,cmd,txt,content,waiting,now)
        db.execute("""INSERT INTO conversations VALUES(?,?,?,?) ON CONFLICT(chat)
                      DO UPDATE SET waiting=excluded.waiting,muted=excluded.muted,updated=excluded.updated""",(cid,waiting,muted,now))
        return cid,reply,uid

def run():
    creds=pathlib.Path(os.environ["CREDENTIALS_DIRECTORY"])/"telegram.token"
    token=creds.read_text().strip()
    verify(token)
    state=pathlib.Path(os.environ["STATE_DIRECTORY"])/"inbox.sqlite3"
    db=open_db(state)
    print("telegram worker ready for @"+BOT,flush=True)
    last_cleanup=0
    while True:
        try:
            now=int(time.time())
            if now-last_cleanup>=3600:
                with db: cleanup(db,now)
                last_cleanup=now
            deliver_returns(db,token,now)
            deliver_scope_previews(db,token,now)
            last=db.execute("SELECT last_id FROM cursors WHERE id=1").fetchone()
            params={"timeout":25,"allowed_updates":["message"],"limit":20}
            if last: params["offset"]=last[0]+1
            for u in api(token,"getUpdates",params):
                r=process(db,u,int(time.time()))
                if not r: continue
                cid,reply,uid=r
                status="sent"
                payload={"chat_id":cid,"text":reply}
                keyboard=reply_markup_for(reply)
                if keyboard:payload["reply_markup"]=keyboard
                try: api(token,"sendMessage",payload)
                except APIError as e:
                    status="unconfirmed"
                    print("reply unconfirmed: "+str(e),flush=True)
                with db: db.execute("UPDATE events SET delivery=? WHERE update_id=?",(status,uid))
        except APIError as e:
            print("telegram poll: "+str(e),flush=True)
            time.sleep(35 if str(e) in ("HTTP 409","HTTP 429") else 12)

def selftest():
    db=open_db(":memory:")
    def test(i,text,chat_type="private",cid=11):
        return process(db,{"update_id":i,"message":{"chat":{"type":chat_type,"id":cid},
                        "from":{"id":cid,"is_bot":False},"text":text}},10000+i)
    assert test(1,"/start") and test(1,"/start") is None
    assert test(2,"/start","group") is None
    found=test(3,"/serviços")[1]
    assert PORTAL in found and "execute-api." not in found
    assert command_name("/ORÇAMENTO@GaiaNemisisBot")=="/orcamento"
    assert "serviços digitais" in test(4,"Como funciona Gaia?")[1]
    assert test(5,"/orçamento") and "Qual é o objetivo" in test(6,"E-book")[1]
    assert db.execute("SELECT count(*) FROM requests").fetchone()[0]==0
    assert "Qual é o prazo" in test(7,"Guia de 15 páginas para novos clientes")[1]
    assert "quantidade" in test(8,"semanas")[1]
    assert "/encaminhar" in test(9,"duas semanas")[1]
    assert "encaminhamento registrada" in test(70,"/encaminhar")[1]
    row=db.execute("SELECT summary FROM agent_handoffs").fetchone()[0]
    assert json.loads(row)["service"]=="E-book" and "15 páginas" not in row
    assert "não vou duplicar" in test(71,"/encaminhar")[1].lower()
    kind,body=db.execute("SELECT kind,body FROM requests").fetchone()
    assert kind=="quote" and json.loads(body)["service"]=="E-book"
    assert test(10,"/suporte") and "serviços digitais" in test(11,"Como funciona Gaia?")[1]
    assert db.execute("SELECT count(*) FROM requests").fetchone()[0]==1
    assert test(12,"/suporte token: nunca") and db.execute("SELECT count(*) FROM requests").fetchone()[0]==1
    assert test(13,"/apagar") and db.execute("SELECT count(*) FROM requests").fetchone()[0]==0
    assert test(14,"Olá") is None and test(15,"/start")
    assert "Qual é o objetivo" in test(16,"Quero orçamento para loja virtual",cid=22)[1]
    assert test(17,"/cancelar",cid=22) and db.execute("SELECT count(*) FROM quote_drafts").fetchone()[0]==0
    assert db.execute("SELECT last_id FROM cursors WHERE id=1").fetchone()==(71,)
    assert db.execute("SELECT count(*) FROM agent_handoffs").fetchone()[0]==0
    with db:cleanup(db,10020+WINDOW)
    assert db.execute("SELECT count(*) FROM requests").fetchone()[0]==0
    for i in range(100,160): assert test(i,"Oi",cid=33)
    assert "Muitas mensagens" in test(160,"Oi",cid=33)[1]
    assert test(161,"Oi",cid=33) is None
    assert "Ainda não há" in test(162,"/encaminhar",cid=33)[1]
    cid=81
    assert test(200,"Quero um site",cid=cid) and test(201,"Uma vitrine para nossos produtos",cid=cid)
    assert test(202,"1 semana",cid=cid) and test(203,"/encaminhar",cid=cid)
    assert take_returns(db,10204,{status_key(202):"blocked"})==[]
    fake=take_returns(db,10204,{status_key(202):"clarify"})
    assert len(fake)==1 and fake[0][1]==cid and "carrinho" in fake[0][2]
    assert take_returns(db,10205,{status_key(202):"clarify"})==[]
    with db:db.execute("UPDATE handoff_returns SET delivery='sent' WHERE request_id=202")
    assert "Registrei a escolha" in test(204,"Vitrine, sem carrinho",cid=cid)[1]
    assert "catálogo" in test(205,"/status",cid=cid)[1]
    assert proposal_context("QUERO UMA PROPOSTA","quero")
    cat={"items":{second_key(202):"drafting"},"catalog":{"SITE":{"price_cents":99700,"currency":"BRL"}}}
    assert "R$ 997,00" in proposal_answer(db,cid,10205,cat)
    assert "R$" not in proposal_answer(db,cid,10205,{**cat,"items":{second_key(202):"blocked"}})
    assert "Não há" in test(206,"/status",cid=82)[1]
    assert choose_scope_previews(db,10207,cat)==[]
    good={**cat,"items":{second_key(202):"clarify"}}
    out=choose_scope_previews(db,10207,good)
    assert len(out)==1 and out[0][1]==cid and "R$ 997,00" in out[0][2]
    assert choose_scope_previews(db,10208,good)==[]
    with db:db.execute("UPDATE scope_previews SET delivery='sent' WHERE request_id=202")
    assert reply_markup_for(proposal_answer(db,cid,10208,good))==SCOPE_KEYS
    assert "/confirmar_escopo" not in proposal_answer(db,cid,10208+4*86400,good)
    assert "/confirmar_escopo" not in proposal_answer(db,cid,10208,{**good,"catalog":{"SITE":{"price_cents":99800,"currency":"BRL"}}})
    assert "/confirmar_escopo" not in proposal_answer(db,82,10208,good)
    assert "não há" in confirm_scope(db,82,10208,good)
    assert "revalidada" in confirm_scope(db,cid,10208,{**good,"catalog":{}})
    with db: assert "Confirmei" in confirm_scope(db,cid,10208,good)
    assert "já foi confirmado" in confirm_scope(db,cid,10209,good)
    handoff=portal_step(db,cid,10209)
    assert proposal_answer(db,cid,10209,good)==handoff
    assert PORTAL not in proposal_answer(db,cid,10209,{**good,"items":{second_key(202):"blocked"}})
    assert PORTAL+"contratar" in handoff and "Site profissional" in handoff
    assert "Nenhuma cobrança foi criada aqui" in handoff
    assert PORTAL not in portal_step(db,82,10209)
    assert reply_markup_for("Escolha vitrine ou loja virtual com carrinho.")==CHOICE_KEYS
    assert reply_markup_for("Responda: vitrine ou loja com carrinho?")==CHOICE_KEYS
    assert reply_markup_for("Responda “tenho texto” ou “preciso de redação”.")==EBOOK_KEYS
    assert reply_markup_for(out[0][2])==SCOPE_KEYS
    sent=[]
    real_choose,real_api=globals()["choose_scope_previews"],globals()["api"]
    try:
        globals()["choose_scope_previews"]=lambda *_: [(202,cid,out[0][2])]
        globals()["api"]=lambda _token,method,payload: sent.append((method,payload))
        deliver_scope_previews(db,"not-a-token",10209)
    finally:
        globals()["choose_scope_previews"],globals()["api"]=real_choose,real_api
    assert len(sent)==1 and sent[0][0]=="sendMessage" and sent[0][1]["reply_markup"]==SCOPE_KEYS
    assert reply_markup_for("Use /contratar para consultar o portal.")==PORTAL_KEYS
    assert ebook_variant("Preciso de redação")=="redação a avaliar"
    assert project_variant("E-book","tenho texto")=="EBOOK"
    assert project_variant("E-book","vitrine") is None
    assert "/encaminhar_suporte" in test(215,"/suporte Não consigo entrar no portal",cid=90)[1]
    assert db.execute("SELECT count(*) FROM support_handoffs").fetchone()[0]==0
    assert "acesso ao portal" in test(216,"/encaminhar_suporte",cid=90)[1]
    assert db.execute("SELECT topic FROM support_handoffs").fetchone()==("acesso ao portal",)
    assert "já foi encaminhado" in test(217,"/encaminhar_suporte",cid=90)[1]
    assert "Não há" in test(218,"/status_suporte",cid=91)[1]
    assert "não uma data de entrega confirmada" in test(219,"Qual é o prazo?",cid=81)[1]
    assert "Não tenho desconto" in test(220,"Tem desconto?",cid=81)[1]
    assert "Não inclui carrinho" in test(221,"O que está incluso?",cid=81)[1]
    assert "Ainda não tenho um briefing" in test(222,"Quanto custa?",cid=92)[1]
    assert commercial_intent("Vocês aceitam pagamentos via Pix?") is None
    assert "briefing de E-book" in test(223,"/start ebook_portal",cid=93)[1]
    assert "prazo" in test(224,"Guia para novos clientes",cid=93)[1]
    assert "registrado" in test(225,"duas semanas",cid=93)[1]
    assert test(226,"/start ebook_portal",cid=93)
    assert db.execute("SELECT entry,count(*) FROM acquisition_starts GROUP BY entry").fetchall()==[("ebook_portal",1)]
    assert "briefing de" not in test(227,"/start origem_nao_autorizada",cid=94)[1]
    assert test(228,"/apagar",cid=93)
    assert db.execute("SELECT count(*) FROM acquisition_starts").fetchone()[0]==0
    assert reply_markup_for(test(229,"/start",cid=95)[1])==QUOTE_START_KEYS
    assert "Qual serviço" in test(230,"Montar orçamento e encaminhar resumo",cid=95)[1]
    assert test(231,"site",cid=95) and test(232,"Apresentar os produtos para novos clientes",cid=95)
    assert db.execute("SELECT count(*) FROM agent_handoffs WHERE chat=95").fetchone()[0]==0
    assert "sem precisar de /encaminhar" in test(233,"duas semanas",cid=95)[1]
    assert db.execute("SELECT count(*) FROM agent_handoffs WHERE chat=95").fetchone()[0]==1
    assert db.execute("SELECT count(*) FROM quote_forward_consent WHERE chat=95").fetchone()[0]==0
    assert test(234,"/orcamento_direto",cid=96) and test(235,"/cancelar",cid=96)
    assert db.execute("SELECT count(*) FROM quote_forward_consent WHERE chat=96").fetchone()[0]==0
    assert test(236,"/orcamento",cid=97) and test(237,"e-book",cid=97) and test(238,"Guia para novos clientes",cid=97)
    assert "envie /encaminhar" in test(239,"duas semanas",cid=97)[1]
    assert db.execute("SELECT count(*) FROM agent_handoffs WHERE chat=97").fetchone()[0]==0
    print("Telegram conversation tests: PASS (per-request consent, internal handoff, cancellation, no forced consent)")
if __name__=="__main__":
    try:
        if sys.argv[1:]==["--self-test"]: selftest()
        elif sys.argv[1:]==["--verify-token-stdin"]: verify(sys.stdin.readline().strip()); print("Token confirmado para @"+BOT+".")
        elif not sys.argv[1:]: run()
        else: raise SystemExit(2)
    except StopSetup as exc: print(str(exc),file=sys.stderr);raise SystemExit(2)

