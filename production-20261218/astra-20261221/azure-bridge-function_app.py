import json, os, time, urllib.request, urllib.parse
import azure.functions as func

app = func.FunctionApp(http_auth_level=func.AuthLevel.FUNCTION)
SUB = "270259ad-aac5-4d76-9ddc-a44bd316606d"
RG_VM = "RG-VM-A10-DAVID"
VM = "vm-a10-david"
NSG = "vm-a10-david-nsg"

def token(resource="https://management.azure.com"):
    ep = os.environ.get("IDENTITY_ENDPOINT")
    hdr = os.environ.get("IDENTITY_HEADER")
    if not ep:
        raise RuntimeError("managed identity endpoint missing")
    q = urllib.parse.urlencode({"resource": resource, "api-version": "2019-08-01"})
    req = urllib.request.Request(f"{ep}?{q}", headers={"X-IDENTITY-HEADER": hdr, "Metadata": "true"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)["access_token"]

def arm(method, path, body=None, absolute_url=None, resource="https://management.azure.com"):
    url = absolute_url or f"https://management.azure.com{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": f"Bearer {token(resource)}",
        "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read().decode()
            return r.status, json.loads(raw) if raw else {}, dict(r.headers.items())
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw) if raw else {}, dict(e.headers.items())
        except Exception:
            return e.code, {"raw": raw[:500]}, dict(e.headers.items())

def vm_path(suffix=""):
    return (f"/subscriptions/{SUB}/resourceGroups/{RG_VM}/providers/Microsoft.Compute"
            f"/virtualMachines/{VM}{suffix}?api-version=2024-03-01")


def _summarize(items, keys=("id", "name", "type", "location", "kind", "sku")):
    out = []
    for it in items or []:
        row = {k: it.get(k) for k in keys if it.get(k) is not None}
        props = it.get("properties") or {}
        for k in ("provisioningState", "resourceGroup", "dataLocation", "hostName", "endpoint",
                  "ipAddress", "ipAllocationMethod", "addressSpace", "storageAccount",
                  "workspaceKind", "apiKeyEnabled", "providers", "customSubDomainName",
                  "publicNetworkAccess", "disableLocalAuth", "currentSpend", "amount",
                  "timeGrain", "category", "notifications", "timePeriod"):
            if props.get(k) is not None:
                row[k] = props.get(k)
        out.append(row)
    return out

def _list_op(op, path, keys=("id", "name", "type", "location", "kind", "sku")):
    code, body, _h = arm("GET", path)
    items = body.get("value", []) if isinstance(body, dict) else []
    return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "count": len(items),
                                         "items": _summarize(items, keys),
                                         "error": (body.get("error") if code >= 400 and isinstance(body, dict) else None)}),
                             mimetype="application/json")

LOCATIONS = ("eastus", "eastus2", "southcentralus", "westus2", "australiaeast", "brazilsouth")

