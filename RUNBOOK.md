# Runbook: Release & Deployment (Azure Streamlit App)

## 1. Vorbereitung
- Stelle sicher, dass alle Änderungen getestet und committed sind.
- Prüfe, dass keine unerwünschten Dateien (Logs, Zips, result.json etc.) im Repo sind.
- Die .gitignore ist aktuell und schützt vor versehentlichem Commit von Junk-Dateien.

## 2. Deployment auslösen
- **Push auf main** (origin/main) triggert automatisch das Azure-Deployment via GitHub Actions.
- Nur die freigegebenen Dateien (app.py, db.py, startup.sh, requirements.txt, sqltables/, .streamlit/config.toml) werden deployed.
- Das Deployment läuft als GitHub Actions Workflow (.github/workflows/azure-deploy.yml).

## 3. Nach dem Deployment
- App-Status im Azure-Portal oder per Log-Download prüfen:
  - `az webapp log download --resource-group <RG> --name <APP>`
- Logs auf DB-Fehler, Encoding-Probleme oder neue Exceptions prüfen.
- Features wie „Athleten anzeigen“ und „Wettkampf-Performance pro Athlet“ testen.

## 4. Troubleshooting
- Bei DB-Fehlern: Verbindungseinstellungen und Secrets prüfen.
- Bei Encoding-Problemen: UTF-8-Handling in Streamlit und DB sicherstellen.
- Bei Deployment-Problemen: Workflow-Logs in GitHub Actions prüfen.

## 5. Sicherheit
- Keine Passwörter oder Secrets im Code oder in der git-Historie speichern.
- SQL-Admin-Passwort sollte aus Azure Key Vault bezogen werden (siehe unten).

---

## Azure Key Vault: SQL-Passwort sicher einbinden

1. **Secret im Key Vault anlegen**
   - Im Azure-Portal: Key Vault öffnen → „Secrets“ → „+ Generate/Import“
   - Name z.B. `SqlAdminPassword`, Wert: dein sicheres Passwort

2. **App Service Zugriff auf Key Vault erlauben**
   - Managed Identity für App Service aktivieren
   - Key Vault Access Policy: „Get“ für Secrets auf die App-Identity setzen

3. **App-Einstellung für Key Vault-Referenz setzen**
   - Im Azure-Portal unter App Service → „Configuration“
   - Neue Einstellung:
     - Name: `SQLADMIN_PASSWORD`
     - Wert: `@Microsoft.KeyVault(SecretUri=https://<keyvault-name>.vault.azure.net/secrets/SqlAdminPassword/<secret-version>)`

4. **Python-Code: Passwort aus Umgebungsvariable lesen**
   ```python
   import os
   sql_password = os.environ.get("SQLADMIN_PASSWORD")
   # ... für DB-Connection verwenden ...
   ```
   - Keine Änderung am Code nötig, wenn bereits Umgebungsvariable genutzt wird.

5. **Wichtig:**
   - Die Key Vault-Referenz wird beim Start vom App Service automatisch aufgelöst.
   - Kein direkter Zugriff auf Key Vault im Python-Code nötig!

---

**Tipp:**
- Für weitere Secrets (z.B. Connection Strings) gleiche Methode verwenden.
- Dokumentation: https://learn.microsoft.com/de-de/azure/app-service/app-service-key-vault-references

---

## v3: Datenbank-Admin-Zugriff & Schema-Änderungen (Stand 2026-12-19)

- Das `sqladmin`-Passwort ist unbekannt; die Kopie im Key Vault (`kv-skthun-deval-prod/SqlAdminPassword`) ist veraltet.
- Stattdessen ist `admin@skthun.onmicrosoft.com` als **Entra-ID-Administrator** des Servers
  `sql-skthun-divingeval-prod` (RG `rg-divingeval-prod-chn`, Subscription „Diving Evaluation Subscription 001") eingetragen.
- Schema-Skripte (DDL) ausführen:
  - **Azure-Portal** → SQL-Datenbank → Query editor → Anmeldung mit dem Microsoft-Konto (Entra), oder
  - **Lokal mit Token** (pyodbc ist im `backend/venv` installiert):
    ```bash
    az account set --subscription "Diving Evaluation Subscription 001"
    az account get-access-token --resource https://database.windows.net/ --query accessToken -o tsv
    # Token als SQL_COPT_SS_ACCESS_TOKEN (1256) an pyodbc.connect(..., attrs_before={1256: token_struct}) übergeben
    ```
- Der App-Benutzer `appsvc_user` ist `db_datareader` + `db_datawriter` und bekommt Rechte auf neue Tabellen automatisch, darf aber selbst keine Tabellen anlegen.
- Bisherige v3-Skripte (idempotent, rein additiv):
  - `sqltables/create_people_v3.sql` – people, people_roles, judges, judge_evaluations (ausgeführt 2026-12-19)
  - `sqltables/create_athlete_contacts_v3.sql` – athlete_contacts (E-Mail/Telefon für Athleten; ausgeführt 2026-12-21)
  - `sqltables/alter_judges_levels_v3.sql` – judges.judge_level auf NVARCHAR(500) für Mehrfach-Level (ausgeführt 2026-12-21)
  - `sqltables/create_piste_years_v3.sql` – piste_years (Status offen/geschlossen pro Piste-Jahr, 2024–2026 als geschlossen gesetzt; ausgeführt 2026-12-20)

## v3: Produktivbetrieb

v3 läuft als eigene Web-App `app-skthun-divingeval-v3` neben v2 (gleiche DB). Deployment mit `scripts/deploy_v3.sh`, Benutzer über Entra-Gruppen, Rollback = v2-URL verwenden. Details: `docs/PRODUCTION_V3.md`.

## v3: Piste-Jahr abschliessen

- Am Ende eines Piste-Jahres (nach Kartenvergabe) in v3 unter **Piste → SOC & Talent Card** als Admin **"Close Piste year {Jahr}"** drücken.
- Das schreibt den finalen Stand (SOC, Karten, Top 3) in `socadditionalvalues` und `pisterefcompresults` und sperrt das Jahr. Spätere Änderungen an Bewertungs- oder Referenztabellen wirken sich nicht mehr auf dieses Jahr aus.
- Korrekturen danach: **"Reopen"** (nur für Jahre ab 2027), korrigieren, erneut schliessen.
- Details: `docs/PISTE_V3_PLAN.md`, Abschnitt "Piste year lifecycle".
- Reservierte Wörter beachten: Spalten nicht `percent` o. ä. nennen (→ `percent_achieved`).

---

_Für Rückfragen oder Anpassungen einfach melden!_
