import os
import sys
import re
import json
import base64
import urllib.request
import urllib.parse

from pathlib import Path
from email.message import EmailMessage

TOKEN_URL=(
    "https://oauth2.googleapis.com/token"
)

SEND_URL=(
    "https://gmail.googleapis.com/gmail/v1/"
    "users/me/messages/send"
)

CREDENTIALS=Path(
    "/run/credentials/"
    "gaia-nemisis-auth.service"
)

class NoRedirect(
    urllib.request.HTTPRedirectHandler
):

    def redirect_request(
        self,*args,**kwargs
    ):
        return None

opener=urllib.request.build_opener(
    urllib.request.ProxyHandler({}),
    NoRedirect()
)

def request_json(url,data,headers):

    request=urllib.request.Request(
        url,
        data=data,
        headers=headers,
        method="POST"
    )

    with opener.open(
        request,timeout=6
    ) as response:

        return json.loads(
            response.read(1000000)
        )

def valid_email(email):

    return (
        isinstance(email,str)
        and len(email)<=254
        and re.fullmatch(
            r"[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+",
            email
        ) is not None
    )

def valid_origin(origin):

    parsed=urllib.parse.urlsplit(origin)

    return (
        parsed.scheme=="https"
        and bool(parsed.hostname)
        and not parsed.username
        and not parsed.password
        and not parsed.query
        and not parsed.fragment
        and parsed.path in ("","/")
        and parsed.port in (None,443)
    )

def create_message(email,token,origin):

    if not valid_email(email):

        raise ValueError(
            "Invalid recipient"
        )

    if (
        not isinstance(token,str)
        or not 20<=len(token)<=512
        or any(
            ord(x)<32
            for x in token
        )
    ):

        raise ValueError(
            "Invalid token"
        )

    if not valid_origin(origin):

        raise ValueError(
            "Invalid HTTPS origin"
        )

    link=(
        origin.rstrip("/")
        +"/recuperar.html#"
        +urllib.parse.urlencode({
            "token":token
        })
    )

    message=EmailMessage()

    message["To"]=email

    message["Subject"]=(
        "GAIA NEMISIS | Recuperacao de acesso"
    )

    message.set_content(
        "Recebemos uma solicitacao de recuperacao "
        "de acesso a sua conta GAIA NEMISIS.\n\n"
        "Para redefinir sua senha, acesse:\n\n"
        +link
        +"\n\nSe voce nao solicitou esta alteracao, "
        "ignore esta mensagem.\n\n"
        "Nunca compartilhe o link com terceiros."
    )

    return base64.urlsafe_b64encode(
        message.as_bytes()
    ).decode()

def access_token(credentials):

    for name in (
        "client_id",
        "client_secret",
        "refresh_token"
    ):

        if not isinstance(
            credentials.get(name),str
        ) or not credentials[name]:

            raise ValueError(
                "OAuth configuration incomplete"
            )

    payload=urllib.parse.urlencode({
        "client_id":credentials["client_id"],
        "client_secret":credentials["client_secret"],
        "refresh_token":credentials["refresh_token"],
        "grant_type":"refresh_token"
    }).encode()

    result=request_json(
        TOKEN_URL,
        payload,
        {
            "Content-Type":
                "application/x-www-form-urlencoded"
        }
    )

    token=result.get("access_token")

    if not isinstance(token,str) or not token:

        raise RuntimeError(
            "OAuth refresh rejected"
        )

    return token

def send(credentials,email,token,origin):

    raw=create_message(
        email,token,origin
    )

    oauth=access_token(credentials)

    result=request_json(
        SEND_URL,
        json.dumps({"raw":raw}).encode(),
        {
            "Authorization":"Bearer "+oauth,
            "Content-Type":"application/json"
        }
    )

    if not isinstance(
        result.get("id"),str
    ) or not result["id"]:

        raise RuntimeError(
            "Gmail did not confirm submission"
        )

def selftest():

    from email import policy
    from email.parser import BytesParser

    token="internal-qa-token-"+("a"*32)

    raw=create_message(
        "qa@example.invalid",
        token,
        "https://example.invalid"
    )

    decoded=BytesParser(
        policy=policy.default
    ).parsebytes(
        base64.urlsafe_b64decode(raw)
    )

    assert decoded["To"]=="qa@example.invalid"

    assert token in decoded.get_content()

    rejected=False

    try:

        create_message(
            "qa@example.invalid\nBcc: another@example.invalid",
            token,
            "https://example.invalid"
        )

    except ValueError:

        rejected=True

    assert rejected

    rejected=False

    try:

        create_message(
            "qa@example.invalid",
            token,
            "http://example.invalid"
        )

    except ValueError:

        rejected=True

    assert rejected

    print("MIME E VALIDACOES DE SEGURANCA: APROVADOS")
    print("NENHUM EMAIL ENVIADO")

if "--selftest" in sys.argv:

    selftest()

else:

    try:

        config=json.loads(
            (CREDENTIALS/"gmail-config.json").read_text()
        )

        credentials=json.loads(
            (CREDENTIALS/"gmail-oauth.json").read_text()
        )

        payload=json.loads(
            sys.stdin.buffer.read(16384)
        )

        send(
            credentials,
            payload["email"],
            payload["token"],
            config["origin"]
        )

    except Exception:

        # Nao registrar credenciais, destinatarios
        # ou tokens em logs.

        print(
            "GAIA_RECOVERY_MAIL_ERROR",
            file=sys.stderr
        )

        raise SystemExit(1)