@app.route(route="bridge", methods=["POST"])
def bridge(req: func.HttpRequest) -> func.HttpResponse:
    try:
        payload = req.get_json()
    except Exception:
        payload = {}
    op = payload.get("op", "")
    try:
        if op == "vm_status":
            code, body, _headers = arm("GET", vm_path("/instanceView"))
            statuses = body.get("statuses", [])
            power = next((s.get("displayStatus") for s in statuses if s.get("code", "").startswith("PowerState")), None)
            return func.HttpResponse(json.dumps({"op": op, "power": power, "statuses": statuses}), mimetype="application/json")
        if op == "health":
            return func.HttpResponse(json.dumps({"op": op, "ok": True, "bridge": "muse-bridge-david", "version": "2026-12-22.6"}), mimetype="application/json")
        if op == "vm_details":
            code, body, _headers = arm("GET", vm_path())
            props = body.get("properties", {})
            storage = props.get("storageProfile", {})
            details = {
                "name": body.get("name"),
                "location": body.get("location"),
                "vm_size": props.get("hardwareProfile", {}).get("vmSize"),
                "computer_name": props.get("osProfile", {}).get("computerName"),
                "image_reference": storage.get("imageReference", {}),
                "os_disk": {k: storage.get("osDisk", {}).get(k) for k in ("name", "osType", "diskSizeGB", "managedDisk")},
                "data_disks": [{k: d.get(k) for k in ("name", "lun", "diskSizeGB", "managedDisk")} for d in storage.get("dataDisks", [])],
                "provisioning_state": props.get("provisioningState"),
            }
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "details": details}), mimetype="application/json")
        if op == "vm_start":
            code, body, _headers = arm("POST", vm_path("/start"))
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code}), mimetype="application/json")
        if op == "vm_stop":
            code, body, _headers = arm("POST", vm_path("/deallocate"))
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code}), mimetype="application/json")
        if op == "vm_restart":
            code, body, _headers = arm("POST", vm_path("/restart"))
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code}), mimetype="application/json")
        if op == "cost":
            path = f"/subscriptions/{SUB}/providers/Microsoft.CostManagement/query?api-version=2023-11-01"
            body_q = {"type": "ActualCost", "timeframe": "MonthToDate",
                      "dataset": {"granularity": "None", "aggregation": {"totalCost": {"name": "Cost", "function": "Sum"}}}}
            code, body, _headers = arm("POST", path, body_q)
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "result": body}), mimetype="application/json")
        if op == "cost_breakdown":
            path = f"/subscriptions/{SUB}/providers/Microsoft.CostManagement/query?api-version=2023-11-01"
            body_q = {"type": "ActualCost", "timeframe": "MonthToDate",
                      "dataset": {"granularity": "None",
                                  "aggregation": {"totalCost": {"name": "Cost", "function": "Sum"}},
                                  "grouping": [{"type": "Dimension", "name": "ServiceName"},
                                               {"type": "Dimension", "name": "ResourceType"}]}}
            code, body, _headers = arm("POST", path, body_q)
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "result": body}), mimetype="application/json")
        if op == "cost_daily":
            path = f"/subscriptions/{SUB}/providers/Microsoft.CostManagement/query?api-version=2023-11-01"
            body_q = {"type": "ActualCost", "timeframe": "MonthToDate",
                      "dataset": {"granularity": "Daily",
                                  "aggregation": {"totalCost": {"name": "Cost", "function": "Sum"}},
                                  "grouping": [{"type": "Dimension", "name": "ServiceName"}]}}
            code, body, _headers = arm("POST", path, body_q)
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "result": body}), mimetype="application/json")
        if op == "vm_activity":
            resource_id = f"/subscriptions/{SUB}/resourceGroups/{RG_VM}/providers/Microsoft.Compute/virtualMachines/{VM}"
            filt = f"eventTimestamp ge '2026-12-18T00:00:00Z' and resourceId eq '{resource_id}'"
            query = urllib.parse.urlencode({"api-version": "2015-04-01", "$filter": filt,
                                            "$select": "eventTimestamp,operationName,status,caller,correlationId,resourceId,properties"})
            path = f"/subscriptions/{SUB}/providers/Microsoft.Insights/eventtypes/management/values?{query}"
            code, body, _headers = arm("GET", path)
            events = []
            for item in body.get("value", []):
                events.append({
                    "time": item.get("eventTimestamp"),
                    "operation": (item.get("operationName") or {}).get("value"),
                    "status": (item.get("status") or {}).get("value"),
                    "caller": item.get("caller"),
                    "correlation_id": item.get("correlationId"),
                })
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "events": events}), mimetype="application/json")
        if op == "credits":
            code, body, _headers = arm("GET", "/providers/Microsoft.Billing/billingAccounts?$expand=billingProfiles&api-version=2019-10-01-preview")
            accounts = []
            for account in body.get("value", []):
                profiles = []
                for profile in (account.get("properties", {}).get("billingProfiles") or []):
                    profile_id = profile.get("id")
                    summary_code, summary, _h = arm("GET", f"{profile_id}/providers/Microsoft.Consumption/credits/balanceSummary?api-version=2021-10-01")
                    lots_code, lots, _h = arm("GET", f"{profile_id}/providers/Microsoft.Consumption/lots?api-version=2021-10-01")
                    profiles.append({"id": profile_id, "name": profile.get("name"),
                                     "display_name": profile.get("properties", {}).get("displayName"),
                                     "balance_status": summary_code, "balance_summary": summary,
                                     "lots_status": lots_code, "lots": lots})
                accounts.append({"id": account.get("id"), "name": account.get("name"),
                                 "display_name": account.get("properties", {}).get("displayName"),
                                 "agreement_type": account.get("properties", {}).get("agreementType"),
                                 "profiles": profiles})
            sub_code, sub_credits, _h = arm("GET", f"/subscriptions/{SUB}/providers/Microsoft.BillingBenefits/credits?api-version=2024-04-01")
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "accounts": accounts,
                                                 "subscription_credits_status": sub_code,
                                                 "subscription_credits": sub_credits}), mimetype="application/json")
        if op == "quotas":
            location = payload.get("location", "eastus")
            if location not in ("eastus", "eastus2", "southcentralus", "westus2", "australiaeast", "brazilsouth"):
                return func.HttpResponse(json.dumps({"error": "invalid location"}), status_code=400, mimetype="application/json")
            code, body, _headers = arm("GET", f"/subscriptions/{SUB}/providers/Microsoft.Compute/locations/{location}/usages?api-version=2024-07-01")
            usages = []
            for item in body.get("value", []):
                name = item.get("name", {})
                usages.append({"name": name.get("value"), "localized": name.get("localizedValue"),
                               "current": item.get("currentValue"), "limit": item.get("limit"), "unit": item.get("unit")})
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "location": location, "usages": usages}), mimetype="application/json")
        if op == "rdp_allow":
            ip = payload.get("ip", "")
            parts = ip.split(".")
            if len(parts) != 4 or not all(p.isdigit() and 0 <= int(p) <= 255 for p in parts):
                return func.HttpResponse(json.dumps({"error": "invalid ip"}), status_code=400, mimetype="application/json")
            path = (f"/subscriptions/{SUB}/resourceGroups/{RG_VM}/providers/Microsoft.Network"
                    f"/networkSecurityGroups/{NSG}/securityRules/RDP-celular-david?api-version=2024-05-01")
            body_q = {"properties": {"protocol": "Tcp", "sourcePortRange": "*", "destinationPortRange": "3389",
                      "sourceAddressPrefix": f"{ip}/32", "destinationAddressPrefix": "*",
                      "access": "Allow", "priority": 1011, "direction": "Inbound"}}
            code, body, _headers = arm("PUT", path, body_q)
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "ip": ip}), mimetype="application/json")
        if op == "run_command":
            script = payload.get("script", "")
            if not script or len(script) > 8000:
                return func.HttpResponse(json.dumps({"error": "invalid script"}), status_code=400, mimetype="application/json")
            code, body, headers = arm("POST", vm_path("/runCommand"), {"commandId": "RunPowerShellScript", "script": [script]})
            poll_url = headers.get("Location") or headers.get("location") or headers.get("Azure-AsyncOperation") or headers.get("azure-asyncoperation")
            if code == 202 and poll_url:
                deadline = time.time() + 110
                while time.time() < deadline:
                    time.sleep(5)
                    poll_code, poll_body, poll_headers = arm("GET", "", absolute_url=poll_url)
                    status = str(poll_body.get("status", "")).lower()
                    if poll_code == 200 and status not in ("inprogress", "running", "pending"):
                        return func.HttpResponse(json.dumps({"op": op, "arm_status": poll_code, "result": poll_body}), mimetype="application/json")
                    if poll_code not in (200, 202):
                        return func.HttpResponse(json.dumps({"op": op, "arm_status": poll_code, "result": poll_body}), mimetype="application/json")
                return func.HttpResponse(json.dumps({"op": op, "arm_status": 202, "result": {"status": "InProgress", "detail": "run command still running after 110 seconds"}}), mimetype="application/json")
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "result": body}), mimetype="application/json")

        if op == "resource_groups":
            return _list_op(op, f"/subscriptions/{SUB}/resourcegroups?api-version=2021-04-01")
        if op == "resources_list":
            filt = payload.get("filter", "")
            q = {"api-version": "2021-04-01"}
            if filt and len(filt) <= 300:
                q["$filter"] = filt
            return _list_op(op, f"/subscriptions/{SUB}/resources?{urllib.parse.urlencode(q)}")
        if op == "budgets_list":
            return _list_op(op, f"/subscriptions/{SUB}/providers/Microsoft.Consumption/budgets?api-version=2023-11-01")
        if op == "budget_upsert":
            name = str(payload.get("name", ""))
            amount = payload.get("amount")
            email = str(payload.get("email", ""))
            thresholds = payload.get("thresholds", [50, 75, 90, 100])
            if (not name.replace("-", "").replace("_", "").isalnum() or len(name) > 63
                    or not isinstance(amount, (int, float)) or amount <= 0 or "@" not in email
                    or not isinstance(thresholds, list) or not thresholds
                    or not all(isinstance(t, (int, float)) and 0 < t <= 1000 for t in thresholds)):
                return func.HttpResponse(json.dumps({"error": "invalid budget args"}), status_code=400, mimetype="application/json")
            notifications = {f"alert_{int(t)}": {"enabled": True, "operator": "GreaterThanOrEqualTo",
                             "threshold": t, "contactEmails": [email], "contactRoles": [],
                             "contactGroups": [], "thresholdType": "Actual"} for t in thresholds}
            body_q = {"properties": {"category": "Cost", "amount": amount, "timeGrain": "Monthly",
                      "timePeriod": {"startDate": "2026-12-01T00:00:00Z", "endDate": "2028-11-30T00:00:00Z"},
                      "notifications": notifications}}
            code, body, _h = arm("PUT", f"/subscriptions/{SUB}/providers/Microsoft.Consumption/budgets/{name}?api-version=2023-11-01", body_q)
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "name": name,
                                                 "error": (body.get("error") if code >= 400 else None)}), mimetype="application/json")
        if op == "network_list":
            kinds = {"nsg": "networkSecurityGroups", "vnet": "virtualNetworks",
                     "public_ip": "publicIPAddresses", "nic": "networkInterfaces"}
            kind = payload.get("kind", "nsg")
            if kind not in kinds:
                return func.HttpResponse(json.dumps({"error": "invalid kind", "allowed": list(kinds)}), status_code=400, mimetype="application/json")
            return _list_op(op, f"/subscriptions/{SUB}/providers/Microsoft.Network/{kinds[kind]}?api-version=2024-05-01")
        if op == "email_services":
            code1, b1, _h = arm("GET", f"/subscriptions/{SUB}/providers/Microsoft.Communication/emailServices?api-version=2023-04-01")
            code2, b2, _h = arm("GET", f"/subscriptions/{SUB}/providers/Microsoft.Communication/communicationServices?api-version=2023-04-01")
            domains = []
            for svc in b1.get("value", []):
                dc, db, _h = arm("GET", f"{svc.get('id')}/domains?api-version=2023-04-01")
                for d in db.get("value", []):
                    props = d.get("properties") or {}
                    domains.append({"service": svc.get("name"), "domain": d.get("name"),
                                    "status": dc, "domainManagement": props.get("domainManagement"),
                                    "verificationStates": props.get("verificationStates"),
                                    "mailFromSenderDomain": props.get("mailFromSenderDomain")})
            return func.HttpResponse(json.dumps({"op": op, "email_status": code1,
                "email_services": _summarize(b1.get("value", [])),
                "communication_status": code2,
                "communication_services": _summarize(b2.get("value", [])),
                "domains": domains}), mimetype="application/json")
        if op in ("quantum_workspaces", "quantum_providers", "quantum_quotas", "quantum_jobs"):
            code, body, _h = arm("GET", f"/subscriptions/{SUB}/providers/Microsoft.Quantum/workspaces?api-version=2025-12-15-preview")
            workspaces = _summarize(body.get("value", []))
            result = {"op": op, "arm_status": code, "workspaces": workspaces}
            if op != "quantum_workspaces" and workspaces:
                ws = workspaces[0]
                rg = ws["id"].split("/resourceGroups/")[1].split("/")[0]
                loc = ws.get("location", "eastus")
                base = (f"https://{loc}.quantum.azure.com/subscriptions/{SUB}/resourceGroups/{rg}"
                        f"/providers/Microsoft.Quantum/workspaces/{ws['name']}")
                sub = {"quantum_providers": "providerStatus", "quantum_quotas": "quotas",
                       "quantum_jobs": "jobs"}[op]
                dc, db, _h = arm("GET", f"{base}/{sub}?api-version=2025-09-01-preview",
                                 absolute_url=f"{base}/{sub}?api-version=2025-09-01-preview",
                                 resource="https://quantum.microsoft.com")
                result.update({"data_status": dc, "data": db if dc < 400 else {"error": db.get("error")}})
            return func.HttpResponse(json.dumps(result), mimetype="application/json")
        if op in ("models_accounts", "models_deployments"):
            # Subscription-level CognitiveServices/accounts list returns empty for
            # Foundry AIServices accounts; discover them via resources filter.
            q = urllib.parse.urlencode({"api-version": "2021-04-01",
                "$filter": "resourceType eq 'Microsoft.CognitiveServices/accounts'"})
            code, body, _h = arm("GET", f"/subscriptions/{SUB}/resources?{q}")
            if op == "models_accounts":
                items = _summarize(body.get("value", []))
                return func.HttpResponse(json.dumps({"op": op, "arm_status": code,
                    "count": len(items), "items": items,
                    "error": (body.get("error") if code >= 400 else None)}),
                    mimetype="application/json")
            deployments = []
            for acc in body.get("value", []):
                dc, db, _h = arm("GET", f"{acc.get('id')}/deployments?api-version=2024-10-01")
                for d in db.get("value", []):
                    props = d.get("properties") or {}
                    deployments.append({"account": acc.get("name"), "location": acc.get("location"),
                        "deployment": d.get("name"), "status": dc, "sku": d.get("sku"),
                        "model": props.get("model"), "provisioningState": props.get("provisioningState"),
                        "capabilities": props.get("capabilities")})
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code,
                                                 "count": len(deployments), "deployments": deployments}),
                                     mimetype="application/json")
        if op == "models_quotas":
            location = payload.get("location", "australiaeast")
            if location not in LOCATIONS:
                return func.HttpResponse(json.dumps({"error": "invalid location"}), status_code=400, mimetype="application/json")
            code, body, _h = arm("GET", f"/subscriptions/{SUB}/providers/Microsoft.CognitiveServices/locations/{location}/usages?api-version=2024-10-01")
            usages = []
            for item in body.get("value", []):
                name = item.get("name", {})
                usages.append({"name": name.get("value"), "current": item.get("currentValue"),
                               "limit": item.get("limit"), "unit": item.get("unit")})
            return func.HttpResponse(json.dumps({"op": op, "arm_status": code, "location": location,
                                                 "count": len(usages), "usages": usages,
                                                 "error": (body.get("error") if code >= 400 else None)}),
                                     mimetype="application/json")
        return func.HttpResponse(json.dumps({"error": "unknown op", "allowed": ["health", "vm_status", "vm_details", "vm_start", "vm_stop", "vm_restart", "cost", "cost_breakdown", "cost_daily", "vm_activity", "credits", "quotas", "rdp_allow", "run_command", "resource_groups", "resources_list", "budgets_list", "budget_upsert", "network_list", "email_services", "quantum_workspaces", "quantum_providers", "quantum_quotas", "quantum_jobs", "models_accounts", "models_deployments", "models_quotas"]}), status_code=400, mimetype="application/json")
    except Exception as e:
        return func.HttpResponse(json.dumps({"error": type(e).__name__, "detail": str(e)[:300]}), status_code=500, mimetype="application/json")
