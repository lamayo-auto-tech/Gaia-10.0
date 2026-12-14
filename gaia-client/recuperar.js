"use strict";

const $=id=>document.getElementById(id);

let token=new URLSearchParams(
    location.hash.slice(1)
).get("token");

if (location.hash) {

    history.replaceState(
        null,"",location.pathname
    );

}

if (
    typeof token==="string"
    && token.length>=20
    && token.length<=512
) {

    $("request").hidden=true;
    $("reset").hidden=false;

} else {

    token=null;

}

async function send(route,body) {

    const response=await fetch(route,{
        method:"POST",
        headers:{
            "Content-Type":"application/json"
        },
        credentials:"same-origin",
        redirect:"error",
        cache:"no-store",
        body:JSON.stringify(body),
        signal:AbortSignal.timeout(25000)
    });

    let data={};

    try {

        data=await response.json();

    } catch {}

    return {
        status:response.status,
        data
    };

}

$("request").addEventListener(
    "submit",
    async event=>{

        event.preventDefault();

        const button=event.target.querySelector(
            "button"
        );

        button.disabled=true;

        $("status").textContent="Processando...";

        try {

            const result=await send(
                "/auth/forgot-password",
                {
                    email:$("email").value.trim()
                }
            );

            if (result.status===202) {

                $("status").textContent=
                    "Se a conta estiver apta, você receberá as instruções por e-mail.";

            } else {

                $("status").textContent=
                    "Não foi possível solicitar a recuperação. Tente novamente mais tarde.";

            }

        } catch {

            $("status").textContent=
                "Serviço temporariamente indisponível.";

        } finally {

            button.disabled=false;

        }

    }
);

$("retry-request")?.addEventListener("click",()=>{
    token=null;
    $("reset").hidden=true;
    $("retry-request").hidden=true;
    $("request").hidden=false;
    $("status").textContent="Informe seu e-mail cadastrado para receber um novo link de recuperação.";
    $("email").focus();
});

$("reset").addEventListener(
    "submit",
    async event=>{

        event.preventDefault();

        if ($("password").value.length<12) {

            $("status").textContent=
                "A nova senha deve ter pelo menos 12 caracteres.";

            return;

        }

        if (
            $("password").value!==$("confirmation").value
        ) {

            $("status").textContent=
                "As senhas não coincidem.";

            return;

        }

        const button=event.target.querySelector(
            "button"
        );

        button.disabled=true;

        try {

            const result=await send(
                "/auth/reset-password",
                {
                    token,
                    senha:$("password").value
                }
            );

            if (
                result.status===200
                && result.data.success===true
            ) {

                token=null;

                $("reset").hidden=true;

                $("status").textContent=
                    "Senha redefinida. Entre novamente na sua conta.";

            } else {

                $("status").textContent=
                    "Este link expirou ou já foi utilizado, ou a senha não atende aos requisitos (mínimo 12 caracteres). Solicite um novo link abaixo.";

                const retry=$("retry-request");
                if (retry) retry.hidden=false;

            }

        } catch {

            $("status").textContent=
                "Serviço temporariamente indisponível.";

        } finally {

            $("password").value="";
            $("confirmation").value="";

            button.disabled=false;

        }

    }
);
