import { useState } from "react";
import { apiUrl } from "../api";
import useWindowDrag from "../hooks/useWindowDrag";

const API_URL = apiUrl("/api/accounts/report");

function getDefaultSql(type) {
  const showinValues = type === "supplier" ? "2, 3" : "1, 3";
  return `SELECT id, code, name, doorno, street, area, city, state, gstin, phone, cell, mailid, active, showin
FROM accounts
WHERE showin IN (${showinValues})
ORDER BY name, code`;
}

function getColumnLabel(column) {
  const labels = {
    id: "ID",
    code: "Code",
    name: "Name",
    doorno: "Door No.",
    gstin: "GSTIN",
    mailid: "Mail ID",
    showin: "Show In",
  };
  return labels[column] || column.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
}

function getCellValue(value, column) {
  if (value === null || value === undefined || value === "") return "—";
  if (column === "active" && typeof value === "boolean") return value ? "Yes" : "No";
  if (column === "showin" && value === "both") return "Customer / Supplier";
  return String(value);
}

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getInitialDateRange() {
  const today = new Date();
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    from: getLocalDateString(firstDayOfMonth),
    to: getLocalDateString(today),
  };
}

async function readReportResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(`Account report returned a non-JSON response (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || `Unable to load the account report (HTTP ${response.status}).`);
  }
  if (!Array.isArray(data.accounts)) {
    throw new Error("The account report returned invalid data.");
  }
  return data.accounts;
}

export default function AccountReport({
  type,
  minimized,
  maximized,
  isWorkspaceActive,
  geometry,
  onMinimize,
  onMaximize,
  onClose,
  onFocus,
  onMove,
}) {
  const isSupplier = type === "supplier";
  const title = isSupplier ? "Supplier Report" : "Customer Report";
  const defaultSql = getDefaultSql(type);
  const sqlStorageKey = `account-report-sql-${type}`;
  const dragHandlers = useWindowDrag({ geometry, maximized, onFocus, onMove });
  const [dateRange, setDateRange] = useState(getInitialDateRange);
  const [accounts, setAccounts] = useState([]);
  const [sqlQuery, setSqlQuery] = useState(() => localStorage.getItem(sqlStorageKey) || defaultSql);
  const [editorQuery, setEditorQuery] = useState(sqlQuery);
  const [isSqlEditorOpen, setIsSqlEditorOpen] = useState(false);
  const [reportedRange, setReportedRange] = useState(null);
  const [hasRun, setHasRun] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const openSqlEditor = () => {
    setEditorQuery(sqlQuery);
    setIsSqlEditorOpen(true);
    setError("");
  };

  const saveSqlQuery = () => {
    if (!editorQuery.trim()) {
      setError("Enter a SQL query before saving.");
      return;
    }
    try {
      localStorage.setItem(sqlStorageKey, editorQuery.trim());
      setSqlQuery(editorQuery.trim());
      setIsSqlEditorOpen(false);
      setError("");
    } catch (storageError) {
      setError(storageError.message || "Unable to save the report SQL.");
    }
  };

  const restoreDefaultSql = () => setEditorQuery(defaultSql);

  const runReport = async (event) => {
    event.preventDefault();
    if (dateRange.from > dateRange.to) {
      setError("The From date must be on or before the To date.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}?type=${type}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: sqlQuery }),
      });
      const reportAccounts = await readReportResponse(response);
      setAccounts(reportAccounts);
      setReportedRange(dateRange);
      setHasRun(true);
    } catch (requestError) {
      setError(requestError.message || `Unable to load the ${title.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className={`transaction-window account-report-window ${maximized ? "is-maximized" : ""} ${isWorkspaceActive ? "is-active" : "is-inactive"}`}
      style={{
        display: minimized || !isWorkspaceActive ? "none" : undefined,
        zIndex: geometry.zIndex,
        ...(maximized ? {} : {
          left: geometry.left,
          top: geometry.top,
          width: geometry.width,
          height: geometry.height,
        }),
      }}
      aria-labelledby="account-report-title"
      {...dragHandlers}
    >
      <header className="account-report-window-header transaction-screen-header" data-window-drag-handle>
        <div>
          <p className="eyebrow">REPORTS</p>
          <h1 id="account-report-title">{title}</h1>
          <p>Select a date range, then run the report to display all {isSupplier ? "suppliers" : "customers"}.</p>
        </div>
        <div className="account-report-window-actions print:hidden">
          <button
            type="button"
            className="account-report-settings-button"
            aria-label="Report SQL settings"
            aria-expanded={isSqlEditorOpen}
            title="Customize report SQL"
            onClick={isSqlEditorOpen ? () => setIsSqlEditorOpen(false) : openSqlEditor}
          >
            ⚙
          </button>
          <button type="button" aria-label="Minimize report" title="Minimize" onClick={onMinimize}>−</button>
          <button
            type="button"
            aria-label={maximized ? "Restore report size" : "Maximize report"}
            title={maximized ? "Restore" : "Maximize"}
            onClick={onMaximize}
          >
            {maximized ? "❐" : "□"}
          </button>
          <button type="button" aria-label="Close report" title="Close" onClick={onClose}>×</button>
        </div>
      </header>

      <div className="account-report-screen">
        {isSqlEditorOpen && (
          <section className="account-report-sql-editor" aria-label="Customize report SQL">
            <label htmlFor={`account-report-sql-${type}`}>SQL query</label>
            <textarea
              id={`account-report-sql-${type}`}
              value={editorQuery}
              spellCheck="false"
              onChange={(event) => setEditorQuery(event.target.value)}
            />
            <p>
              Use one SELECT query on <code>accounts</code>. Available columns: id, code, name, doorno, street,
              area, city, state, gstin, phone, cell, mailid, active, showin. Customer/supplier scope is applied automatically.
              Save the query, then select Run to refresh.
            </p>
            <div className="account-report-sql-actions">
              <button type="button" onClick={restoreDefaultSql}>Restore default</button>
              <button type="button" onClick={() => setIsSqlEditorOpen(false)}>Cancel</button>
              <button type="button" className="account-report-sql-save" onClick={saveSqlQuery}>Save SQL</button>
            </div>
          </section>
        )}
        <form className="account-report-controls" onSubmit={runReport}>
          <label>
            <span>From date</span>
            <input
              type="date"
              value={dateRange.from}
              max={dateRange.to}
              required
              onChange={(event) => setDateRange((current) => ({ ...current, from: event.target.value }))}
            />
          </label>
          <label>
            <span>To date</span>
            <input
              type="date"
              value={dateRange.to}
              min={dateRange.from}
              required
              onChange={(event) => setDateRange((current) => ({ ...current, to: event.target.value }))}
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Running..." : "Run"}
          </button>
        </form>

        <p className="account-report-note">
          Account master records do not have a creation date, so the selected range is shown for reference and does not filter the results.
        </p>

        {error && <p className="account-report-message account-report-error" role="alert">{error}</p>}
        {loading ? (
          <p className="account-report-message" role="status">Loading {isSupplier ? "suppliers" : "customers"}...</p>
        ) : hasRun && !error ? (
          <section className="account-report-results" aria-label={`${title} results`}>
            <div className="account-report-results-heading">
              <h2>{isSupplier ? "Suppliers" : "Customers"}</h2>
              <span>{accounts.length} records · {reportedRange.from} to {reportedRange.to}</span>
            </div>
            {accounts.length > 0 ? (
              <div className="account-report-table-wrap">
                <table className="account-report-table">
                  <thead>
                    <tr>
                      {Object.keys(accounts[0]).map((column) => (
                        <th key={column} scope="col">{getColumnLabel(column)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((account, index) => (
                      <tr key={account.id || account.code || index}>
                        {Object.entries(account).map(([column, value]) => (
                          <td key={column}>{getCellValue(value, column)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="account-report-message">No {isSupplier ? "suppliers" : "customers"} found.</p>
            )}
          </section>
        ) : !hasRun ? (
          <p className="account-report-message">Choose the date range and select Run to display the report.</p>
        ) : null}
      </div>
    </section>
  );
}
