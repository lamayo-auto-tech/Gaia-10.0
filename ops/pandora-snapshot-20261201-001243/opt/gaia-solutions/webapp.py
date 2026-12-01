import os
import sys
import json
import uuid
import sqlite3
import tempfile
import threading
import urllib.request

from pathlib import Path
from http.server import (
    BaseHTTPRequestHandler,
    ThreadingHTTPServer
)

BASE=Path(__file__).resolve().parent

SPEC=json.loads(
    (BASE/"spec.json").read_text()
)

MODE=SPEC["mode"]

CATALOG={
    x["code"]:x
    for x in SPEC.get("catalog",[])
}

def database(path):

    db=sqlite3.connect(path,timeout=10)

    db.execute("""
        CREATE TABLE IF NOT EXISTS records (
            id TEXT PRIMARY KEY,
            body TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL
                DEFAULT CURRENT_TIMESTAMP
        )
    """)

    return db

def create_server(port,path):

    class Handler(BaseHTTPRequestHandler):

        def log_message(self,*args):
            pass

        def reply(self,code,value):

            if isinstance(value,bytes):

                body=value
                mime="text/html; charset=utf-8"

            else:

                body=json.dumps(
                    value,ensure_ascii=False
                ).encode()

                mime="application/json"

            self.send_response(code)

            self.send_header(
                "Content-Type",mime
            )

            self.send_header(
                "Content-Length",str(len(body))
            )

            self.send_header(
                "Cache-Control","no-store"
            )

            self.send_header(
                "X-Content-Type-Options","nosniff"
            )

            self.send_header(
                "X-Frame-Options","DENY"
            )

            self.end_headers()

            self.wfile.write(body)

        def valid_host(self):

            expected=(
                "127.0.0.1:"
                +str(self.server.server_port)
            )

            if self.headers.get("Host")!=expected:
                return False

            origin=self.headers.get("Origin")

            return (
                not origin
                or origin=="http://"+expected
            )

        def do_GET(self):

            if not self.valid_host():
                return self.reply(403,{})

            if self.path=="/":

                return self.reply(
                    200,
                    (BASE/"index.html").read_bytes()
                )

            if self.path=="/catalog" and MODE=="ECOMMERCE":

                return self.reply(
                    200,list(CATALOG.values())
                )

            if self.path=="/records":

                with database(path) as db:

                    rows=db.execute("""
                        SELECT id,body,status
                        FROM records
                        ORDER BY created_at,id
                        LIMIT 100
                    """).fetchall()

                return self.reply(200,[
                    {
                        "id":r[0],
                        "data":json.loads(r[1]),
                        "status":r[2]
                    }
                    for r in rows
                ])

            return self.reply(404,{})

        def do_POST(self):

            if not self.valid_host():
                return self.reply(403,{})

            try:

                if self.headers.get_content_type()!="application/json":

                    return self.reply(415,{})

                size=int(
                    self.headers.get(
                        "Content-Length","0"
                    )
                )

                if not 2<=size<=16384:
                    raise ValueError()

                body=json.loads(
                    self.rfile.read(size)
                )

                if not isinstance(body,dict):
                    raise ValueError()

                if MODE=="ECOMMERCE" and self.path=="/quote":

                    items=body.get("items")

                    if not isinstance(items,list):
                        raise ValueError()

                    if not 1<=len(items)<=50:
                        raise ValueError()

                    total=0
                    normalized=[]
                    seen=set()

                    for item in items:

                        code=item["code"]
                        qty=item["quantity"]

                        if code in seen:
                            raise ValueError()

                        if code not in CATALOG:
                            raise ValueError()

                        if type(qty) is not int:
                            raise ValueError()

                        if not 1<=qty<=100:
                            raise ValueError()

                        seen.add(code)

                        cents=CATALOG[code]["cents"]

                        total+=cents*qty

                        normalized.append({
                            "code":code,
                            "quantity":qty,
                            "unit_cents":cents
                        })

                    return self.create({
                        "items":normalized,
                        "total_cents":total,
                        "currency":"BRL",
                        "payment_status":"not_charged"
                    },"quote")

                if MODE=="SYSTEM" and self.path=="/tickets":

                    title=body.get("title")

                    if not isinstance(title,str):
                        raise ValueError()

                    title=title.strip()

                    if not 3<=len(title)<=160:
                        raise ValueError()

                    return self.create({
                        "title":title
                    },"open")

                if MODE=="SYSTEM" and self.path=="/close":

                    record=str(
                        uuid.UUID(body["id"])
                    )

                    with database(path) as db:

                        updated=db.execute("""
                            UPDATE records
                            SET status='closed'
                            WHERE id=? AND status='open'
                        """,(record,)).rowcount

                    return self.reply(
                        200 if updated==1 else 404,
                        {"updated":updated}
                    )

                return self.reply(404,{})

            except (
                ValueError,KeyError,
                TypeError,json.JSONDecodeError
            ):

                return self.reply(400,{
                    "error":"invalid_input"
                })

        def create(self,data,status):

            identifier=str(uuid.uuid4())

            with database(path) as db:

                db.execute("""
                    INSERT INTO records
                    (id,body,status)
                    VALUES (?,?,?)
                """,(
                    identifier,
                    json.dumps(data),
                    status
                ))

            self.reply(201,{
                "id":identifier,
                "data":data,
                "status":status
            })

    return ThreadingHTTPServer(
        ("127.0.0.1",port),Handler
    )

