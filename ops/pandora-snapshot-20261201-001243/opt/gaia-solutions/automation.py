import csv
import sys
import json
import tempfile

from pathlib import Path
from decimal import Decimal, InvalidOperation

def consolidate(source,target):

    totals={}
    seen=set()
    rows=0

    with source.open(
        encoding="utf-8-sig",
        newline=""
    ) as file:

        reader=csv.DictReader(file)

        if reader.fieldnames!=[
            "id","categoria","valor"
        ]:

            raise ValueError(
                "Cabecalho invalido"
            )

        for row in reader:

            identifier=row["id"].strip()
            category=row["categoria"].strip()

            if not identifier or identifier in seen:

                raise ValueError(
                    "Identificador duplicado ou vazio"
                )

            if not category or len(category)>120:

                raise ValueError(
                    "Categoria invalida"
                )

            try:

                value=Decimal(
                    row["valor"].replace(",",".")
                )

            except InvalidOperation:

                raise ValueError(
                    "Valor invalido"
                )

            if (
                not value.is_finite()
                or value<0
                or value>Decimal("100000000")
                or value!=value.quantize(
                    Decimal("0.01")
                )
            ):

                raise ValueError(
                    "Valor fora do limite"
                )

            seen.add(identifier)

            cents=int(value*100)

            totals[category]=(
                totals.get(category,0)
                +cents
            )

            rows+=1

            if rows>100000:
                raise ValueError(
                    "Arquivo muito extenso"
                )

    result={
        "currency":"BRL",
        "rows":rows,
        "total_cents":sum(totals.values()),
        "categories":dict(
            sorted(totals.items())
        )
    }

    if target.exists():

        raise FileExistsError(
            "Saida ja existe"
        )

    with target.open(
        "x",encoding="utf-8"
    ) as file:

        json.dump(
            result,file,
            ensure_ascii=False,
            indent=2
        )

    return result

if "--selftest" in sys.argv:

    with tempfile.TemporaryDirectory() as temp:

        root=Path(temp)

        source=root/"input.csv"
        target=root/"report.json"

        source.write_text(
            "id,categoria,valor\n"
            "qa1,Servicos,10.25\n"
            "qa2,Servicos,20.75\n"
            "qa3,Produtos,5.00\n"
        )

        result=consolidate(source,target)

        assert result["rows"]==3

        assert result["total_cents"]==3600

        assert json.loads(
            target.read_text()
        )==result

        source.write_text(
            "id,categoria,valor\n"
            "qa1,Servicos,10.25\n"
            "qa1,Servicos,20.75\n"
        )

        rejected=False

        try:

            consolidate(
                source,root/"invalid.json"
            )

        except ValueError:

            rejected=True

        assert rejected

        assert not (
            root/"invalid.json"
        ).exists()

        print(
            "AUTOMATION TESTES DE PROCESSAMENTO APROVADOS"
        )

else:

    if len(sys.argv)!=3:

        raise SystemExit(
            "Uso: python3 automation.py entrada.csv saida.json"
        )

    result=consolidate(
        Path(sys.argv[1]),
        Path(sys.argv[2])
    )

    print(
        json.dumps(
            result,ensure_ascii=False
        )
    )
