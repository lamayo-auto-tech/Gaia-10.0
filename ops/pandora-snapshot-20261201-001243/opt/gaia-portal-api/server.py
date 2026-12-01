import json
import re
import subprocess
import urllib.request
import urllib.error

from http.server import (
    BaseHTTPRequestHandler,
    ThreadingHTTPServer
)

ISSUER="gaia-nemisis-auth"

AUTH="http://127.0.0.1:3101/auth/me"

class NoRedirect(
    urllib.request.HTTPRedirectHandler
):

    def redirect_request(self,*args,**kwargs):
        return None

opener=urllib.request.build_opener(
    urllib.request.ProxyHandler({}),
    NoRedirect()
)

def identity(token):

    request=urllib.request.Request(
        AUTH,
        headers={
            "Authorization":token,
            "Accept":"application/json"
        }
    )

    try:

        with opener.open(
            request,timeout=8
        ) as response:

            if response.status!=200:
                return None

            data=json.loads(
                response.read(16384)
            )

    except urllib.error.HTTPError as error:

        if error.code in (401,403):
            return None

        raise

    user=data.get("data",{})

    subject=user.get("account_subject")

    if (
        data.get("success") is not True
        or user.get("email_verified") is not True
        or not isinstance(subject,str)
        or not re.fullmatch(
            r"[a-f0-9]{8}-[a-f0-9]{4}-"
            r"[a-f0-9]{4}-[a-f0-9]{4}-"
            r"[a-f0-9]{12}",
            subject,re.I
        )
    ):
        return None

    return subject.lower()

def summary(subject):

    query="""
SELECT coalesce(json_agg(q),'[]'::json)
FROM (
    SELECT
        project_count,
        open_tickets
    FROM gaia_portal_v1.read_account_summary(
        :'issuer',
        :'subject'
    )
) q;
"""

    result=subprocess.run(
        [
            "psql",
            "-X","-qAt",
            "-h","/var/run/postgresql",
            "-d","gaia_nemisis",
            "-v","ON_ERROR_STOP=1",
            "-v","issuer="+ISSUER,
            "-v","subject="+subject
        ],
        input=query,
        capture_output=True,
        text=True,
        timeout=10,
        check=True,
        env={
            "PATH":"/usr/bin:/bin",
            "PGOPTIONS":
                "-c default_transaction_read_only=on "
                "-c statement_timeout=5000"
        }
    )

    rows=json.loads(result.stdout)

    if len(rows)>1:
        raise RuntimeError(
            "Vinculo duplicado"
        )

    if not rows:

        return {
            "linked":False,
            "project_count":0,
            "open_tickets":0
        }

    return {
        "linked":True,
        "project_count":int(
            rows[0]["project_count"]
        ),
        "open_tickets":int(
            rows[0]["open_tickets"]
        )
    }

class Handler(BaseHTTPRequestHandler):

    def log_message(self,*args):
        pass

    def reply(self,status,data):

        content=json.dumps(
            data,ensure_ascii=False
        ).encode()

        self.send_response(status)
        self.send_header(
            "Content-Type","application/json"
        )
        self.send_header(
            "Cache-Control","no-store"
        )
        self.send_header(
            "X-Content-Type-Options","nosniff"
        )
        self.send_header(
            "Content-Length",str(len(content))
        )
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):

        if self.headers.get("Host")!="127.0.0.1:8093":

            return self.reply(403,{
                "success":False
            })

        if self.path=="/health":

            return self.reply(200,{
                "status":"online"
            })

        if self.path!="/api/portal/resumo":

            return self.reply(404,{
                "success":False
            })

        token=self.headers.get(
            "Authorization",""
        )

        if not re.fullmatch(
            r"Bearer [A-Za-z0-9._-]{20,4096}",
            token
        ):

            return self.reply(401,{
                "success":False
            })

        try:

            subject=identity(token)

            if subject is None:

                return self.reply(403,{
                    "success":False
                })

            data=summary(subject)

            return self.reply(200,{
                "success":True,
                "data":data
            })

        except Exception:

            return self.reply(503,{
                "success":False
            })

ThreadingHTTPServer(
    ("127.0.0.1",8093),
    Handler
).serve_forever()