def selftest():

    with tempfile.TemporaryDirectory() as work:

        path=Path(work)/"qa.sqlite3"

        server=create_server(0,path)

        thread=threading.Thread(
            target=server.serve_forever,
            daemon=True
        )

        thread.start()

        url=(
            "http://127.0.0.1:"
            +str(server.server_port)
        )

        def call(route,data=None):

            request=urllib.request.Request(
                url+route,
                data=(
                    json.dumps(data).encode()
                    if data is not None
                    else None
                ),
                headers={
                    "Content-Type":"application/json"
                }
            )

            try:

                with urllib.request.urlopen(
                    request,timeout=5
                ) as response:

                    return (
                        response.status,
                        json.loads(response.read())
                    )

            except urllib.error.HTTPError as error:

                return error.code,{}

        try:

            if MODE=="ECOMMERCE":

                status,items=call("/catalog")

                assert status==200 and items

                item=items[0]

                status,order=call(
                    "/quote",
                    {"items":[{
                        "code":item["code"],
                        "quantity":2
                    }]}
                )

                assert status==201

                assert order["data"]["total_cents"]==2*item["cents"]

                assert order["data"]["payment_status"]=="not_charged"

                status,_=call(
                    "/quote",
                    {"items":[{
                        "code":item["code"],
                        "quantity":-1
                    }]}
                )

                assert status==400

            else:

                status,order=call(
                    "/tickets",
                    {"title":"Ordem de homologacao isolada"}
                )

                assert status==201

                status,closed=call(
                    "/close",
                    {"id":order["id"]}
                )

                assert status==200

                assert closed["updated"]==1

            status,rows=call("/records")

            assert status==200

            assert len(rows)==1

            if MODE=="SYSTEM":
                assert rows[0]["status"]=="closed"

            with database(path) as db:

                assert db.execute(
                    "PRAGMA integrity_check"
                ).fetchone()[0]=="ok"

            print(MODE,"TESTES HTTP E SQLITE APROVADOS")

        finally:

            server.shutdown()
            server.server_close()
            thread.join()

if "--selftest" in sys.argv:

    selftest()

else:

    port=int(
        os.environ.get("PORT","8088")
    )

    create_server(
        port,
        Path.cwd()/"application.sqlite3"
    ).serve_forever()
